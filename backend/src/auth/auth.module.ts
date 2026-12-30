import {
  Module,
  forwardRef,
} from "@nestjs/common";

import {
  JwtModule,
} from "@nestjs/jwt";

import {
  AuthController,
} from "./auth.controller";

import {
  AuthService,
} from "./auth.service";

import {
  UsersModule,
} from "../users/users.module";

import {
  JwtAuthGuard,
} from "./jwt-auth.guard";

import {
  OptionalJwtAuthGuard,
} from "./optional-jwt-auth.guard";

import {
  AdminGuard,
} from "./admin.guard";

import {
  AdminPermissionGuard,
} from "./admin-permission.guard";

import {
  SessionsService,
} from "./sessions.service";

import {
  TwoFactorService,
} from "./two-factor.service";

import { EmailModule } from "../email/email.module";
import { AuditLogsModule } from "../audit-logs/audit-logs.module";

@Module({
  imports: [
    EmailModule,
    AuditLogsModule,
    forwardRef(
      () =>
        UsersModule,
    ),

    JwtModule.register({
      secret:
        process.env
          .JWT_SECRET,

      /*
        The longest a single login can last. What actually ends a login is
        its session row (sessions.service.ts): 30 days without a visit for
        members, seven days flat for admins.
      */
      signOptions: {
        expiresIn:
          "365d",
      },
    }),
  ],

  controllers: [
    AuthController,
  ],

  providers: [
    AuthService,
    JwtAuthGuard,
    OptionalJwtAuthGuard,
    AdminGuard,
    AdminPermissionGuard,
    SessionsService,
    TwoFactorService,
  ],

  exports: [
    JwtModule,
    JwtAuthGuard,
    OptionalJwtAuthGuard,
    AdminGuard,
    AdminPermissionGuard,
    SessionsService,
    TwoFactorService,
  ],
})
export class AuthModule {}