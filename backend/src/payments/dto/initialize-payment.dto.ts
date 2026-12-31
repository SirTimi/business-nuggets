import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";

export class InitializePaymentDto {
  /** A plan's slug, or "topup:<bundle slug>" for a top-up bundle. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  planSlug!: string;

  /** "Renew automatically": keep the card and charge it the day before the plan ends. Plans only. */
  @IsOptional()
  @IsBoolean()
  autoRenew?: boolean;
}
