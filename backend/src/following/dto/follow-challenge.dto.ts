import { IsNotEmpty, IsString, MaxLength } from "class-validator";

export class FollowChallengeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  challenge!: string;
}
