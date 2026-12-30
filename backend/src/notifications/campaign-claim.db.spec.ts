/*
 * Sending a scheduled campaign exactly once, against a real Postgres
 * database. Two copies of the API can both find a campaign due in the same
 * minute, so the claim has to be decided by the database, not in memory.
 * Runs only when NUGGET_LIST_DB_TESTS=1 (see nugget-list.query.db.spec.ts).
 */
import { db } from "../prisma/db";
import { NotificationsService } from "./notifications.service";

const suite = process.env.NUGGET_LIST_DB_TESTS === "1" ? describe : describe.skip;
const TITLE = "claim-test campaign";

async function clear() {
  await db.runtime().execute(db.raw.sql`DELETE FROM "NotificationCampaign" WHERE "title" = ${TITLE}`.affectedCount().build());
}

async function campaign(status: string) {
  const created = await db.orm.public.NotificationCampaign.create({
    title: TITLE, message: "Hello", channel: "in-app", audience: "all", platform: "all",
    sendAt: new Date(Date.now() - 60_000).toISOString(), status, reach: 0,
  });
  return created!;
}

const status = async (id: number) => (await db.orm.public.NotificationCampaign.where({ id }).first())?.status;

/** One copy of the API. Each has its own in-memory "already running" flag, as in production. */
function apiCopy(sends: { count: number; fail?: boolean }) {
  const service = new NotificationsService({
    createForUsers: async () => {
      sends.count += 1;
      // Long enough for the other copies to try while this one is sending.
      await new Promise((resolve) => setTimeout(resolve, 150));
      if (sends.fail) throw new Error("could not write notifications");
      return { processedCount: 2 };
    },
  } as any);
  (service as any).getEligibleUsers = async () => [{ id: 1 }, { id: 2 }];
  (service as any).logger = { log: () => undefined, error: () => undefined, warn: () => undefined };
  return service;
}

suite("claiming a campaign, against Postgres", () => {
  beforeEach(clear);
  afterAll(clear);

  it("is sent once when five copies of the API try at the same moment", async () => {
    const sends = { count: 0 };
    const { id } = await campaign("scheduled");
    await Promise.all(Array.from({ length: 5 }, () => apiCopy(sends).deliverCampaign(id)));
    expect(sends.count).toBe(1);
    expect(await status(id)).toBe("sent");
    expect((await db.orm.public.NotificationCampaign.where({ id }).first())?.reach).toBe(2);
  });

  it("is sent once when five copies run their every-minute check together", async () => {
    const sends = { count: 0 };
    const { id } = await campaign("scheduled");
    await Promise.all(Array.from({ length: 5 }, () => apiCopy(sends).processDueCampaigns()));
    expect(sends.count).toBe(1);
    expect(await status(id)).toBe("sent");
  });

  it("is left alone while another copy is still sending it", async () => {
    const sends = { count: 0 };
    const { id } = await campaign("sending");
    await apiCopy(sends).deliverCampaign(id);
    await apiCopy(sends).processDueCampaigns();
    expect(sends.count).toBe(0);
    expect(await status(id)).toBe("sending");
  });

  it("is picked up again after ten minutes if the copy sending it stopped part-way", async () => {
    const sends = { count: 0 };
    const { id } = await campaign("sending");
    await db.runtime().execute(db.raw.sql`
      UPDATE "NotificationCampaign" SET "updatedAt" = now() - interval '11 minutes' WHERE "id" = ${id}
    `.affectedCount().build());
    await apiCopy(sends).processDueCampaigns();
    expect(sends.count).toBe(1);
    expect(await status(id)).toBe("sent");
  });

  it("goes back to scheduled when sending fails, so the next check tries again", async () => {
    const sends = { count: 0, fail: true };
    const { id } = await campaign("scheduled");
    await expect(apiCopy(sends).deliverCampaign(id)).rejects.toThrow("could not write notifications");
    expect(await status(id)).toBe("scheduled");

    sends.fail = false;
    await apiCopy(sends).processDueCampaigns();
    expect(sends.count).toBe(2);
    expect(await status(id)).toBe("sent");
  });

  it("never sends a campaign that is already sent or cancelled", async () => {
    const sends = { count: 0 };
    for (const done of ["sent", "cancelled"]) {
      const { id } = await campaign(done);
      await apiCopy(sends).deliverCampaign(id);
      expect(await status(id)).toBe(done);
    }
    expect(sends.count).toBe(0);
  });

  it("still sends a draft when an admin presses Send now", async () => {
    const sends = { count: 0 };
    const { id } = await campaign("draft");
    await apiCopy(sends).deliverCampaign(id);
    expect(sends.count).toBe(1);
    expect(await status(id)).toBe("sent");
  });
});
