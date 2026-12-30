import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { db } from "../prisma/db";

export const MAX_FOLLOWED_CHALLENGES = 100;

@Injectable()
export class FollowingService {
  async followTopic(userId: number, topic: string) {
    const existing = await db.orm.public.FollowedTopic
      .where({
        userId,
        topic,
      })
      .first();

    if (existing) {
      return {
        message: "Topic already followed",
        followedTopic: existing,
      };
    }

    const followedTopic =
      await db.orm.public.FollowedTopic.create({
        userId,
        topic,
      });

    return {
      message: "Topic followed",
      followedTopic,
    };
  }

  async getFollowedTopics(userId: number) {
    return db.orm.public.FollowedTopic
      .where({ userId })
      .all();
  }

  async unfollowTopic(
    userId: number,
    topic: string
  ) {
    const existing = await db.orm.public.FollowedTopic
      .where({
        userId,
        topic,
      })
      .first();

    if (!existing) {
      throw new NotFoundException(
        "Followed topic not found"
      );
    }

    await db.orm.public.FollowedTopic
      .where({
        userId,
        topic,
      })
      .delete();

    return {
      message: "Topic unfollowed",
    };
  }

  /* =========================================================
     CHALLENGES

     Kept on the member's own row (User.followedChallenges), like their
     interests. The exact challenge name is stored, as tagged on Nuggets.
  ========================================================= */

  async getFollowedChallenges(userId: number) {
    const user = await db.orm.public.User
      .where({ id: userId })
      .select("id", "followedChallenges")
      .first();

    if (!user) {
      throw new NotFoundException("User not found");
    }

    return { challenges: user.followedChallenges ?? [] };
  }

  async followChallenge(userId: number, challenge: string) {
    const name = challenge.trim();

    // Only a challenge that a published Nugget carries can be followed, so
    // the list cannot be filled with arbitrary text.
    const known = await db.runtime().query(
      db.raw.sql`
        SELECT EXISTS (
          SELECT 1 FROM "Nugget"
          WHERE "status" = 'published' AND ${name} = ANY("challenges")
        ) AS "found"
      `
        .returnsRow({ found: "pg/bool@1" })
        .build(),
    );

    if (!known[0]?.found) {
      throw new NotFoundException("Challenge not found");
    }

    // One statement, so two requests at once cannot add it twice or pass the cap.
    await db.runtime().execute(
      db.raw.sql`
        UPDATE "User"
        SET "followedChallenges" = array_append("followedChallenges", ${name})
        WHERE "id" = ${userId}
          AND NOT (${name} = ANY("followedChallenges"))
          AND cardinality("followedChallenges") < ${MAX_FOLLOWED_CHALLENGES}::int
      `
        .affectedCount()
        .build(),
    );

    const { challenges } = await this.getFollowedChallenges(userId);

    if (!challenges.includes(name)) {
      throw new BadRequestException(
        `You can follow up to ${MAX_FOLLOWED_CHALLENGES} challenges. Unfollow one to add another.`,
      );
    }

    return { message: "Challenge followed", challenges };
  }

  /** Unfollowing something that is not followed is not an error: the result is the same. */
  async unfollowChallenge(userId: number, challenge: string) {
    await db.runtime().execute(
      db.raw.sql`
        UPDATE "User"
        SET "followedChallenges" = array_remove("followedChallenges", ${challenge.trim()})
        WHERE "id" = ${userId}
      `
        .affectedCount()
        .build(),
    );

    const { challenges } = await this.getFollowedChallenges(userId);

    return { message: "Challenge unfollowed", challenges };
  }
}
