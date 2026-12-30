import { ScheduleService } from "./schedule.service";

type Row = Record<string, any>;

const state = {
  settings: [] as Row[],
  nuggets: [] as Row[],
  schedules: [] as Row[],
};

jest.mock("../prisma/db", () => ({
  db: {
    orm: {
      public: {
        AppSettings: { all: async () => state.settings },
        Nugget: { all: async () => state.nuggets },
        NuggetSchedule: {
          all: async () => state.schedules,
          create: async (data: Row) => {
            const row = { id: state.schedules.length + 1, ...data };
            state.schedules.push(row);
            return row;
          },
        },
      },
    },
  },
}));

const drafts = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ id: `n-${index + 1}`, status: "draft", title: `Draft ${index + 1}` }));

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date("2026-12-30T21:30:00Z"));
  state.settings = [{ timezone: "WAT (UTC+1)", dailyPublishTime: "06:00" }];
  state.nuggets = drafts(10);
  state.schedules = [];
});

afterEach(() => jest.useRealTimers());

describe("auto-fill the week", () => {
  it("schedules one Nugget a day for seven days at the publish time set in settings", async () => {
    await new ScheduleService().autoFillWeek();
    expect(state.schedules.map((row) => row.scheduledFor)).toEqual([
      "2026-12-31T05:00:00.000Z",
      "2027-01-01T05:00:00.000Z",
      "2027-01-02T05:00:00.000Z",
      "2027-01-03T05:00:00.000Z",
      "2027-01-04T05:00:00.000Z",
      "2027-01-05T05:00:00.000Z",
      "2027-01-06T05:00:00.000Z",
    ]);
    expect(state.schedules.map((row) => row.nuggetId)).toEqual(["n-1", "n-2", "n-3", "n-4", "n-5", "n-6", "n-7"]);
  });

  it("follows a change to the publish time or timezone", async () => {
    state.settings = [{ timezone: "UTC", dailyPublishTime: "18:30" }];
    await new ScheduleService().autoFillWeek();
    expect(state.schedules[0].scheduledFor).toBe("2026-12-31T18:30:00.000Z");
  });

  it("leaves a day alone when something is already scheduled on it, counted in the site's timezone", async () => {
    // 23:30 UTC on 31 December is 00:30 on 1 January in Lagos.
    state.schedules = [{ id: 1, nuggetId: "n-10", scheduledFor: "2026-12-31T23:30:00.000Z" }];
    await new ScheduleService().autoFillWeek();
    const days = state.schedules.slice(1).map((row) => row.scheduledFor.slice(0, 10));
    expect(days).toEqual(["2026-12-31", "2027-01-02", "2027-01-03", "2027-01-04", "2027-01-05", "2027-01-06"]);
    // The Nugget that is already scheduled is not scheduled twice.
    expect(state.schedules.filter((row) => row.nuggetId === "n-10")).toHaveLength(1);
  });

  it("skips published Nuggets and stops when the drafts run out", async () => {
    state.nuggets = [{ id: "live", status: "published" }, ...drafts(2)];
    await new ScheduleService().autoFillWeek();
    expect(state.schedules.map((row) => row.nuggetId)).toEqual(["n-1", "n-2"]);
  });

  it("still works before any settings have been saved (06:00 Lagos time)", async () => {
    state.settings = [];
    await new ScheduleService().autoFillWeek();
    expect(state.schedules[0].scheduledFor).toBe("2026-12-31T05:00:00.000Z");
  });
});
