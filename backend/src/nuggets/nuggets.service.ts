import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { db } from "../prisma/db";
import { removeNuggetReferences } from "../prisma/cleanup";
import { hasActivePaidSubscription, hasPaidReadingAccess, isPaidSubscriptionInGrace, paidReadingExpiry, graceGrantExpiry, keptSelectionExpiry } from "./paid-history-access";
import { TopUpsService } from "../topups/topups.service";
import { monthlyNuggetAllowanceExpiry } from "./monthly-nugget-allowance";
import { DEFAULT_FREE_MONTHLY_NUGGETS, gateTeaser, lockedTeaser, publicPreviewIds, withoutReaderFields } from "./nugget-access";
import { findPublishedNuggetPage } from "./nugget-list.query";
import { nuggetListSort } from "./nugget-list.types";
import { memberSignals, rankForMember, type RankRow } from "./recommendations";

/** Largest page the list endpoint serves. A page is card fields only, so this stays light. */
export const MAX_LIST_PAGE_SIZE = 500;


import {
  CreateNuggetDto,
} from "./dto/create-nugget.dto";

import {
  UpdateNuggetDto,
} from "./dto/update-nugget.dto";

type LockedNuggetPreview<T> = Omit<
  T,
  | "isGold"
  | "scriptureText"
  | "keyPrinciple"
  | "details"
  | "marketplaceApplication"
  | "practicalActionPlan"
  | "audioUrl"
  | "nuggetAudioUrl"
> & {
  isGold: true;
  locked: true;
  scriptureText: string;
  keyPrinciple: string;
  details: string;
  marketplaceApplication: string;
  practicalActionPlan: readonly string[];
  audioUrl: null;
  nuggetAudioUrl: null;
};

/** First key of the per-member lock taken while a Nugget selection is counted and recorded. */
const NUGGET_ACCESS_LOCK = 4201;

@Injectable()
export class NuggetsService {
  constructor(private readonly topups: TopUpsService) {}

  private async hasPremiumAccess(
    userId?: number,
  ) {
    if (!userId) {
      return false;
    }

    const user =
      await db.orm.public.User
        .where({
          id: userId,
        })
        .first();

    if (!user) {
      return false;
    }

    return (
      user.role === "owner" ||
      Boolean(user.adminRole) ||
      hasPaidReadingAccess(user)
    );
  }

  /** Same rule as the list endpoint, without loading every Nugget's text. */
  private async getPublicPreviewIds() {
    const published = await db.runtime().query(db.raw.sql`
      SELECT "id", "number", "isGold", "publishedAt"
      FROM "Nugget"
      WHERE "status" = 'published'
    `.returnsRow({
      id: "pg/text@1",
      number: "pg/int4@1",
      isGold: "pg/bool@1",
      publishedAt: "pg/timestamptz-string@1",
    }).build());
    return publicPreviewIds(published);
  }

  private accessTables?: Promise<void>;

  private ensureAccessTables() {
    if (!this.accessTables) {
      this.accessTables = (async () => {
        await db.runtime().execute(db.raw.sql`
          CREATE TABLE IF NOT EXISTS "SubscriptionAccessPolicy" (
            "planSlug" text PRIMARY KEY,
            "maxNuggets" integer NOT NULL DEFAULT 1 CHECK ("maxNuggets" >= 1),
            "accessDurationHours" integer NOT NULL DEFAULT 24 CHECK ("accessDurationHours" BETWEEN 1 AND 8760),
            "quotaWindowHours" integer NOT NULL DEFAULT 24 CHECK ("quotaWindowHours" BETWEEN 1 AND 8760),
            "updatedAt" timestamptz NOT NULL DEFAULT NOW()
          )
        `.affectedCount().build());
        await db.runtime().execute(db.raw.sql`
          CREATE TABLE IF NOT EXISTS "NuggetAccessSession" (
            "userId" integer PRIMARY KEY,
            "startedAt" timestamptz NOT NULL,
            "expiresAt" timestamptz NOT NULL
          )
        `.affectedCount().build());
        await db.runtime().execute(db.raw.sql`
          CREATE TABLE IF NOT EXISTS "NuggetAccessGrant" (
            "id" bigserial PRIMARY KEY,
            "userId" integer NOT NULL,
            "nuggetId" text NOT NULL,
            "openedAt" timestamptz NOT NULL DEFAULT NOW(),
            "expiresAt" timestamptz NOT NULL,
            UNIQUE ("userId", "nuggetId")
          )
        `.affectedCount().build());
        await db.runtime().execute(db.raw.sql`
          CREATE INDEX IF NOT EXISTS "NuggetAccessGrant_user_opened_idx"
          ON "NuggetAccessGrant" ("userId", "openedAt")
        `.affectedCount().build());
      })().catch(error => {
        this.accessTables = undefined;
        throw error;
      });
    }
    return this.accessTables;
  }

