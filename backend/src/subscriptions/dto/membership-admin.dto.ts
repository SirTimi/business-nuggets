import { IsEmail, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";

/* Admin actions on memberships. A reason is always required: it is what the next admin reads. */

export class GrantMembershipDto {
  // The member, by id or by email (one of the two).
  @IsOptional()
  @IsInt()
  @Min(1)
  userId?: number;

  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(80)
  planSlug!: string;

  @IsInt()
  @Min(1)
  @Max(36)
  months!: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  note!: string;
}

export class WithdrawEntryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  note!: string;
}
