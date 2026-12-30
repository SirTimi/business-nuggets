import { IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";

export class UpdateHistoryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  nuggetId!: string;

  /** How far through the Nugget the reader is, as a whole percentage. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  progress?: number;
}