  private async getAccessContext(userId: number) {
    await this.ensureAccessTables();
    const user = await db.orm.public.User.where({ id: userId }).first();
    if (!user) throw new ForbiddenException("A valid account is required to open this nugget.");

    const isAdmin = user.role === "owner" || Boolean(user.adminRole);
    const paidActive = hasPaidReadingAccess(user);
    const planSlug = paidActive && user.subscriptionPlan
      ? user.subscriptionPlan
      : "free";

    let policies = await db.runtime().query(db.raw.sql`
      SELECT "maxNuggets", "accessDurationHours", "quotaWindowHours"
      FROM "SubscriptionAccessPolicy"
      WHERE "planSlug" = ${planSlug}
      LIMIT 1
    `.returnsRow({
      maxNuggets: "pg/int4@1",
      accessDurationHours: "pg/int4@1",
      quotaWindowHours: "pg/int4@1",
    }).build());

    if (!policies.length) {
      const maxNuggets = planSlug === "free" ? DEFAULT_FREE_MONTHLY_NUGGETS : 5;
      await db.runtime().execute(db.raw.sql`
        INSERT INTO "SubscriptionAccessPolicy"
          ("planSlug", "maxNuggets", "accessDurationHours", "quotaWindowHours")
        VALUES (${planSlug}, ${maxNuggets}, 24, 24)
        ON CONFLICT ("planSlug") DO NOTHING
      `.affectedCount().build());
      policies = await db.runtime().query(db.raw.sql`
        SELECT "maxNuggets", "accessDurationHours", "quotaWindowHours"
        FROM "SubscriptionAccessPolicy"
        WHERE "planSlug" = ${planSlug}
        LIMIT 1
      `.returnsRow({
        maxNuggets: "pg/int4@1",
        accessDurationHours: "pg/int4@1",
        quotaWindowHours: "pg/int4@1",
      }).build());
    }

    // Only verified, paid transactions can restore an older server-granted opening.
    const payments = paidActive
      ? await db.orm.public.BillingTransaction.where({ userId, status: "paid" }).all()
      : [];
    const latestPaidAt = payments.reduce<string | null>((latest, transaction) => {
      if (transaction.planSlug === "free" || transaction.planSlug.startsWith("topup:") || !transaction.paidAt) return latest;
      const paymentTime = Date.parse(transaction.paidAt);
      if (!Number.isFinite(paymentTime)) return latest;
      return !latest || paymentTime > Date.parse(latest) ? transaction.paidAt : latest;
    }, null);

    return {
      user,
      isAdmin,
      latestPaidAt,
      policy: policies[0] ?? { maxNuggets: 1, accessDurationHours: 24, quotaWindowHours: 24 },
    };
  }

  private async getUserGrants(userId: number) {
    await this.ensureAccessTables();
    return db.runtime().query(db.raw.sql`
      SELECT "nuggetId", "openedAt", "expiresAt"
      FROM "NuggetAccessGrant"
      WHERE "userId" = ${userId}
    `.returnsRow({
      nuggetId: "pg/text@1",
      openedAt: "pg/timestamptz-string@1",
      expiresAt: "pg/timestamptz-string@1",
    }).build());
  }

