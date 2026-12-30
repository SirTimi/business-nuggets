import { IsNotEmpty, IsString, MaxLength } from "class-validator";

export class FollowTopicDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  topic!: string;
}
