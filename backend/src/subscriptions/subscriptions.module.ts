import {
  Module,
} from "@nestjs/common";

import { TopUpsModule } from "../topups/topups.module";
import { MembershipService } from "./membership.service";
import {
  SubscriptionsService,
} from "./subscriptions.service";

@Module({
  imports: [
    TopUpsModule,
  ],
  providers: [
    SubscriptionsService,
    MembershipService,
  ],
  exports: [
    SubscriptionsService,
    MembershipService,
  ],
})
export class SubscriptionsModule {}