  private async getUserAccessSession(userId: number) {
    await this.ensureAccessTables();
    const rows = await db.runtime().query(db.raw.sql`
      SELECT "startedAt", "expiresAt"
      FROM "NuggetAccessSession"
      WHERE "userId" = ${userId}
      LIMIT 1
    `.returnsRow({
      startedAt: "pg/timestamptz-string@1",
      expiresAt: "pg/timestamptz-string@1",
    }).build());
    return rows[0] ?? null;
  }

  private sessionNeedsReset(
    session: { startedAt: string; expiresAt: string } | null,
    context: Awaited<ReturnType<NuggetsService["getAccessContext"]>>,
    now: number,
  ): boolean {
    if (!session || Date.parse(session.expiresAt) <= now) return true;
    // A verified renewal or upgrade starts a fresh selection allowance.
    if (context.latestPaidAt && Date.parse(session.startedAt) < Date.parse(context.latestPaidAt)) return true;
    // Do not carry a paid reading window past subscription expiry.
    const oldPaidExpiry = Date.parse(context.user.subscriptionExpiresAt ?? "");
    return Number.isFinite(oldPaidExpiry) &&
      oldPaidExpiry <= now &&
      Date.parse(session.startedAt) < oldPaidExpiry;
  }

  private effectiveAccessExpiry(
    sessionExpiry: string,
    user: Awaited<ReturnType<NuggetsService["getAccessContext"]>>["user"],
  ): string {
    // The three-day grace must not be cut off by a client-side expiry timer.
    const paidExpiry = hasPaidReadingAccess(user)
      ? Date.parse(paidReadingExpiry(user) ?? "")
      : NaN;
    return Number.isFinite(paidExpiry) && paidExpiry < Date.parse(sessionExpiry)
      ? user.subscriptionExpiresAt!
      : sessionExpiry;
  }

