import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Request,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";

import {
  JwtAuthGuard,
} from "../auth/jwt-auth.guard";

import {
  AdminGuard,
} from "../auth/admin.guard";

import {
  AdminPermissionGuard,
  RequireAdminPermission,
} from "../auth/admin-permission.guard";

import {
  AdminIpAllowListGuard,
} from "../admin/admin-ip-allow-list.guard";

import {
  AdminAuditInterceptor,
} from "../audit-logs/admin-audit.interceptor";

import {
  RolesAccessService,
} from "./roles-access.service";

import {
  CreateAdminDto,
  PromoteUserDto,
  UpdateAdminDto,
  UpdateRolePermissionDto,
} from "./dto/roles-access.dto";

@Controller("admin/roles")
@UseGuards(
  JwtAuthGuard,
  AdminGuard,
  AdminPermissionGuard,
  AdminIpAllowListGuard,
)
@UseInterceptors(
  AdminAuditInterceptor,
)
export class RolesAccessController {
  constructor(
    private readonly rolesAccessService:
      RolesAccessService,
  ) {}

  private isSuperAdmin(
    user: any,
  ) {
    return (
      user?.role === "owner" ||
      user?.adminRole ===
        "super-admin"
    );
  }

  @Get()
  @RequireAdminPermission(
    "manageAdmins",
  )
  getAdminRoles() {
    return this.rolesAccessService.getAdminTeam();
  }

  @Get("promotable-users")
  @RequireAdminPermission(
    "manageAdmins",
  )
  getPromotableUsers() {
    return this.rolesAccessService.getPromotableUsers();
  }

  @Patch("permissions")
  @RequireAdminPermission(
    "manageAdmins",
  )
  updateRolePermission(
    @Request()
    req: any,

    @Body()
    body: UpdateRolePermissionDto,
  ) {
    if (
      !this.isSuperAdmin(
        req.user,
      )
    ) {
      throw new ForbiddenException(
        "Only a Super Admin can change role permissions",
      );
    }

    return this.rolesAccessService.updateRolePermission(
      body,
    );
  }

  /*
    Add New Admin on the Roles & Access page. The service method has always
    existed; the route was never connected, so the form answered "not found".
    The service refuses the Super Admin role here (create, then promote).
  */
  @Post("admins")
  @RequireAdminPermission(
    "manageAdmins",
  )
  createAdmin(
    @Body()
    body: CreateAdminDto,
  ) {
    return this.rolesAccessService.createAdmin(
      body,
    );
  }

  @Patch("users/:id/promote")
  @RequireAdminPermission(
    "manageAdmins",
  )
  promoteUser(
    @Request()
    req: any,

    @Param("id", ParseIntPipe)
    id: number,

    @Body()
    body: PromoteUserDto,
  ) {
    return this.rolesAccessService.promoteUser(
      id,
      body.adminRole,
      this.isSuperAdmin(
        req.user,
      ),
    );
  }

  @Patch("admins/:id")
  @RequireAdminPermission(
    "manageAdmins",
  )
  updateAdmin(
    @Request()
    req: any,

    @Param("id", ParseIntPipe)
    adminId: number,

    @Body()
    body: UpdateAdminDto,
  ) {

    if (
      Number(
        req.user?.sub,
      ) === adminId
    ) {
      throw new ForbiddenException(
        "You cannot modify your own admin access",
      );
    }

    return this.rolesAccessService.updateAdmin(
      adminId,
      body,
      this.isSuperAdmin(
        req.user,
      ),
    );
  }

  @Patch("admins/:id/demote")
  @RequireAdminPermission(
    "manageAdmins",
  )
  demoteAdmin(
    @Request()
    req: any,

    @Param("id", ParseIntPipe)
    adminId: number,
  ) {

    if (
      Number(
        req.user?.sub,
      ) === adminId
    ) {
      throw new ForbiddenException(
        "You cannot remove your own admin access",
      );
    }

    return this.rolesAccessService.demoteAdmin(
      adminId,
      this.isSuperAdmin(
        req.user,
      ),
    );
  }
}
