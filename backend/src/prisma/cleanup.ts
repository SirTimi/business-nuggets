import { Logger } from "@nestjs/common";

import { db } from "./db";

/*
  What goes with a Nugget or an account when it is deleted.

  Several tables point at a Nugget or a member by id without a database
  link (a foreign key), so deleting the Nugget or the member used to leave
  their rows behind: saved items that open nothing, history for a Nugget
  that no longer exists, sessions and notifications for nobody.

  Two kinds of table are handled differently:

    - Tables the migration set owns. The API's database account can always
      delete from these, and a failure stops the delete.
    - Tables that were created outside the migration set (access grants and
      top-up credits). They may not exist yet, and the API's account may not
      be allowed to delete from them, so these are attempted and a failure is
      logged rather than blocking the delete.

  Payment records are never removed: BillingTransaction and
  NuggetTopUpOrder rows stay as the record of money received.
*/

const logger = new Logger("Cleanup");

type Deletion = { affectedCount(): { build(): unknown } };

async function run(statement: Deletion): Promise<void> {
  await db.runtime().execute(statement.affectedCount().build() as never);
}

async function attempt(table: string, statement: Deletion): Promise<void> {
  try {
    await run(statement);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    // Not created yet: nothing to clean up, and nothing worth a log line.
    if (/relation "[^"]+" does not exist/.test(reason)) return;
    logger.warn(`Could not clean up ${table}: ${reason}`);
  }
}

/** Removes everything that points at a Nugget. Call before deleting it. */
export async function removeNuggetReferences(nuggetId: string): Promise<void> {
  await run(db.raw.sql`DELETE FROM "SavedNugget" WHERE "nuggetId" = ${nuggetId}`);
  await run(db.raw.sql`DELETE FROM "SavedFolderItem" WHERE "nuggetId" = ${nuggetId}`);
  await run(db.raw.sql`DELETE FROM "PlaylistItem" WHERE "nuggetId" = ${nuggetId}`);
  await run(db.raw.sql`DELETE FROM "History" WHERE "nuggetId" = ${nuggetId}`);
  await run(db.raw.sql`DELETE FROM "NuggetSchedule" WHERE "nuggetId" = ${nuggetId}`);
  await run(db.raw.sql`DELETE FROM "Comment" WHERE "nuggetId" = ${nuggetId}`);

  // A member's note is their own writing: it is kept, no longer tied to the Nugget.
  await run(db.raw.sql`UPDATE "Note" SET "nuggetId" = NULL WHERE "nuggetId" = ${nuggetId}`);

  await attempt("NuggetAccessGrant", db.raw.sql`DELETE FROM "NuggetAccessGrant" WHERE "nuggetId" = ${nuggetId}`);
  await attempt("NuggetTopUpRedemption", db.raw.sql`DELETE FROM "NuggetTopUpRedemption" WHERE "nuggetId" = ${nuggetId}`);
}

/** Removes a member's personal data. Call before deleting the account. */
export async function removeMemberData(userId: number): Promise<void> {
  await run(db.raw.sql`DELETE FROM "SavedNugget" WHERE "userId" = ${userId}`);
  await run(db.raw.sql`
    DELETE FROM "SavedFolderItem"
    WHERE "folderId" IN (SELECT "id" FROM "SavedFolder" WHERE "userId" = ${userId})
  `);
  await run(db.raw.sql`DELETE FROM "SavedFolder" WHERE "userId" = ${userId}`);
  await run(db.raw.sql`
    DELETE FROM "PlaylistItem"
    WHERE "playlistId" IN (SELECT "id" FROM "Playlist" WHERE "userId" = ${userId})
  `);
  await run(db.raw.sql`DELETE FROM "Playlist" WHERE "userId" = ${userId}`);
  await run(db.raw.sql`DELETE FROM "Note" WHERE "userId" = ${userId}`);
  await run(db.raw.sql`DELETE FROM "History" WHERE "userId" = ${userId}`);
  await run(db.raw.sql`DELETE FROM "FollowedTopic" WHERE "userId" = ${userId}`);
  await run(db.raw.sql`DELETE FROM "UserNotification" WHERE "userId" = ${userId}`);
  await run(db.raw.sql`DELETE FROM "PushDeviceToken" WHERE "userId" = ${userId}`);
  await run(db.raw.sql`DELETE FROM "UserSession" WHERE "userId" = ${userId}`);

  // Comments stay in the conversation without the member's name or account.
  await run(db.raw.sql`
    UPDATE "Comment" SET "userId" = NULL, "authorName" = 'Former member' WHERE "userId" = ${userId}
  `);

  await attempt("NuggetAccessGrant", db.raw.sql`DELETE FROM "NuggetAccessGrant" WHERE "userId" = ${userId}`);
  await attempt("NuggetAccessSession", db.raw.sql`DELETE FROM "NuggetAccessSession" WHERE "userId" = ${userId}`);
  await attempt("NuggetTopUpRedemption", db.raw.sql`DELETE FROM "NuggetTopUpRedemption" WHERE "userId" = ${userId}`);
  await attempt("NuggetTopUpCreditLot", db.raw.sql`DELETE FROM "NuggetTopUpCreditLot" WHERE "userId" = ${userId}`);
}
