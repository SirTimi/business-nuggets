import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

import { ADMIN_PERMISSION_KEYS, type AdminPermission, type AdminRole } from "../../auth/admin-permissions";

/*
 * Request bodies for Roles & Access. These endpoints decide who is an admin
 * and what each role may do, so nothing reaches the service unless it has
 * exactly the expected fields with expected values.
 */

export const ADMIN_ROLES: readonly AdminRole[] = ["super-admin", "editor", "moderator", "support"];

export class UpdateRolePermissionDto {
  @IsIn(ADMIN_ROLES)
  role!: AdminRole;

  @IsIn(ADMIN_PERMISSION_KEYS)
  permission!: AdminPermission;

  // A real true or false: the text "false" must not switch a permission on.
  @IsBoolean()
  enabled!: boolean;
}

export class PromoteUserDto {
  @IsIn(ADMIN_ROLES)
  adminRole!: AdminRole;
}

export class UpdateAdminDto {
  @IsOptional()
  @IsIn(ADMIN_ROLES)
  adminRole?: AdminRole;

  @IsOptional()
  @IsIn(["active", "suspended"])
  accountStatus?: "active" | "suspended";
}

export class CreateAdminDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  // The same length rule as member registration.
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @IsIn(ADMIN_ROLES)
  adminRole!: AdminRole;
}
