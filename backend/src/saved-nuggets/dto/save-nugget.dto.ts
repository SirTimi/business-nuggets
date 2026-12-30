import { IsNotEmpty, IsString, MaxLength } from "class-validator";

export class SaveNuggetDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  nuggetId!: string;
}
