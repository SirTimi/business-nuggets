import { Type } from "class-transformer";
import { IsBoolean, IsIn, IsOptional, ValidateNested } from "class-validator";

import { AUDIO_SPEEDS, type AudioSpeed } from "../account-settings";

/* PATCH /users/me/settings. Every group and field is optional; whatever is sent must be valid. */

class PlaybackSettingsDto {
  @IsOptional()
  @IsIn(AUDIO_SPEEDS)
  audioSpeed?: AudioSpeed;

  @IsOptional()
  @IsBoolean()
  autoplay?: boolean;
}

class DownloadSettingsDto {
  @IsOptional()
  @IsBoolean()
  downloadAudio?: boolean;

  @IsOptional()
  @IsBoolean()
  wifiOnly?: boolean;
}

class NotificationChoiceDto {
  @IsOptional()
  @IsBoolean()
  email?: boolean;

  @IsOptional()
  @IsBoolean()
  inApp?: boolean;
}

class NotificationSettingsDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => NotificationChoiceDto)
  dailyNugget?: NotificationChoiceDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => NotificationChoiceDto)
  followedTopics?: NotificationChoiceDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => NotificationChoiceDto)
  wisdomMusicals?: NotificationChoiceDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => NotificationChoiceDto)
  accountAlerts?: NotificationChoiceDto;
}

export class UpdateAccountSettingsDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => PlaybackSettingsDto)
  playback?: PlaybackSettingsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => DownloadSettingsDto)
  downloads?: DownloadSettingsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => NotificationSettingsDto)
  notifications?: NotificationSettingsDto;
}
