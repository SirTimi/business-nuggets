import {
  Controller,
  Get,
  Logger,
  NotFoundException,
  Param,
  Query,
  Request,
  UseGuards,
} from "@nestjs/common";
import { R2AudioService } from '../r2-audio/r2-audio.service';
import {
  OptionalJwtAuthGuard,
} from "../auth/optional-jwt-auth.guard";

import {
  NuggetsService,
} from "./nuggets.service";
import { challengeBySlug, challengePage, publishedSummary } from "./nugget-summary.query";

/** A query value given once. A repeated one keeps its first value. */
function one(value: unknown): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" ? first : undefined;
}

/** A query value that may be repeated, as a list of strings. */
function many(value: unknown): string[] {
  const list = Array.isArray(value) ? value : value === undefined ? [] : [value];
  return list.filter((item): item is string => typeof item === "string").slice(0, 200);
}

@Controller("nuggets")
@UseGuards(
  OptionalJwtAuthGuard,
)
export class NuggetsController {
  private readonly logger =
    new Logger(
      NuggetsController.name,
    );

  constructor(
    private readonly nuggetsService:
      NuggetsService,
    private readonly r2Audio: R2AudioService,
  ) {}

  @Get()
  async getPublishedNuggets(
    @Request()
    req: any,

    @Query("search")
    search?: string,

    // "topic" and "book" may be repeated to ask for any of several.
    @Query("topic")
    topic?: string | string[],

    @Query("book")
    book?: string | string[],

    @Query("challenge")
    challenge?: string,

    // Comma-separated lists of specific Nuggets.
    @Query("slugs")
    slugs?: string,

    @Query("ids")
    ids?: string,

    @Query("audio")
    audio?: string,

    @Query("music")
    music?: string,

    @Query("bibleSection")
    bibleSection?: string,

    @Query("gold")
    gold?: string,

    @Query("featured")
    featured?: string,

    @Query("sort")
    sort?: string,

    @Query("page")
    page?: string,

    @Query("limit")
    limit?: string,

    @Query("previewFirst")
    previewFirst?: string,
  ) {
    const result = await this.nuggetsService.getPublishedNuggets(
      {
        search: one(search),
        topics: many(topic),
        books: many(book),
        challenge: one(challenge),
        slugs: slugs === undefined ? undefined : many(one(slugs)?.split(",")),
        ids: ids === undefined ? undefined : many(one(ids)?.split(",")),
        hasAudio: audio === "true" ? true : undefined,
        hasMusic: music === "true" ? true : undefined,
        bibleSection: one(bibleSection),
        gold,
        featured,
        sort,
        page,
        limit,
        previewFirst,
      },
      req.user?.sub ? Number(req.user.sub) : undefined,
    );

    return {
      ...result,
      data: await Promise.all(
        result.data.map(async (nugget) => ({
          ...nugget,
          audioUrl: await this.playbackUrl(
            nugget.audioUrl,
          ),
          nuggetAudioUrl: await this.playbackUrl(
            nugget.nuggetAudioUrl,
          ),
        })),
      ),
    };

  }

  /** The Nuggets recommended to the signed-in member; the newest for a visitor. */
  @Get("recommended")
  async getRecommended(
    @Request() req: any,
    @Query("limit") limit?: string,
  ) {
    const result = await this.nuggetsService.getRecommendedNuggets(
      Number.parseInt(one(limit) ?? "4", 10) || 4,
      req.user?.sub ? Number(req.user.sub) : undefined,
    );

    return {
      ...result,
      data: await Promise.all(
        result.data.map(async (nugget) => ({
          ...nugget,
          audioUrl: await this.playbackUrl(nugget.audioUrl),
          nuggetAudioUrl: await this.playbackUrl(nugget.nuggetAudioUrl),
        })),
      ),
    };
  }

  /** Published total and how many Nuggets each book has (the Library's Scripture tab). */
  @Get("summary")
  getSummary() {
    return publishedSummary();
  }

  /** One page of challenges with their Nugget counts (the Library's Challenges tab). */
  @Get("challenges")
  getChallenges(
    @Query("search") search?: string,
    @Query("offset") offset?: string,
    @Query("limit") limit?: string,
    // May be repeated: any of several stored topic names.
    @Query("topic") topic?: string | string[],
  ) {
    return challengePage({
      search: one(search),
      topics: many(topic),
      offset: Number.parseInt(one(offset) ?? "0", 10) || 0,
      limit: Number.parseInt(one(limit) ?? "24", 10) || 24,
    });
  }

  /** The challenge a page address stands for. */
  @Get("challenges/:slug")
  async getChallenge(@Param("slug") slug: string) {
    const challenge = await challengeBySlug(slug);
    if (!challenge) throw new NotFoundException("Challenge not found");
    return challenge;
  }

  @Get(":slug")
  async getNuggetBySlug(
    @Request()
    req: any,

    @Param("slug")
    slug: string,
  ) {
    const nugget = await this.nuggetsService.getNuggetBySlug(
      slug,
      req.user?.sub ? Number(req.user.sub) : undefined
    );
    return {
      ...nugget,
      audioUrl: await this.playbackUrl(
        nugget.audioUrl,
      ),
      nuggetAudioUrl: await this.playbackUrl(
        nugget.nuggetAudioUrl,
      ),
    };
  }

  /*
    One Nugget with a malformed or unreachable audio reference must not
    fail the whole Library response. That Nugget is returned without audio
    and the problem is logged for the admin to fix.
  */
  private async playbackUrl(
    reference?: string | null,
  ) {
    try {
      return await this.r2Audio.resolvePlaybackUrl(
        reference,
      );
    } catch (error) {
      this.logger.warn(
        `Audio reference could not be resolved: ${error instanceof Error ? error.message : "unknown error"}`,
      );

      return null;
    }
  }
}