import { IsNotEmpty, IsString, MaxLength } from "class-validator";

export class InitializePaymentDto {
  /** A plan's slug, or "topup:<bundle slug>" for a top-up bundle. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  planSlug!: string;
}
