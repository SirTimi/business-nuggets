import {
  ArgumentsHost,
  Catch,
  ForbiddenException,
  UnauthorizedException,
} from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";

import { clientIp } from "../auth/client-ip";
import { AuditLogsService } from "./audit-logs.service";
import { AUDIT_RECORDED, deniedAction, shouldRecordDenied } from "./denied-attempts";

/*
  Writes an audit row for admin requests that a guard refused, then hands the
  error to Nest's own handler, so the response is exactly what it was before.
  See denied-attempts.ts for which refusals are recorded.
*/
@Catch(ForbiddenException, UnauthorizedException)
export class AdminDeniedFilter extends BaseExceptionFilter {
  constructor(private readonly auditLogsService: AuditLogsService) {
    super();
  }

  catch(exception: ForbiddenException | UnauthorizedException, host: ArgumentsHost) {
    if (host.getType() === "http") {
      try {
        const request = host.switchToHttp().getRequest();
        const method = String(request.method ?? "").toUpperCase();
        const path = String(request.originalUrl ?? request.url ?? "");
        const status = exception.getStatus();
        const tokenSent = /^Bearer \S+/.test(String(request.headers?.authorization ?? ""));

        // Already written by the audit interceptor (a refusal raised after the guards).
        const recorded = request[AUDIT_RECORDED] === true;

        if (!recorded && shouldRecordDenied({ method, path, status, tokenSent })) {
          void this.auditLogsService.createLog({
            adminId: Number.isInteger(Number(request.user?.sub)) ? Number(request.user.sub) : null,
            adminEmail: typeof request.user?.email === "string" ? request.user.email : null,
            action: deniedAction(status),
            target: null,
            method,
            path: path.split("?")[0].slice(0, 300),
            result: "denied",
            ipAddress: clientIp(request),
          });
        }
      } catch {
        /* Recording a refusal must never change the refusal itself. */
      }
    }

    super.catch(exception, host);
  }
}
