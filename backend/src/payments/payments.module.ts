import {
  Module,
} from "@nestjs/common";

import { TopUpsModule } from "../topups/topups.module";
import { AuthModule } from "../auth/auth.module";
import { EmailModule } from "../email/email.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { UserNotificationsModule } from "../user-notifications/user-notifications.module";
import { PaymentNoticesService } from "./payment-notices.service";
import { PaymentsController } from "./payments.controller";
import { PaystackCallbackController } from "./paystack-callback.controller";
import { PaymentsService } from "./payments.service";
import { RenewalsService } from "./renewals.service";

@Module({
  imports: [
    AuthModule,
    EmailModule,
    SubscriptionsModule,
    TopUpsModule,
    UserNotificationsModule,
  ],
  controllers: [
    PaymentsController,
    PaystackCallbackController,
  ],
  providers: [
    PaymentsService,
    PaymentNoticesService,
    RenewalsService,
  ],
  exports: [
    RenewalsService,
  ],
})
export class PaymentsModule {}