  private async openNuggetAccess(
    userId: number,
    nuggetId: string,
    context: Awaited<ReturnType<NuggetsService["getAccessContext"]>>,
  ) {
    const { policy } = context;
    const now = new Date();

    /*
      Counting what is already selected and recording the new selection happen
      in one transaction, behind a lock held per member. Without it, several
      requests arriving together each counted "4 of 5 used" and each opened a
      Nugget, so a member could open more than the plan allows by opening
      several tabs at once. Requests from different members never wait on each
      other.
    */
    const outcome = await db.transaction(async (tx) => {
      await tx.execute(db.raw.sql`
        SELECT pg_advisory_xact_lock(${NUGGET_ACCESS_LOCK}::int, ${userId}::int)
      `.affectedCount().build());

      const sessions = await tx.query(db.raw.sql`
        SELECT "startedAt", "expiresAt"
        FROM "NuggetAccessSession"
        WHERE "userId" = ${userId}
        LIMIT 1
      `.returnsRow({
        startedAt: "pg/timestamptz-string@1",
        expiresAt: "pg/timestamptz-string@1",
      }).build());
      let session: { startedAt: string; expiresAt: string } | null = sessions[0] ?? null;

      // Each selection batch lasts one actual calendar month from the first opening.
      // The legacy accessDurationHours column is retained for API/schema compatibility
      // but no longer controls the allowance.
      if (!session || this.sessionNeedsReset(session, context, now.getTime())) {
        const expiresAt = new Date(monthlyNuggetAllowanceExpiry(now.toISOString()));
        await tx.execute(db.raw.sql`
          INSERT INTO "NuggetAccessSession" ("userId", "startedAt", "expiresAt")
          VALUES (${userId}, ${now.toISOString()}, ${expiresAt.toISOString()})
          ON CONFLICT ("userId") DO UPDATE SET
            "startedAt" = EXCLUDED."startedAt",
            "expiresAt" = EXCLUDED."expiresAt"
        `.affectedCount().build());
        session = { startedAt: now.toISOString(), expiresAt: expiresAt.toISOString() };
      }

      const selected = await tx.query(db.raw.sql`
        SELECT "nuggetId"
        FROM "NuggetAccessGrant"
        WHERE "userId" = ${userId} AND "openedAt" >= ${session.startedAt}::timestamptz
      `.returnsRow({ nuggetId: "pg/text@1" }).build());

      if (selected.some((grant) => grant.nuggetId === nuggetId)) {
        return { opened: true, session };
      }

      if (selected.length >= policy.maxNuggets) {
        return { opened: false, session };
      }

      await tx.execute(db.raw.sql`
        INSERT INTO "NuggetAccessGrant" ("userId", "nuggetId", "openedAt", "expiresAt")
        VALUES (${userId}, ${nuggetId}, ${session.startedAt}, ${session.expiresAt})
        ON CONFLICT ("userId", "nuggetId") DO UPDATE SET
          "openedAt" = EXCLUDED."openedAt",
          "expiresAt" = EXCLUDED."expiresAt"
      `.affectedCount().build());

      return { opened: true, session };
    });

    const { session } = outcome;

    if (!outcome.opened) {
      if (hasActivePaidSubscription(context.user)) {
        // An unused paid Top-up credit can extend the selection allowance.
        // The redemption is its own transaction and cannot spend a credit twice.
        await this.topups.redeem(userId, nuggetId, paidReadingExpiry(context.user)!);
        return { openedAt: now.toISOString(), expiresAt: paidReadingExpiry(context.user)! };
      }
      throw new ForbiddenException({
        statusCode: 403,
        code: "NUGGET_QUOTA_REACHED",
        message: `You have selected all ${policy.maxNuggets} Nuggets in your monthly allowance. You can select new Nuggets when the next monthly period starts.`,
        maxNuggets: policy.maxNuggets,
        allowancePeriod: "monthly",
        nextAvailableAt: session.expiresAt,
      });
    }

    return { openedAt: session.startedAt, expiresAt: session.expiresAt };
  }

  private toLockedPreview<
    T extends {
      number: number;
      title: string;
      topic: string;
      tag: string;
      scriptureRef: string;
      scriptureText: string;
      keyPrinciple: string;
      marketplaceApplication: string;
      practicalActionPlan: readonly string[];
      book: string;
      bibleSection: string;
      isGold: boolean;
      featured: boolean;
      audioUrl?: string | null;
    },
  >(
    nugget: T,
  ): LockedNuggetPreview<T> {
    return {
      ...nugget,
      isGold: true,
      locked: true,
      scriptureText: "",
      keyPrinciple: "",
      details: "",
      marketplaceApplication:
        "",
      practicalActionPlan: [],
      audioUrl: null,
      nuggetAudioUrl: null,
    };
  }

  /* =========================================================
     GET PUBLISHED NUGGETS
     SEARCH + FILTER + SORT + PAGINATION
  ========================================================= */

  /**
   * The Nuggets to recommend to this member (or the newest, for a visitor),
   * best first, as list cards with the usual access decisions.
   */
  async getRecommendedNuggets(
    limit: number,
    userId?: number,
  ) {
    const count = Math.min(Math.max(Math.trunc(limit) || 4, 1), 24);

    const [member, followed, rows] = await Promise.all([
      userId ? db.orm.public.User.where({ id: userId }).first() : null,
      userId ? db.orm.public.FollowedTopic.where({ userId }).all() : [],
      db.orm.public.Nugget.where({ status: "published" })
        .select(
          "id", "number", "publishedAt", "title", "topic", "tag", "keyPrinciple",
          "marketplaceApplication", "scriptureRef", "scriptureText", "challenges", "practicalActionPlan",
        )
        .all(),
    ]);

    const ids = rankForMember(
      rows as RankRow[],
      // Followed challenges count like followed topics: a Nugget tagged with one ranks higher.
      memberSignals(member ?? {}, [...followed.map((item) => item.topic), ...(member?.followedChallenges ?? [])]),
      count,
    );

    const listing = await this.getPublishedNuggets({ ids, limit: String(Math.max(ids.length, 1)) }, userId);
    const order = new Map(ids.map((id, index) => [id, index]));

    return {
      ...listing,
      data: [...listing.data].sort((a, b) => (order.get(String(a.id)) ?? 0) - (order.get(String(b.id)) ?? 0)),
    };
  }

