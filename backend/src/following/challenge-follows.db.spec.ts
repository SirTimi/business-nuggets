/*
 * Challenge follows and account settings against a real Postgres database.
 * Runs only when NUGGET_LIST_DB_TESTS=1 (see nuggets/nugget-list.query.db.spec.ts).
 */
import { db } from "../prisma/db";
import { FollowingService, MAX_FOLLOWED_CHALLENGES } from "./following.service";
import { UsersService } from "../users/users.service";
import { defaultAccountSettings } from "../users/account-settings";

const suite = process.env.NUGGET_LIST_DB_TESTS === "1" ? describe : describe.skip;
const PREFIX = "chfollow-test-";
const orm = db.orm.public;
const following = new FollowingService();
// Only the settings methods are used; they need none of the service's collaborators.
const users = new (UsersService as any)() as UsersService;

function nuggetRow(key: string, challenges: string[], status = "published") {
  return {
    id: `${PREFIX}${key}`, slug: `${PREFIX}${key}`, number: 920000 + key.charCodeAt(0), title: `Follows ${key}`,
    topic: "Leadership", tag: "leadership", scriptureRef: "Proverbs 1:1", scriptureText: "Text", image: "/i.png",
    keyPrinciple: "Principle", marketplaceApplication: "Apply", practicalActionPlan: [], duration: "00:00",
    isGold: false, book: "Proverbs", bibleSection: "Wisdom Literature", challenges, status, featured: false,
    publishedAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
}

async function member(key: string) {
  const created = await orm.User.create({ name: `Member ${key}`, email: `${PREFIX}${key}@example.com`, passwordHash: "x" });
  return created!.id;
}

async function clear() {
  for (const user of (await orm.User.all()).filter((row) => row.email.startsWith(PREFIX))) await orm.User.where({ id: user.id }).delete();
  for (const key of ["a", "b", "d"]) await orm.Nugget.where({ id: `${PREFIX}${key}` }).delete();
}

const CASH = "CF Cash flow / runway & reserves";
const HIRING = "CF Hiring";

suite("challenge follows and account settings (real database)", () => {
  let ada = 0;
  let ben = 0;

  beforeAll(async () => {
    await clear();
    await orm.Nugget.create(nuggetRow("a", [CASH, HIRING]) as never);
    await orm.Nugget.create(nuggetRow("b", [CASH]) as never);
    await orm.Nugget.create(nuggetRow("d", ["CF Draft only"], "draft") as never);
    ada = await member("ada");
    ben = await member("ben");
  });

  afterAll(clear);

  it("a new member follows nothing", async () => {
    expect(await following.getFollowedChallenges(ada)).toEqual({ challenges: [] });
  });

  it("follows a challenge by its exact name, once, for that member only", async () => {
    expect((await following.followChallenge(ada, `  ${CASH} `)).challenges).toEqual([CASH]);
    expect((await following.followChallenge(ada, CASH)).challenges).toEqual([CASH]);
    expect((await following.followChallenge(ada, HIRING)).challenges).toEqual([CASH, HIRING]);
    expect((await following.getFollowedChallenges(ben)).challenges).toEqual([]);
  });

  it("refuses a challenge no published Nugget carries", async () => {
    await expect(following.followChallenge(ada, "CF No such challenge")).rejects.toMatchObject({ status: 404 });
    await expect(following.followChallenge(ada, "CF Draft only")).rejects.toMatchObject({ status: 404 });
    // Names are exact: another case is another (unknown) name.
    await expect(following.followChallenge(ada, HIRING.toLowerCase())).rejects.toMatchObject({ status: 404 });
    expect((await following.getFollowedChallenges(ada)).challenges).toEqual([CASH, HIRING]);
  });

  it("ten follow requests at once still store the name once", async () => {
    await Promise.all(Array.from({ length: 10 }, () => following.followChallenge(ben, CASH)));
    expect((await following.getFollowedChallenges(ben)).challenges).toEqual([CASH]);
  });

  it("stops at the cap with a clear message", async () => {
    const filler = Array.from({ length: MAX_FOLLOWED_CHALLENGES - 1 }, (_, index) => `filler ${index}`);
    await orm.User.where({ id: ben }).update({ followedChallenges: [CASH, ...filler] });
    await expect(following.followChallenge(ben, HIRING)).rejects.toMatchObject({ status: 400, message: expect.stringContaining("up to 100") });
    // Already followed is still fine at the cap.
    expect((await following.followChallenge(ben, CASH)).challenges).toHaveLength(MAX_FOLLOWED_CHALLENGES);
  });

  it("unfollows, and unfollowing twice is not an error", async () => {
    expect((await following.unfollowChallenge(ada, CASH)).challenges).toEqual([HIRING]);
    expect((await following.unfollowChallenge(ada, CASH)).challenges).toEqual([HIRING]);
    // A challenge that has since been removed from every Nugget can still be unfollowed.
    await orm.User.where({ id: ada }).update({ followedChallenges: [HIRING, "CF Retired challenge"] });
    expect((await following.unfollowChallenge(ada, "CF Retired challenge")).challenges).toEqual([HIRING]);
  });

  it("settings: defaults until saved, then a partial save keeps the rest", async () => {
    expect(await users.getAccountSettings(ada)).toEqual({ settings: defaultAccountSettings(), saved: false });

    const first = await users.updateAccountSettings(ada, { playback: { audioSpeed: "1.5x" } });
    expect(first.saved).toBe(true);
    expect(first.settings.playback).toEqual({ audioSpeed: "1.5x", autoplay: true });

    await users.updateAccountSettings(ada, { notifications: { dailyNugget: { email: false } } });
    const read = await users.getAccountSettings(ada);
    expect(read.saved).toBe(true);
    expect(read.settings.playback.audioSpeed).toBe("1.5x");
    expect(read.settings.notifications.dailyNugget).toEqual({ email: false, inApp: true });
    expect(read.settings.downloads).toEqual(defaultAccountSettings().downloads);

    // Another member is untouched.
    expect((await users.getAccountSettings(ben)).saved).toBe(false);
  });

  it("settings: saves arriving together, each changing something different, all land", async () => {
    const carl = await member("carl");
    await Promise.all([
      users.updateAccountSettings(carl, { playback: { audioSpeed: "2.0x" } }),
      users.updateAccountSettings(carl, { playback: { autoplay: false } }),
      users.updateAccountSettings(carl, { downloads: { wifiOnly: false } }),
      users.updateAccountSettings(carl, { notifications: { dailyNugget: { email: false } } }),
      users.updateAccountSettings(carl, { notifications: { accountAlerts: { inApp: false } } }),
    ]);
    const { settings } = await users.getAccountSettings(carl);
    expect(settings.playback).toEqual({ audioSpeed: "2.0x", autoplay: false });
    expect(settings.downloads.wifiOnly).toBe(false);
    expect(settings.notifications.dailyNugget.email).toBe(false);
    expect(settings.notifications.accountAlerts.inApp).toBe(false);
    // Everything nobody touched is still the default.
    expect(settings.downloads.downloadAudio).toBe(true);
    expect(settings.notifications.followedTopics).toEqual({ email: false, inApp: true });
  });

  it("settings: a damaged stored value reads as the defaults instead of failing", async () => {
    await orm.User.where({ id: ben }).update({ accountSettings: "{broken" });
    expect((await users.getAccountSettings(ben)).settings).toEqual(defaultAccountSettings());
    expect((await users.updateAccountSettings(ben, { downloads: { wifiOnly: false } })).settings.downloads.wifiOnly).toBe(false);
  });

  it("deleting the account takes both with it", async () => {
    const gone = await member("gone");
    await following.followChallenge(gone, CASH);
    await users.updateAccountSettings(gone, { playback: { autoplay: false } });
    await orm.User.where({ id: gone }).delete();
    await expect(following.getFollowedChallenges(gone)).rejects.toMatchObject({ status: 404 });
  });
});
