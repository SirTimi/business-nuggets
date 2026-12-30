import {
  Module,
} from "@nestjs/common";

import {
  APP_GUARD,
  APP_INTERCEPTOR,
} from "@nestjs/core";

import {
  ThrottlerGuard,
  ThrottlerModule,
} from "@nestjs/throttler";

import {
  ScheduleModule,
} from "@nestjs/schedule";

import {
  AppController,
} from "./app.controller";

import {
  AppService,
} from "./app.service";

import {
  UsersModule,
} from "./users/users.module";

import {
  AuthModule,
} from "./auth/auth.module";

import {
  SavedNuggetsModule,
} from "./saved-nuggets/saved-nuggets.module";

import {
  SavedFoldersModule,
} from "./saved-folders/saved-folders.module";

import {
  PlaylistsModule,
} from "./playlists/playlists.module";

import {
  NotesModule,
} from "./notes/notes.module";

import {
  HistoryModule,
} from "./history/history.module";

import {
  FollowingModule,
} from "./following/following.module";

import {
  NuggetsModule,
} from "./nuggets/nuggets.module";

import {
  MediaModule,
} from "./media/media.module";

import {
  ModerationModule,
} from "./moderation/moderation.module";

import {
  AnalyticsModule,
} from "./analytics/analytics.module";

import {
  DiscoveryModule,
} from "./discovery/discovery.module";

import {
  MobileAppModule,
} from "./mobile-app/mobile-app.module";

import {
  AppSettingsModule,
} from "./app-settings/app-settings.module";

import {
  UserNotificationsModule,
} from "./user-notifications/user-notifications.module";

import {
  AdminModule,
} from "./admin/admin.module";

import {
  PushNotificationsModule,
} from "./push-notifications/push-notifications.module";

import {
  PaymentsModule,
} from "./payments/payments.module";

import {
  AdminRequestValidationInterceptor,
} from "./admin/admin-request-validation.interceptor";

import { R2AudioModule } from './r2-audio/r2-audio.module';
import { MaintenanceGuard } from "./app-settings/maintenance.guard";

import {
  throttlerOptions,
} from "./auth/throttling";

@Module({
  imports: [
    ScheduleModule.forRoot(),

    // Counts requests per visitor and per login account (see auth/throttling.ts).
    ThrottlerModule.forRoot(
      throttlerOptions,
    ),

    UsersModule,
    AuthModule,

    NuggetsModule,

    SavedNuggetsModule,
    SavedFoldersModule,
    PlaylistsModule,
    NotesModule,
    HistoryModule,
    FollowingModule,
    UserNotificationsModule,
    PushNotificationsModule,
    MediaModule,
    ModerationModule,
    AnalyticsModule,
    DiscoveryModule,
    MobileAppModule,
    AppSettingsModule,
    PaymentsModule,
    R2AudioModule,

    AdminModule,
  ],

  controllers: [
    AppController,
  ],

  providers: [
    AppService,

    {
      provide:
        APP_GUARD,

      useClass:
        ThrottlerGuard,
    },

    // Runs after the rate limiter: 503 for visitors and members while
    // maintenance mode is on. Admins and a short list of routes pass.
    {
      provide:
        APP_GUARD,

      useClass:
        MaintenanceGuard,
    },

    {
      provide:
        APP_INTERCEPTOR,

      useClass:
        AdminRequestValidationInterceptor,
    },
  ],
})
export class AppModule {}
