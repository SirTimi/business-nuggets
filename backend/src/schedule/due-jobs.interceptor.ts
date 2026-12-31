import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from "@nestjs/common";

import { NotificationsService } from "../notifications/notifications.service";
import { MembershipService } from "../subscriptions/membership.service";
import { RenewalsService } from "../payments/renewals.service";
import { ScheduleService } from "./schedule.service";

/*
  Scheduled publishing and scheduled campaigns are checked by a timer every
  minute. On Cloud Run that timer only ticks while the server is handling a
  request: with no traffic the server is paused, or stopped altogether, and a
  06:00 publish waits for the timer to tick again.

  So the same check is also started by the first request of each minute. A
  Nugget that came due while nobody was on the site is published as the first
  visitor arrives, not at some later tick. The request does not wait for it.
*/
@Injectable()
export class DueJobsInterceptor implements NestInterceptor {
  private readonly logger = new Logger(DueJobsInterceptor.name);

  private lastStarted = 0;

  constructor(
    private readonly scheduleService: ScheduleService,
    private readonly notificationsService: NotificationsService,
    private readonly membershipService: MembershipService,
    private readonly renewalsService: RenewalsService,
  ) {}

  intercept(_context: ExecutionContext, next: CallHandler) {
    this.startIfDue();
    return next.handle();
  }

  /** Starts the checks, at most once a minute. Returns whether it did. */
  startIfDue(now = Date.now()): boolean {
    if (now - this.lastStarted < 60_000) return false;
    this.lastStarted = now;

    for (const [name, run] of [
      ["scheduled Nuggets", () => this.scheduleService.processDueSchedules()],
      ["scheduled campaigns", () => this.notificationsService.processDueCampaigns()],
      // Memberships that ended, or moved to a queued plan, while nobody was on the site.
      ["memberships due a refresh", async () => { await this.membershipService.refreshDueMembers(); }],
      // Renewal reminders and automatic renewals whose day has come.
      ["renewals", async () => { await this.renewalsService.processDueRenewals(); }],
    ] as const) {
      void Promise.resolve()
        .then(run)
        .catch((error) =>
          this.logger.error(
            `Could not check ${name}`,
            error instanceof Error ? error.stack : undefined,
          ),
        );
    }

    return true;
  }
}
