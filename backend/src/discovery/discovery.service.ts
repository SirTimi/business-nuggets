import { Injectable } from "@nestjs/common";

import { db } from "../prisma/db";

@Injectable()
export class DiscoveryService {
  async getPopularNuggets(requestedLimit = 5, requestedDays = 30) {
    const limit = Math.min(Math.max(requestedLimit || 5, 1), 20);
    const days = Math.min(Math.max(requestedDays || 30, 1), 90);
    const since = new Date();
    since.setDate(since.getDate() - days);

    // Counted, joined, ranked and limited by the database. This used to load
    // the whole events table and every published Nugget on each call.
    const ranked = await db.runtime().query(db.raw.sql`
      SELECT e."nuggetId" AS "nuggetId", n."slug" AS "slug", n."title" AS "title", n."topic" AS "topic", COUNT(*)::int AS "viewCount"
      FROM "AnalyticsEvent" e
      JOIN "Nugget" n ON n."id" = e."nuggetId"
      WHERE e."eventType" = 'view'
        AND n."status" = 'published'
        AND e."createdAt" >= ${since.toISOString()}::timestamptz
      GROUP BY e."nuggetId", n."slug", n."title", n."topic", n."number"
      ORDER BY COUNT(*) DESC, n."number" ASC
      LIMIT ${limit}
    `.returnsRow({
      nuggetId: "pg/text@1",
      slug: "pg/text@1",
      title: "pg/text@1",
      topic: "pg/text@1",
      viewCount: "pg/int4@1",
    }).build());

    return {
      days,
      data: ranked,
    };
  }
}
