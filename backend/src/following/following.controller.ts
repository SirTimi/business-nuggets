import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Request,
  UseGuards,
} from "@nestjs/common";

import { FollowingService } from "./following.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { FollowTopicDto } from "./dto/follow-topic.dto";
import { FollowChallengeDto } from "./dto/follow-challenge.dto";

@Controller("following")
@UseGuards(JwtAuthGuard)
export class FollowingController {
  constructor(
    private readonly followingService: FollowingService
  ) {}

  @Post("topics")
  followTopic(
    @Request() req: any,
    @Body() body: FollowTopicDto
  ) {
    return this.followingService.followTopic(
      req.user.sub,
      body.topic
    );
  }

  @Get("topics")
  getFollowedTopics(@Request() req: any) {
    return this.followingService.getFollowedTopics(
      req.user.sub
    );
  }

  @Delete("topics/:topic")
  unfollowTopic(
    @Request() req: any,
    @Param("topic") topic: string
  ) {
    return this.followingService.unfollowTopic(
      req.user.sub,
      topic
    );
  }

  @Get("challenges")
  getFollowedChallenges(@Request() req: any) {
    return this.followingService.getFollowedChallenges(
      req.user.sub
    );
  }

  @Post("challenges")
  followChallenge(
    @Request() req: any,
    @Body() body: FollowChallengeDto
  ) {
    return this.followingService.followChallenge(
      req.user.sub,
      body.challenge
    );
  }

  // The name travels in the body: challenge names contain "/" and "&",
  // which do not survive every proxy when put in the address.
  @Post("challenges/unfollow")
  unfollowChallenge(
    @Request() req: any,
    @Body() body: FollowChallengeDto
  ) {
    return this.followingService.unfollowChallenge(
      req.user.sub,
      body.challenge
    );
  }
}
