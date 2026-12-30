import {
  Module,
} from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";

import { AdminDeniedFilter } from "./admin-denied.filter";

import {
  AdminAuditInterceptor,
} from "./admin-audit.interceptor";

import {
  AuditLogsService,
} from "./audit-logs.service";

@Module({
  providers: [
    AuditLogsService,
    AdminAuditInterceptor,
    // Applies to every route; it only acts on refused admin requests.
    {
      provide: APP_FILTER,
      useClass: AdminDeniedFilter,
    },
  ],

  exports: [
    AuditLogsService,
    AdminAuditInterceptor,
  ],
})
export class AuditLogsModule {}