  async getPublishedNuggets(
    query?: {
      search?: string;
      topic?: string;
      book?: string;
      topics?: string[];
      books?: string[];
      challenge?: string;
      slugs?: string[];
      ids?: string[];
      hasAudio?: boolean;
      hasMusic?: boolean;
      bibleSection?: string;
      gold?: string;
      featured?: string;
      sort?: string;
      page?: string;
      limit?: string;
      previewFirst?: string;
    },
    userId?: number,
  ) {
    const premium =
      await this.hasPremiumAccess(
        userId,
      );

    // Everyone may read the public previews; they never use a monthly allowance.
    const previewIds = premium
      ? new Set<string>()
      : await this.getPublicPreviewIds();

    const page =
      Math.max(
        Number.parseInt(
          query?.page ??
            "1",
          10,
        ) || 1,
        1,
      );

    const limit =
      Math.min(
        Math.max(
          Number.parseInt(
            query?.limit ??
              "12",
            10,
          ) || 12,
          1,
        ),
        MAX_LIST_PAGE_SIZE,
      );

    // The database filters, searches, sorts, counts and pages. Only this
    // page's rows are loaded, and without the full teaching text.
    const listing = await findPublishedNuggetPage({
      filters: {
        search: query?.search,
        topic: query?.topic,
        book: query?.book,
        topics: query?.topics,
        books: query?.books,
        challenge: query?.challenge,
        slugs: query?.slugs,
        ids: query?.ids,
        hasAudio: query?.hasAudio,
        hasMusic: query?.hasMusic,
        bibleSection: query?.bibleSection,
        gold: query?.gold === "true" ? true : query?.gold === "false" ? false : undefined,
        featured: query?.featured === "true" ? true : query?.featured === "false" ? false : undefined,
      },
      sort: nuggetListSort(query?.sort),
      offset: (page - 1) * limit,
      limit,
      // Lets a page lead with the Nuggets a guest can open (the visitor homepage).
      firstIds: query?.previewFirst === "true" ? [...previewIds] : [],
    });

    // A list item is a card. The teaching itself is served by the single-Nugget
    // endpoint, to those entitled to it.
    const published = listing.rows.map((row) => ({
      ...row,
      details: "",
      practicalActionPlan: [] as string[],
    }));

    let nuggets: any[] =
      published.map(
        (nugget) => {
          if (premium) {
            return {
              ...nugget,
              locked: false,
            };
          }

          if (nugget.isGold) {
            // Gold stays Premium-only. Guests get the same reason code members already receive.
            return {
              ...this.toLockedPreview(
                nugget,
              ),
              accessLocked: true,
              accessAvailable: false,
              accessReason: "PREMIUM_REQUIRED",
            };
          }

          if (previewIds.has(nugget.id)) {
            return {
              ...nugget,
              locked: false,
              accessLocked: false,
              accessAvailable: true,
              publicPreview: true,
            };
          }

          if (!userId) {
            // Guests only read the public previews. A free account opens more.
            return lockedTeaser(nugget, "ACCOUNT_REQUIRED");
          }

          // Free member: the monthly allowance below decides.
          return {
            ...nugget,
            locked: false,
          };
        },
      );

    let accessSummary: Record<string, unknown> = {
      maxNuggets: null,
      accessDurationHours: null,
      quotaWindowHours: null,
      used: 0,
      remaining: null,
    };

    if (userId) {
      const context = await this.getAccessContext(userId);
      if (!context.isAdmin) {
        const grants = await this.getUserGrants(userId);
        const session = await this.getUserAccessSession(userId);
        const now = Date.now();
        const inGrace = isPaidSubscriptionInGrace(context.user, now);
        const canChooseNew = !inGrace;
        const redeemedIds = hasPaidReadingAccess(context.user, now)
          ? await this.topups.getRedeemedIds(userId).catch(() => new Set<string>())
          : new Set<string>();
        const topUpWallet = hasActivePaidSubscription(context.user, now)
          ? await this.topups.getWallet(userId).catch(() => null)
          : null;
        const sessionActive = !this.sessionNeedsReset(session, context, now);
        const selectedGrants = sessionActive
          ? grants.filter(grant => new Date(grant.openedAt).getTime() >= new Date(session!.startedAt).getTime())
          : [];
        const usedIds = new Set(selectedGrants.map(grant => grant.nuggetId));
        const grantByNugget = new Map(selectedGrants.map(grant => [grant.nuggetId, grant]));
        const previousGrants = new Map(grants.map(grant => [grant.nuggetId, grant]));

        nuggets = nuggets.map((nugget: any) => {
          if (nugget.isGold && !premium) {
            return { ...nugget, accessLocked: true, accessAvailable: false, accessReason: "PREMIUM_REQUIRED" };
          }
          // Public previews are already open and never count against the allowance.
          if (nugget.publicPreview) return nugget;

          const previousGrant = previousGrants.get(nugget.id);
          const graceExpiry = graceGrantExpiry(context.user, previousGrant, now);
          if (graceExpiry) {
            return { ...nugget, locked: false, accessLocked: false, accessAvailable: true,
              accessInGrace: true, accessExpiresAt: graceExpiry };
          }
          if (redeemedIds.has(nugget.id)) {
            return { ...nugget, locked: false, accessLocked: false, accessAvailable: true,
              accessFromTopUp: true, accessExpiresAt: paidReadingExpiry(context.user) };
          }
          const restoredExpiry = keptSelectionExpiry(context.user, previousGrant);
          if (restoredExpiry) {
            return {
              ...nugget, locked: false, accessLocked: false, accessAvailable: true,
              accessRestored: true, accessExpiresAt: restoredExpiry,
            };
          }

          const grant = grantByNugget.get(nugget.id);
          const active = Boolean(sessionActive && grant);
          const canOpen = canChooseNew && !active && (usedIds.size < context.policy.maxNuggets || Boolean(topUpWallet?.balance));

          if (active) {
            return {
              ...nugget,
              locked: false,
              accessLocked: false,
              accessAvailable: true,
              accessExpiresAt: session ? this.effectiveAccessExpiry(session.expiresAt, context.user) : null,
            };
          }

          return {
            ...nugget,
            locked: true,
            accessLocked: true,
            accessAvailable: canOpen,
            accessReason: inGrace ? "SUBSCRIPTION_GRACE"
              : session && !sessionActive ? "ACCESS_PERIOD_EXPIRED"
              : canOpen ? "OPEN_TO_START" : "NUGGET_QUOTA_REACHED",
            accessAvailableAt: sessionActive && session ? this.effectiveAccessExpiry(session.expiresAt, context.user) : null,
            accessExpiresAt: null,
            scriptureText: "",
            keyPrinciple: "",
            details: "",
            marketplaceApplication: "",
            practicalActionPlan: [],
            audioUrl: null,
            nuggetAudioUrl: null,
          };
        });

        accessSummary = {
          maxNuggets: context.policy.maxNuggets,
          accessDurationHours: context.policy.accessDurationHours,
          quotaWindowHours: context.policy.quotaWindowHours,
          allowancePeriod: "monthly",
          startedAt: sessionActive ? session?.startedAt : null,
          expiresAt: sessionActive && session ? this.effectiveAccessExpiry(session.expiresAt, context.user) : null,
          used: usedIds.size,
          remaining: Math.max(0, context.policy.maxNuggets - usedIds.size),
          topUpRemaining: topUpWallet?.balance ?? 0,
          subscriptionInGrace: inGrace,
          graceEndsAt: inGrace ? paidReadingExpiry(context.user) : null,
        };
      }
    }

    // The full teaching (Reader) is Premium. Opened Nuggets keep their preview-level text and audio.
    if (!premium) {
      nuggets = nuggets.map((nugget) => nugget.locked ? nugget : withoutReaderFields(nugget));
    }

    const total = listing.total;

    const totalPages =
      Math.max(
        Math.ceil(
          total /
            limit,
        ),
        1,
      );

    const data = nuggets;

    return {
      data,

      access: {
        premium,
        freeLimit: null,
        ...accessSummary,
      },

      pagination: {
        page,
        limit,
        total,
        totalPages,

        hasNextPage:
          page <
          totalPages,

        hasPreviousPage:
          page > 1,
      },
    };
  }

