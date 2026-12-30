/*
 * What is removed with a Nugget or an account, against a real Postgres
 * database. Runs only when NUGGET_LIST_DB_TESTS=1
 * (see nuggets/nugget-list.query.db.spec.ts).
 */
import { db } from "./db";
import { removeMemberData, removeNuggetReferences } from "./cleanup";

const suite = process.env.NUGGET_LIST_DB_TESTS === "1" ? describe : describe.skip;
const PREFIX = "cleanup-test-";
const orm = db.orm.public;

function nuggetRow(key: string) {
  return {
    id: `${PREFIX}${key}`, slug: `${PREFIX}${key}`, number: 900000 + key.charCodeAt(0), title: `Cleanup ${key}`,
    topic: "Leadership", tag: "leadership", scriptureRef: "Proverbs 1:1", scriptureText: "Text", image: "/i.png",
    keyPrinciple: "Principle", marketplaceApplication: "Apply", practicalActionPlan: [], duration: "00:00",
    isGold: false, book: "Proverbs", bibleSection: "Wisdom Literature", challenges: [], status: "published", featured: false,
    publishedAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
}

async function member(key: string) {
  const created = await orm.User.create({ name: `Cleanup ${key}`, email: `${PREFIX}${key}@example.com`, passwordHash: "x" });
  return created!.id;
}

/** Everything one member can leave behind, all pointing at one Nugget. */
async function footprint(userId: number, nuggetId: string, tag: string) {
  await orm.SavedNugget.create({ userId, nuggetId });
  const folder = await orm.SavedFolder.create({ userId, name: `${PREFIX}folder-${tag}` });
  await orm.SavedFolderItem.create({ folderId: folder!.id, nuggetId });
  const playlist = await orm.Playlist.create({ userId, name: `${PREFIX}playlist-${tag}` });
  await orm.PlaylistItem.create({ playlistId: playlist!.id, nuggetId });
  await orm.History.create({ userId, nuggetId, progress: 40, lastOpenedAt: new Date().toISOString() });
  await orm.Note.create({ userId, nuggetId, title: "My note", content: `${PREFIX}note-${tag}` });
  await orm.Comment.create({ userId, nuggetId, authorName: `Cleanup ${tag}`, body: `${PREFIX}comment-${tag}`, status: "approved" });
  await orm.FollowedTopic.create({ userId, topic: `${PREFIX}topic-${tag}` });
  await orm.UserNotification.create({ userId, title: "Hello", message: `${PREFIX}notice-${tag}` });
  await orm.PushDeviceToken.create({ userId, token: `${PREFIX}token-${tag}`, platform: "android" });
  await orm.UserSession.create({ userId, expiresAt: new Date(Date.now() + 86_400_000).toISOString(), lastSeenAt: new Date().toISOString() });
  await orm.BillingTransaction.create({ userId, planSlug: "premium", amountCents: 500000, currency: "NGN", status: "paid", providerReference: `${PREFIX}ref-${tag}` });
  return { folderId: folder!.id, playlistId: playlist!.id };
}

async function clear() {
  const users = (await orm.User.all()).filter((user) => user.email.startsWith(PREFIX));
  for (const user of users) {
    await removeMemberData(user.id);
    await orm.User.where({ id: user.id }).delete();
  }
  await db.runtime().execute(db.raw.sql`DELETE FROM "BillingTransaction" WHERE "providerReference" LIKE ${`${PREFIX}%`}`.affectedCount().build());
  for (const key of ["a", "b"]) {
    await removeNuggetReferences(`${PREFIX}${key}`);
    await db.runtime().execute(db.raw.sql`DELETE FROM "Nugget" WHERE "id" = ${`${PREFIX}${key}`}`.affectedCount().build());
  }
  await db.runtime().execute(db.raw.sql`DELETE FROM "Comment" WHERE "body" LIKE ${`${PREFIX}%`}`.affectedCount().build());
  await db.runtime().execute(db.raw.sql`DELETE FROM "Note" WHERE "content" LIKE ${`${PREFIX}%`}`.affectedCount().build());
}

suite("deleting a Nugget or an account, against Postgres", () => {
  const A = `${PREFIX}a`;
  const B = `${PREFIX}b`;
  let ada = 0;
  let ben = 0;
  let adaOwns = { folderId: 0, playlistId: 0 };
  let benOwns = { folderId: 0, playlistId: 0 };

  beforeEach(async () => {
    await clear();
    await orm.Nugget.create(nuggetRow("a"));
    await orm.Nugget.create(nuggetRow("b"));
    ada = await member("ada");
    ben = await member("ben");
    adaOwns = await footprint(ada, A, "ada");
    benOwns = await footprint(ben, B, "ben");
    await orm.NuggetSchedule.create({ nuggetId: A, scheduledFor: new Date(Date.now() + 86_400_000).toISOString() });
    await orm.NuggetSchedule.create({ nuggetId: B, scheduledFor: new Date(Date.now() + 86_400_000).toISOString() });
  });

  afterAll(clear);

  it("takes everything that points at the Nugget, and nothing that points at another", async () => {
    await removeNuggetReferences(A);

    expect(await orm.SavedNugget.where({ nuggetId: A }).all()).toHaveLength(0);
    expect(await orm.SavedFolderItem.where({ nuggetId: A }).all()).toHaveLength(0);
    expect(await orm.PlaylistItem.where({ nuggetId: A }).all()).toHaveLength(0);
    expect(await orm.History.where({ nuggetId: A }).all()).toHaveLength(0);
    expect(await orm.NuggetSchedule.where({ nuggetId: A }).all()).toHaveLength(0);
    expect(await orm.Comment.where({ nuggetId: A }).all()).toHaveLength(0);

    for (const table of [orm.SavedNugget, orm.SavedFolderItem, orm.PlaylistItem, orm.History, orm.NuggetSchedule, orm.Comment] as any[])
      expect(await table.where({ nuggetId: B }).all()).toHaveLength(1);
  });

  it("keeps the member's note and their folder and playlist, without the Nugget", async () => {
    await removeNuggetReferences(A);

    const notes = await orm.Note.where({ userId: ada }).all();
    expect(notes).toHaveLength(1);
    expect(notes[0].nuggetId).toBeNull();
    expect(notes[0].content).toBe(`${PREFIX}note-ada`);
    expect(await orm.SavedFolder.where({ id: adaOwns.folderId }).first()).not.toBeNull();
    expect(await orm.Playlist.where({ id: adaOwns.playlistId }).first()).not.toBeNull();
  });

  it("takes a member's personal data with the account, and leaves other members alone", async () => {
    await removeMemberData(ada);

    for (const table of [orm.SavedNugget, orm.SavedFolder, orm.Playlist, orm.Note, orm.History, orm.FollowedTopic, orm.UserNotification, orm.PushDeviceToken, orm.UserSession] as any[]) {
      expect(await table.where({ userId: ada }).all()).toHaveLength(0);
      expect(await table.where({ userId: ben }).all()).toHaveLength(1);
    }
    expect(await orm.SavedFolderItem.where({ folderId: adaOwns.folderId }).all()).toHaveLength(0);
    expect(await orm.PlaylistItem.where({ playlistId: adaOwns.playlistId }).all()).toHaveLength(0);
    expect(await orm.SavedFolderItem.where({ folderId: benOwns.folderId }).all()).toHaveLength(1);
    expect(await orm.PlaylistItem.where({ playlistId: benOwns.playlistId }).all()).toHaveLength(1);
  });

  it("keeps the member's comment in the conversation without their name or account", async () => {
    await removeMemberData(ada);

    const comments = await orm.Comment.where({ nuggetId: A }).all();
    expect(comments).toHaveLength(1);
    expect(comments[0].userId).toBeNull();
    expect(comments[0].authorName).toBe("Former member");
    expect(comments[0].body).toBe(`${PREFIX}comment-ada`);

    const other = await orm.Comment.where({ nuggetId: B }).all();
    expect(other[0].userId).toBe(ben);
    expect(other[0].authorName).toBe("Cleanup ben");
  });

  it("never removes payment records", async () => {
    await removeMemberData(ada);
    await removeNuggetReferences(A);
    expect(await orm.BillingTransaction.where({ userId: ada }).all()).toHaveLength(1);
  });

  it("lets the account itself be deleted afterwards", async () => {
    await removeMemberData(ada);
    await orm.User.where({ id: ada }).delete();
    expect(await orm.User.where({ id: ada }).first()).toBeNull();
    expect(await orm.User.where({ id: ben }).first()).not.toBeNull();
  });
});
