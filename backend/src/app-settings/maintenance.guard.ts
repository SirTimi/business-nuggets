import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";

import { db } from "../prisma/db";
import { AppSettingsService } from "./app-settings.service";
import {
  MAINTENANCE_MESSAGE,
  MAINTENANCE_RETRY_AFTER_SECONDS,
  openDuringMaintenance,
} from "./maintenance";

/*
  Applied to every route (see app.module.ts). When maintenance mode is off
  this costs one cached true/false check per request.
*/
@Injectable()
export class MaintenanceGuard implements CanActivate {
  constructor(
    private readonly appSettingsService: AppSettingsService,
    private readonly jwtService: JwtService,
  ) {}

  async canActivate(context: ExecutionContext) {
    if (context.getType() !== "http") return true;
    if (!(await this.appSettingsService.isMaintenanceMode())) return true;

    const request = context.switchToHttp().getRequest();

    if (openDuringMaintenance(request.method ?? "GET", request.path ?? request.url ?? "/")) {
      return true;
    }

    if (await this.isAdmin(request)) return true;

    context
      .switchToHttp()
      .getResponse()
      ?.setHeader?.("Retry-After", String(MAINTENANCE_RETRY_AFTER_SECONDS));

    throw new ServiceUnavailableException({
      statusCode: 503,
      error: "Service Unavailable",
      message: MAINTENANCE_MESSAGE,
      maintenance: true,
    });
  }

  /*
    Whether the request carries a token for an account that is an admin or
    owner right now. This only decides who may pass during maintenance: the
    route's own guards still check the session and permissions as usual.
  */
  private async isAdmin(request: any): Promise<boolean> {
    const [type, token] = String(request.headers?.authorization ?? "").split(" ");
    if (type !== "Bearer" || !token) return false;

    try {
      const payload = await this.jwtService.verifyAsync(token, {
        secret: process.env.JWT_SECRET,
      });
      const userId = Number(payload?.sub);
      if (!Number.isInteger(userId)) return false;

      const user = await db.orm.public.User.where({ id: userId }).first();
      return user?.role === "admin" || user?.role === "owner";
    } catch {
      return false;
    }
  }
}