  /* =========================================================
     GET ONE PUBLISHED NUGGET
  ========================================================= */

  async getNuggetBySlug(
    slug: string,
    userId?: number,
  ) {
    const nugget =
      await db.orm.public.Nugget
        .where({
          slug,
          status:
            "published",
        })
        .first();

    if (!nugget) {
      throw new NotFoundException(
        "Nugget not found",
      );
    }

    try {
      return await this.openPublishedNugget(nugget, userId);
    } catch (error: unknown) {
      // A refusal still says which Nugget it is, so the gate can show its
      // title, scripture reference and a short teaser instead of a blank page.
      if (error instanceof ForbiddenException) {
        const body = error.getResponse();
        throw new ForbiddenException({
          ...(typeof body === "object" && body !== null ? body : { message: body }),
          statusCode: 403,
          nugget: gateTeaser(nugget),
        });
      }
      throw error;
    }
  }

  private async openPublishedNugget<
    T extends { id: string; isGold: boolean },
  >(
    nugget: T,
    userId?: number,
  ) {
    const premium =
      await this.hasPremiumAccess(
        userId,
      );

    if (!premium && nugget.isGold) {
      throw new ForbiddenException({
        statusCode: 403,
        code: "PREMIUM_REQUIRED",
        message: "This Business Nugget is available to Premium members.",
      });
    }

    if (!premium) {
      // Public previews are open to everyone and never use a monthly allowance.
      if ((await this.getPublicPreviewIds()).has(nugget.id)) {
        return { ...withoutReaderFields(nugget), publicPreview: true };
      }

      if (!userId) {
        throw new ForbiddenException({
          statusCode: 403,
          code: "ACCOUNT_REQUIRED",
          message: "Create a free account to open more Business Nuggets each month.",
        });
      }
    }

    if (userId) {
      const context = await this.getAccessContext(userId);
      if (!context.isAdmin) {
        const previousGrant = (await this.getUserGrants(userId)).find(grant => grant.nuggetId === nugget.id);
        const graceExpiry = graceGrantExpiry(context.user, previousGrant);
        if (graceExpiry) return { ...nugget, accessExpiresAt: graceExpiry, accessInGrace: true };
        if (hasPaidReadingAccess(context.user) &&
          (await this.topups.getRedeemedIds(userId).catch(() => new Set<string>())).has(nugget.id)) {
          return { ...nugget, accessExpiresAt: paidReadingExpiry(context.user), accessFromTopUp: true };
        }
        const restoredExpiry = keptSelectionExpiry(context.user, previousGrant);
        if (restoredExpiry) {
          return { ...nugget, accessExpiresAt: restoredExpiry, accessRestored: true };
        }

        if (isPaidSubscriptionInGrace(context.user)) throw new ForbiddenException({
          code: "SUBSCRIPTION_GRACE",
          message: "Your paid plan is in its three-day grace period. You can reread Nuggets already opened; renew to open new Nuggets.",
        });
        const access = await this.openNuggetAccess(userId, nugget.id, context);
        // A paid member keeps what they open until their paid access ends, so
        // that is when this opening expires too. The monthly period only
        // counts the allowance; reporting its end here made an open Reader
        // page lock itself at the month's end although a reload reopened it.
        // A free member's opening still ends with the month.
        const keptUntil = hasPaidReadingAccess(context.user) ? paidReadingExpiry(context.user) : null;
        const opened = {
          ...nugget,
          accessExpiresAt: keptUntil ?? this.effectiveAccessExpiry(access.expiresAt, context.user),
          allowancePeriod: "monthly",
        };
        // A free member's monthly selection opens the Nugget page; the Reader stays Premium.
        return premium ? opened : withoutReaderFields(opened);
      }
    }

    return nugget;
  }

