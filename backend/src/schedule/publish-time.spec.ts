import { localDayKey, upcomingPublishTimes, utcOffsetMinutes } from "./publish-time";

describe("reading the timezone setting", () => {
  it.each([
    ["WAT (UTC+1)", 60],
    ["WAT", 60],
    ["Africa/Lagos", 60],
    ["UTC+1", 60],
    ["GMT+01:00", 60],
    ["(UTC+5:30) Chennai", 330],
    ["UTC-5", -300],
    ["UTC\u22123", -180],
    ["UTC", 0],
    ["GMT", 0],
    ["CAT", 120],
    ["EAT (UTC+3)", 180],
    ["Africa/Nairobi", 180],
  ])("%s is %i minutes ahead of UTC", (setting, minutes) => {
    expect(utcOffsetMinutes(setting, new Date("2027-01-15T12:00:00Z"))).toBe(minutes);
  });

  it("treats an empty or unreadable setting as Lagos time", () => {
    for (const setting of ["", "   ", null, undefined, "Lagos time", "Mars/Olympus", "UTC+99"])
      expect(utcOffsetMinutes(setting, new Date("2027-01-15T12:00:00Z"))).toBe(60);
  });

  it("follows daylight saving for a region name", () => {
    expect(utcOffsetMinutes("Europe/London", new Date("2027-01-15T12:00:00Z"))).toBe(0);
    expect(utcOffsetMinutes("Europe/London", new Date("2027-07-15T12:00:00Z"))).toBe(60);
  });
});

describe("the next seven publish times", () => {
  it("uses the time and timezone from settings: 06:00 in Lagos is 05:00 UTC", () => {
    const slots = upcomingPublishTimes(new Date("2026-12-30T21:30:00Z"), 7, "06:00", "WAT (UTC+1)");
    expect(slots).toHaveLength(7);
    expect(slots[0]).toEqual({ day: "2026-12-31", at: new Date("2026-12-31T05:00:00.000Z") });
    expect(slots[1]).toEqual({ day: "2027-01-01", at: new Date("2027-01-01T05:00:00.000Z") });
    expect(slots[6].at.toISOString()).toBe("2027-01-06T05:00:00.000Z");
  });

  it("starts from tomorrow in the site's timezone, not the server's", () => {
    // 23:30 UTC on the 30th is already 00:30 on the 31st in Lagos, so "tomorrow" is 1 January.
    const slots = upcomingPublishTimes(new Date("2026-12-30T23:30:00Z"), 2, "06:00", "WAT (UTC+1)");
    expect(slots.map((slot) => slot.day)).toEqual(["2027-01-01", "2027-01-02"]);
    expect(slots[0].at.toISOString()).toBe("2027-01-01T05:00:00.000Z");
  });

  it("honours a different publish time and a timezone behind UTC", () => {
    const slots = upcomingPublishTimes(new Date("2026-12-30T12:00:00Z"), 1, "18:45", "UTC-5");
    expect(slots[0]).toEqual({ day: "2026-12-31", at: new Date("2026-12-31T23:45:00.000Z") });
  });

  it("falls back to 06:00 when the stored time is not a time", () => {
    const slots = upcomingPublishTimes(new Date("2026-12-30T12:00:00Z"), 1, "soon", "UTC");
    expect(slots[0].at.toISOString()).toBe("2026-12-31T06:00:00.000Z");
  });

  it("keeps the wall-clock time across a daylight-saving change", () => {
    // UK clocks go forward on 28 March 2027.
    const slots = upcomingPublishTimes(new Date("2027-03-26T12:00:00Z"), 3, "06:00", "Europe/London");
    expect(slots.map((slot) => slot.at.toISOString())).toEqual([
      "2027-03-27T06:00:00.000Z",
      "2027-03-28T05:00:00.000Z",
      "2027-03-29T05:00:00.000Z",
    ]);
  });
});

describe("the day the clocks change", () => {
  it("keeps 06:00 local when the change happens later that morning in UTC terms", () => {
    // New York springs forward at 07:00 UTC on 14 March 2027.
    const slots = upcomingPublishTimes(new Date("2027-03-12T12:00:00Z"), 3, "06:00", "America/New_York");
    expect(slots.map((slot) => slot.at.toISOString())).toEqual([
      "2027-03-13T11:00:00.000Z", // 06:00 EST
      "2027-03-14T10:00:00.000Z", // 06:00 EDT, the day of the change
      "2027-03-15T10:00:00.000Z",
    ]);
  });

  it("keeps 06:00 local when the clocks go back", () => {
    // New York falls back at 06:00 UTC on 7 November 2027.
    const slots = upcomingPublishTimes(new Date("2027-11-05T12:00:00Z"), 3, "06:00", "America/New_York");
    expect(slots.map((slot) => slot.at.toISOString())).toEqual([
      "2027-11-06T10:00:00.000Z", // 06:00 EDT
      "2027-11-07T11:00:00.000Z", // 06:00 EST, the day of the change
      "2027-11-08T11:00:00.000Z",
    ]);
  });

  it("gives the same local time for every form of a timezone without daylight saving", () => {
    for (const zone of ["Africa/Lagos", "WAT (UTC+1)", "UTC+1"]) {
      const slots = upcomingPublishTimes(new Date("2027-03-12T12:00:00Z"), 4, "06:00", zone);
      expect(slots.every((slot) => slot.at.toISOString().endsWith("T05:00:00.000Z"))).toBe(true);
    }
  });
});

describe("which day a scheduled time falls on", () => {
  it("is counted in the site's timezone", () => {
    expect(localDayKey(new Date("2026-12-30T23:30:00Z"), "WAT (UTC+1)")).toBe("2026-12-31");
    expect(localDayKey(new Date("2026-12-30T23:30:00Z"), "UTC")).toBe("2026-12-30");
    expect(localDayKey(new Date("2026-12-31T05:00:00Z"), "WAT (UTC+1)")).toBe("2026-12-31");
  });
});
