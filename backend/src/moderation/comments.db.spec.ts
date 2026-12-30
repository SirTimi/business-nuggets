/*
 * Member comments against a real Postgres database. Runs only when
 * NUGGET_LIST_DB_TESTS=1 (see nuggets/nugget-list.query.db.spec.ts).
 */
import { db } from "../prisma/db";
import { COMMENT_REPORTS_TO_HIDE, ModerationService } from "./moderation.service";

const suite = process.env.NUGGET_LIST_DB_TESTS === "1" ? describe : describe.skip;
const PREFIX = "comments-test-";
const orm = db.orm.public;
const service = new ModerationService();

function nuggetRow(key: string, status = "published") {
  return {
    id: `${PREFIX}${key}`, slug: `${PREFIX}${key}`, number: 910000 + key.charCodeAt(0), title: `Comments ${key}`,
    topic: "Leadership", tag: "leadership", scriptureRef: "Proverbs 1:1", scriptureText: "Text", image: "/i.png",
    keyPrinciple: "Principle", marketplaceApplication: "Apply", practicalActionPlan: [], duration: "00:00",
    isGold: false, book: "Proverbs", bibleSection: "Wisdom Literature", challenges: [], status, featured: false,
    publishedAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
}

async function member(key: string) {
  const created = await orm.User.create({ name: `Member ${key}`, email: `${PREFIX}${key}@example.com`, passwordHash: "x" });
  return created!.id;
}

async function clear() {
  const users = (await orm.User.all()).filter((user) => user.email.startsWith(PREFIX));
  const comments = (await orm.Comment.all()).filter((comment) => comment.nuggetId.startsWith(PREFIX));
  for (const comment of comments) await orm.Comment.where({ id: comment.id }).delete();
  for (const user of users) await orm.User.where({ id: user.id }).delete();
  for (const key of ["a", "b", "d"]) await orm.Nugget.where({ id: `${PREFIX}${key}` }).delete();
}

suite("member comments (real database)", () => {
  const A = `${PREFIX}a`;
  const B = `${PREFIX}b`;
  const DRAFT = `${PREFIX}d`;
  let ada = 0;
  let ben = 0;

  beforeAll(async () => {
    await clear();
    await orm.Nugget.create(nuggetRow("a") as never);
    await orm.Nugget.create(nuggetRow("b") as never);
    await orm.Nugget.create(nuggetRow("d", "draft") as never);
    ada = await member("ada");
    ben = await member("ben");
  });

  afterAll(clear);

  it("a new comment waits for review and is not shown to readers", async () => {
    const created = await service.createComment(ada, { nuggetId: A, body: "  First thought  " });
    expect(created).toEqual({ id: expect.any(Number), authorName: "Member ada", body: "First thought", adminReply: null, createdAt: expect.any(String), status: "pending" });

    expect((await service.getApprovedForNugget(A)).comments).toEqual([]);
    // Its author still sees it, marked as awaiting review; nobody else does.
    expect((await service.getOwnPendingForNugget(A, ada)).map((comment) => comment.body)).toEqual(["First thought"]);
    expect(await service.getOwnPendingForNugget(A, ben)).toEqual([]);
    expect(await service.getOwnPendingForNugget(B, ada)).toEqual([]);
  });

  it("refuses a comment on a draft or an unknown Nugget, the same way", async () => {
    await expect(service.createComment(ada, { nuggetId: DRAFT, body: "Hello" })).rejects.toMatchObject({ status: 404, message: "Nugget not found" });
    await expect(service.createComment(ada, { nuggetId: `${PREFIX}none`, body: "Hello" })).rejects.toMatchObject({ status: 404, message: "Nugget not found" });
    await expect(service.createComment(ada, { nuggetId: A, body: "   " })).rejects.toMatchObject({ status: 400 });
  });

  it("readers get approved comments only, newest first, with public fields only", async () => {
    const at = (minute: number) => new Date(Date.UTC(2026, 11, 1, 9, minute)).toISOString();
    await orm.Comment.create({ nuggetId: A, userId: ben, authorName: "Member ben", body: "Older approved", status: "approved", createdAt: at(1) });
    await orm.Comment.create({ nuggetId: A, userId: ada, authorName: "Member ada", body: "Newer approved", status: "approved", adminReply: "Thank you", createdAt: at(5) });
    await orm.Comment.create({ nuggetId: A, userId: ben, authorName: "Member ben", body: "Rejected one", status: "rejected", createdAt: at(6) });
    await orm.Comment.create({ nuggetId: A, userId: ben, authorName: "Member ben", body: "Hidden by reports", status: "flagged", reportCount: 3, createdAt: at(7) });
    await orm.Comment.create({ nuggetId: B, userId: ben, authorName: "Member ben", body: "On another Nugget", status: "approved", createdAt: at(8) });

    const listing = await service.getApprovedForNugget(A);
    expect(listing.comments.map((comment) => comment.body)).toEqual(["Newer approved", "Older approved"]);
    expect(listing).toMatchObject({ total: 2, page: 1, hasMore: false });
    expect(listing.comments[0]).toEqual({ id: expect.any(Number), authorName: "Member ada", body: "Newer approved", adminReply: "Thank you", createdAt: expect.any(String) });
    // No account id, report count or status leaves the server.
    expect(Object.keys(listing.comments[1]).sort()).toEqual(["adminReply", "authorName", "body", "createdAt", "id"]);
  });

  it("pages without gaps or repeats", async () => {
    for (let index = 0; index < 7; index += 1) {
      await orm.Comment.create({ nuggetId: B, userId: ada, authorName: "Member ada", body: `Paged ${index}`, status: "approved", createdAt: new Date(Date.UTC(2026, 11, 2, 9, index)).toISOString() });
    }
    const seen: string[] = [];
    for (const page of [1, 2, 3]) {
      const listing = await service.getApprovedForNugget(B, { page, limit: 3 });
      expect(listing.total).toBe(8);
      expect(listing.hasMore).toBe(page < 3);
      seen.push(...listing.comments.map((comment) => comment.body));
    }
    expect(seen).toEqual(["Paged 6", "Paged 5", "Paged 4", "Paged 3", "Paged 2", "Paged 1", "Paged 0", "On another Nugget"]);
    // A silly page size is brought back into range.
    expect((await service.getApprovedForNugget(B, { limit: 5000 })).limit).toBe(50);
    expect((await service.getApprovedForNugget(B, { limit: -3, page: -1 })).comments.length).toBe(1);
  });

  it("a report is acknowledged without revealing anything about the comment", async () => {
    const target = (await service.getApprovedForNugget(A)).comments[0];
    const first = await service.reportComment(target.id, ben);
    expect(first).toEqual({ id: target.id, alreadyReported: false, message: expect.any(String) });
    const again = await service.reportComment(target.id, ben);
    expect(again).toEqual({ id: target.id, alreadyReported: true, message: expect.any(String) });
    // One member's report does not hide it.
    expect(COMMENT_REPORTS_TO_HIDE).toBeGreaterThan(1);
    expect((await service.getApprovedForNugget(A)).comments.map((comment) => comment.id)).toContain(target.id);
  });

  it("a comment readers cannot see cannot be reported or read through the report endpoint", async () => {
    const pending = (await service.getOwnPendingForNugget(A, ada))[0];
    await expect(service.reportComment(pending.id, ben)).rejects.toMatchObject({ status: 404 });
    const rejected = (await orm.Comment.all()).find((comment) => comment.body === "Rejected one")!;
    await expect(service.reportComment(rejected.id, ben)).rejects.toMatchObject({ status: 404 });
    await expect(service.reportComment(999999999, ben)).rejects.toMatchObject({ status: 404 });
  });
});