  /* =========================================================
     ADMIN - GET ALL NUGGETS
  ========================================================= */

  async getAllNuggetsForAdmin() {
    return db.orm.public.Nugget.all();
  }

  /* =========================================================
     ADMIN - CREATE NUGGET
  ========================================================= */

  async createNugget(
    dto: CreateNuggetDto,
  ) {
    const status =
      dto.status ??
      "draft";

    const isGold =
      dto.isGold ??
      false;

    return db.orm.public.Nugget.create({
      id:
        `nugget-${dto.number}`,

      number:
        dto.number,

      slug:
        dto.slug,

      title:
        dto.title,

      topic:
        dto.topic,

      tag:
        dto.tag,

      scriptureRef:
        dto.scriptureRef,

      scriptureText:
        dto.scriptureText,

      image:
        dto.image,

      keyPrinciple:
        dto.keyPrinciple,

      details: dto.details?.trim() || null,

      marketplaceApplication:
        dto.marketplaceApplication,

      practicalActionPlan:
        dto.practicalActionPlan,

      duration:
        dto.duration,

      isGold,

      book:
        dto.book,

      bibleSection:
        dto.bibleSection,

      challenges:
        dto.challenges,

      status,

      featured:
        dto.featured ??
        false,

      audioUrl: dto.audioUrl?.trim() || null,
      nuggetAudioUrl: dto.nuggetAudioUrl?.trim() || null,

      publishedAt:
        status ===
        "published"
          ? dto.publishedAt ??
            new Date()
              .toISOString()
          : null,
    });
  }

