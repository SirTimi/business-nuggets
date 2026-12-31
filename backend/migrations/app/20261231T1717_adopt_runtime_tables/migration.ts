#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/3fce1281c3dc27e2a1242578738341a54f6846bdc32be9cc80a9c84472283837/contract';
import endContract from '../../snapshots/3fce1281c3dc27e2a1242578738341a54f6846bdc32be9cc80a9c84472283837/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/47b598d19caeea9007d7991a89413918115ee822c967f6a3421dd132fe0d1636/contract';
import startContract from '../../snapshots/47b598d19caeea9007d7991a89413918115ee822c967f6a3421dd132fe0d1636/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, lit, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'AdminRolePermission',
        columns: [
          col('enabled', 'bool', { notNull: true, codecRef: { codecId: 'pg/bool@1' } }),
          col('permission', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('role', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
        ],
        constraints: [primaryKey(['role', 'permission'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'CommentReport',
        columns: [
          col('commentId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['commentId', 'userId'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'LegalPage',
        columns: [
          col('content', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('slug', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
        ],
        constraints: [primaryKey(['slug'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'NuggetAccessGrant',
        columns: [
          col('expiresAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('id', 'BIGSERIAL', { notNull: true, codecRef: { codecId: 'pg/int8@1' } }),
          col('nuggetId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('openedAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'NuggetAccessSession',
        columns: [
          col('expiresAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('startedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['userId'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'NuggetCollection',
        columns: [
          col('content', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('slug', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'NuggetTopUpBundle',
        columns: [
          col('active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('credits', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('currency', 'text', {
            notNull: true,
            default: lit('USD'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('priceCents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('slug', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('validityDays', 'int4', {
            notNull: true,
            default: lit(90),
            codecRef: { codecId: 'pg/int4@1' },
          }),
        ],
        constraints: [primaryKey(['slug'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'NuggetTopUpCreditLot',
        columns: [
          col('bundleSlug', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'BIGSERIAL', { notNull: true, codecRef: { codecId: 'pg/int8@1' } }),
          col('invalidatedAt', 'timestamptz', { codecRef: { codecId: 'pg/timestamptz-string@1' } }),
          col('originalExpiresAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('purchasedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('reference', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('remainingCredits', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('totalCredits', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'NuggetTopUpOrder',
        columns: [
          col('amountCents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('bundleSlug', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('credits', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('currency', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('reference', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('validityDays', 'int4', {
            notNull: true,
            default: lit(90),
            codecRef: { codecId: 'pg/int4@1' },
          }),
        ],
        constraints: [primaryKey(['reference'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'NuggetTopUpRedemption',
        columns: [
          col('nuggetId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('redeemedAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['userId', 'nuggetId'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'ScriptureVerse',
        columns: [
          col('book', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('chapter', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('text', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('translation', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('verse', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['book', 'chapter', 'verse', 'translation'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'SiteBranding',
        columns: [
          col('content', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'SubscriptionAccessPolicy',
        columns: [
          col('accessDurationHours', 'int4', {
            notNull: true,
            default: lit(24),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('maxNuggets', 'int4', {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('planSlug', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('quotaWindowHours', 'int4', {
            notNull: true,
            default: lit(24),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
        ],
        constraints: [primaryKey(['planSlug'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'TopicCover',
        columns: [
          col('image', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('topicId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['topicId'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'Playlist',
        column: col('description', 'text', {
          notNull: true,
          default: lit(''),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Playlist',
        column: col('shareToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addUnique({
        schema: 'public',
        table: 'NuggetAccessGrant',
        constraint: 'NuggetAccessGrant_userId_nuggetId_key',
        columns: ['userId', 'nuggetId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'NuggetCollection',
        constraint: 'NuggetCollection_slug_key',
        columns: ['slug'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'NuggetTopUpCreditLot',
        constraint: 'NuggetTopUpCreditLot_reference_key',
        columns: ['reference'],
      }),
      /*
        Written by hand. On the live database "Playlist_shareToken_key" is a
        unique index (installed by an operator's SQL file) where the schema
        file's @unique means a unique constraint, and the next step's "add
        constraint" would collide with it. This step turns the index into the
        constraint in place: nothing is rebuilt and no link stops working.
        On a database without the index it has nothing to do and is skipped.
      */
      {
        id: 'unique.Playlist.Playlist_shareToken_key.adopt-index',
        label: 'Turn the unique index "Playlist_shareToken_key" into a unique constraint',
        operationClass: 'additive',
        target: {
          id: 'postgres',
          details: { schema: 'public', objectType: 'unique', name: 'Playlist_shareToken_key', table: 'Playlist' },
        },
        precheck: [],
        execute: [
          {
            description: 'adopt the unique index "Playlist_shareToken_key" as a constraint',
            sql: 'ALTER TABLE "public"."Playlist" ADD CONSTRAINT "Playlist_shareToken_key" UNIQUE USING INDEX "Playlist_shareToken_key"',
          },
        ],
        postcheck: [
          {
            description: 'no unique index "Playlist_shareToken_key" is left without its constraint',
            sql: `SELECT (to_regclass('"public"."Playlist_shareToken_key"') IS NULL OR EXISTS (SELECT 1 FROM "pg_constraint" WHERE "conname" = 'Playlist_shareToken_key' AND "conrelid" = to_regclass('"public"."Playlist"'))) AS "result"`,
          },
        ],
      },
      this.addUnique({
        schema: 'public',
        table: 'Playlist',
        constraint: 'Playlist_shareToken_key',
        columns: ['shareToken'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CommentReport',
        index: 'CommentReport_commentId_idx_b5a4f615',
        columns: ['commentId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CommentReport',
        index: 'CommentReport_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'NuggetAccessGrant',
        index: 'NuggetAccessGrant_user_opened_idx',
        columns: ['userId', 'openedAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'NuggetTopUpCreditLot',
        index: 'NuggetTopUpCreditLot_expiry_idx',
        columns: ['userId', 'originalExpiresAt', 'purchasedAt', 'id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'NuggetTopUpCreditLot',
        index: 'NuggetTopUpCreditLot_user_idx',
        columns: ['userId', 'purchasedAt', 'id'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'CommentReport',
        foreignKey: {
          name: 'CommentReport_commentId_fkey',
          columns: ['commentId'],
          references: { schema: 'public', table: 'Comment', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'CommentReport',
        foreignKey: {
          name: 'CommentReport_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'TopicCover',
        foreignKey: {
          name: 'TopicCover_topicId_fkey',
          columns: ['topicId'],
          references: { schema: 'public', table: 'Topic', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      /*
        Added by hand. The schema file cannot express value rules (CHECK
        constraints) or a partial index, and these tables had them when they
        were created outside the migration set. Each carries the name Postgres
        gave it then, so on a database that already has it the step is skipped,
        and a new database ends up with exactly the same rules.
      */
      this.addCheckConstraint({
        schema: 'public',
        table: 'SubscriptionAccessPolicy',
        constraint: 'SubscriptionAccessPolicy_maxNuggets_check',
        expression: '"maxNuggets" >= 1',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'SubscriptionAccessPolicy',
        constraint: 'SubscriptionAccessPolicy_accessDurationHours_check',
        expression: '"accessDurationHours" BETWEEN 1 AND 8760',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'SubscriptionAccessPolicy',
        constraint: 'SubscriptionAccessPolicy_quotaWindowHours_check',
        expression: '"quotaWindowHours" BETWEEN 1 AND 8760',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'SiteBranding',
        constraint: 'SiteBranding_id_check',
        expression: '"id" = 1',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'NuggetTopUpBundle',
        constraint: 'NuggetTopUpBundle_credits_check',
        expression: '"credits" BETWEEN 1 AND 10000',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'NuggetTopUpBundle',
        constraint: 'NuggetTopUpBundle_priceCents_check',
        expression: '"priceCents" BETWEEN 1 AND 1000000000',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'NuggetTopUpBundle',
        constraint: 'NuggetTopUpBundle_validityDays_check',
        expression: '"validityDays" BETWEEN 1 AND 3650',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'NuggetTopUpOrder',
        constraint: 'NuggetTopUpOrder_credits_check',
        expression: '"credits" > 0',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'NuggetTopUpOrder',
        constraint: 'NuggetTopUpOrder_amountCents_check',
        expression: '"amountCents" > 0',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'NuggetTopUpOrder',
        constraint: 'NuggetTopUpOrder_validityDays_check',
        expression: '"validityDays" > 0',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'NuggetTopUpCreditLot',
        constraint: 'NuggetTopUpCreditLot_totalCredits_check',
        expression: '"totalCredits" > 0',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'NuggetTopUpCreditLot',
        constraint: 'NuggetTopUpCreditLot_remainingCredits_check',
        expression: '"remainingCredits" >= 0',
      }),
      // Credits that can still be spent: the lookup made every time a member opens a Nugget with a Top-up.
      this.createIndex({
        schema: 'public',
        table: 'NuggetTopUpCreditLot',
        index: 'NuggetTopUpCreditLot_available_idx',
        columns: ['userId', 'originalExpiresAt', 'purchasedAt', 'id'],
        extras: { where: '"invalidatedAt" IS NULL AND "remainingCredits" > 0' },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