  /* =========================================================
     ADMIN - UPDATE NUGGET
  ========================================================= */

  async updateNugget(
    id: string,
    dto: UpdateNuggetDto,
  ) {
    const existing =
      await db.orm.public.Nugget
        .where({
          id,
        })
        .first();

    if (!existing) {
      throw new NotFoundException(
        "Nugget not found",
      );
    }

    const updates: any = {
      ...dto,
    };
    if (dto.audioUrl !== undefined) updates.audioUrl = dto.audioUrl?.trim() || null;
    if (dto.nuggetAudioUrl !== undefined) updates.nuggetAudioUrl = dto.nuggetAudioUrl?.trim() || null;

    if (
      dto.status ===
        "published" &&
      existing.status !==
        "published"
    ) {
      updates.publishedAt =
        new Date()
          .toISOString();
    }

    if (
      dto.status ===
      "draft"
    ) {
      updates.publishedAt =
        null;
    }

    return db.orm.public.Nugget
      .where({
        id,
      })
      .update(
        updates,
      );
  }

  /* =========================================================
     ADMIN - DELETE NUGGET
  ========================================================= */

  async deleteNugget(
    id: string,
  ) {
    const existing =
      await db.orm.public.Nugget
        .where({
          id,
        })
        .first();

    if (!existing) {
      throw new NotFoundException(
        "Nugget not found",
      );
    }

    // Saved items, playlist entries, history, schedules, comments and
    // access grants that point at this Nugget go first (prisma/cleanup.ts).
    await removeNuggetReferences(id);

    return db.orm.public.Nugget
      .where({
        id,
      })
      .delete();
  }
}
