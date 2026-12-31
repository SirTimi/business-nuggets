import { ScriptureVersesService } from "../scripture/scripture-verses.service";
import { CollectionsService } from "../collections/collections.service";
import { SaveCollectionDto } from "../collections/collections.dto";
import { readImportFile } from "../imports/import-file";
import { importHierarchy } from "../imports/hierarchy-import";
import { IMPORT_LIMIT } from "../imports/import-limits";
import { ImportTicketDto, issueImportTicket } from "../imports/import-ticket";
import { BulkContentDto } from "./dto/bulk-content.dto";
import { MembershipService } from "../subscriptions/membership.service";
import { GrantMembershipDto, WithdrawEntryDto } from "../subscriptions/dto/membership-admin.dto";
import { bulkContent } from "./bulk-content";
import { BadRequestException, ParseIntPipe, UploadedFile } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { CreateTopicDto, UpdateTopicDto, CreateCategoryDto, UpdateCategoryDto } from "../topics/topics.dto";
import { ReorderTopicsDto } from "./dto/admin-write.dto";
import { UpdateBrandingDto } from "../app-settings/branding.dto";
import { UpdateGeneralSettingsDto, UpdateSecuritySettingsDto, UpdateMaintenanceModeDto } from "./dto/admin-write.dto";
import { LegalPagesService } from "../app-settings/legal-pages.service";
import { CreateSitePageDto, UpdateLegalPageDto } from "../app-settings/legal-pages.dto";
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";

import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { AdminGuard } from "../auth/admin.guard";

import {
  AdminPermissionGuard,
  RequireAdminPermission,
} from "../auth/admin-permission.guard";

import { NuggetsService } from "../nuggets/nuggets.service";
import { CreateNuggetDto } from "../nuggets/dto/create-nugget.dto";
import { UpdateNuggetDto } from "../nuggets/dto/update-nugget.dto";

import { ScriptureService } from "../scripture/scripture.service";
import { ScheduleService } from "../schedule/schedule.service";
import { UsersService } from "../users/users.service";
import { SubscriptionsService } from "../subscriptions/subscriptions.service";
import { TopUpsService } from "../topups/topups.service";
import { CreateTopUpBundleDto, UpdateTopUpBundleDto } from "../topups/topups.dto";
import { ModerationService } from "../moderation/moderation.service";
import { AnalyticsService } from "../analytics/analytics.service";
import { MobileAppService } from "../mobile-app/mobile-app.service";
import { NotificationsService } from "../notifications/notifications.service";
import { RolesAccessService } from "../roles-access/roles-access.service";
import { AuditLogsService } from "../audit-logs/audit-logs.service";
import { AppSettingsService } from "../app-settings/app-settings.service";
import { TopicsService } from "../topics/topics.service";
import { EmailService } from "../email/email.service";
import { AdminAuditInterceptor } from "../audit-logs/admin-audit.interceptor";
import {AdminIpAllowListGuard,} from "./admin-ip-allow-list.guard";

@Controller("admin")
@UseGuards(
  JwtAuthGuard,
  AdminGuard,
  AdminPermissionGuard,
  AdminIpAllowListGuard,
)
@UseInterceptors(
  AdminAuditInterceptor,
)
export class AdminController {
  constructor(
    private readonly collectionsService: CollectionsService,
    private readonly nuggetsService: NuggetsService,
    private readonly topicsService: TopicsService,
    private readonly scriptureService: ScriptureService,
    private readonly scriptureVerses: ScriptureVersesService,
    private readonly scheduleService: ScheduleService,
    private readonly usersService: UsersService,
    private readonly subscriptionsService: SubscriptionsService,
    private readonly membershipService: MembershipService,
    private readonly topupsService: TopUpsService,
    private readonly moderationService: ModerationService,
    private readonly analyticsService: AnalyticsService,
    private readonly mobileAppService: MobileAppService,
    private readonly notificationsService: NotificationsService,
    private readonly rolesAccessService: RolesAccessService,
    private readonly auditLogsService: AuditLogsService,
    private readonly appSettingsService: AppSettingsService,
    private readonly legalPagesService: LegalPagesService,
    private readonly emailService: EmailService,
  ) {}

  @Get("collections")
  @RequireAdminPermission("manageNuggets")
  listCollections() { return this.collectionsService.list(); }
  @Post("collections")
  @RequireAdminPermission("manageNuggets")
  createCollection(@Body() body: SaveCollectionDto) { return this.collectionsService.save(body); }
  @Patch("collections/:id")
  @RequireAdminPermission("manageNuggets")
  updateCollection(@Param("id") id: string, @Body() body: SaveCollectionDto) { return this.collectionsService.save(body, id); }
  @Delete("collections/:id")
  @RequireAdminPermission("manageNuggets")
  deleteCollection(@Param("id") id: string) { return this.collectionsService.remove(id); }

  /* =========================================
     ADMIN TEST
  ========================================= */

  @Get("test")
  testAdminAccess(
    @Request() req: any,
  ) {
    return {
      message:
        "Admin access granted",

      user: {
        id:
          req.user.sub,

        email:
          req.user.email,

        role:
          req.user.role,

        adminRole:
          req.user.adminRole,
      },
    };
  }

  /* =========================================
     NUGGETS
  ========================================= */

  @Post("nuggets")
  @RequireAdminPermission(
    "manageNuggets",
  )
  createNugget(
    @Body()
    dto: CreateNuggetDto,
  ) {
    return this.nuggetsService.createNugget(
      dto,
    );
  }

  @Get("nuggets")
  @RequireAdminPermission(
    "manageNuggets",
  )
  getAllNuggets() {
    return this.nuggetsService.getAllNuggetsForAdmin();
  }

  @Patch("nuggets/:id")
  @RequireAdminPermission(
    "manageNuggets",
  )
  updateNugget(
    @Param("id")
    id: string,

    @Body()
    dto: UpdateNuggetDto,
  ) {
    return this.nuggetsService.updateNugget(
      id,
      dto,
    );
  }

  @Delete("nuggets/:id")
  @RequireAdminPermission(
    "manageNuggets",
  )
  deleteNugget(
    @Param("id")
    id: string,
  ) {
    return this.nuggetsService.deleteNugget(
      id,
    );
  }

  /* =========================================
     TOPICS
  ========================================= */

  @Post("imports/ticket")
  @RequireAdminPermission("manageNuggets")
  createImportTicket(@Body() input:ImportTicketDto,@Request() request:any) {return issueImportTicket(input,request.user);}

  @Post("nuggets/bulk")
  @RequireAdminPermission("manageNuggets")
  bulkNuggets(@Body() input:BulkContentDto) {return bulkContent("nuggets",input);}

  @Post("topics/bulk")
  @RequireAdminPermission("manageNuggets")
  bulkTopics(@Body() input:BulkContentDto) {return bulkContent("topics",input);}

  @Post("categories/bulk")
  @RequireAdminPermission("manageNuggets")
  bulkCategories(@Body() input:BulkContentDto) {return bulkContent("categories",input);}

  @Post("nuggets/import/preview")
  @RequireAdminPermission("manageNuggets")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: IMPORT_LIMIT, files: 1 } }))
  async previewNuggetsImport(@UploadedFile() file: Express.Multer.File) { return importHierarchy(await readImportFile(file), true, "nuggets", this.topicsService); }

  @Post("nuggets/import")
  @RequireAdminPermission("manageNuggets")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: IMPORT_LIMIT, files: 1 } }))
  async commitNuggetsImport(@UploadedFile() file: Express.Multer.File) { return importHierarchy(await readImportFile(file), false, "nuggets", this.topicsService); }

  @Get("topics")
  @RequireAdminPermission("manageNuggets")
  getTopics() { return this.topicsService.getAllTopics(); }

  @Post("topics")
  @RequireAdminPermission("manageNuggets")
  createTopic(@Body() body: CreateTopicDto) { return this.topicsService.createTopic(body); }

  @Patch("topics/reorder")
  @RequireAdminPermission("manageNuggets")
  reorderTopics(@Body() body: ReorderTopicsDto) { return this.topicsService.reorderTopics(body.ids); }

  @Post("topics/import/preview")
  @RequireAdminPermission("manageNuggets")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: IMPORT_LIMIT, files: 1 } }))
  async previewTopicsCsv(@UploadedFile() file: Express.Multer.File) { return importHierarchy(await readImportFile(file), true, "topics", this.topicsService); }

  @Post("topics/import")
  @RequireAdminPermission("manageNuggets")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: IMPORT_LIMIT, files: 1 } }))
  async importTopicsCsv(@UploadedFile() file: Express.Multer.File) { return importHierarchy(await readImportFile(file), false, "topics", this.topicsService); }

  @Patch("topics/:id")
  @RequireAdminPermission("manageNuggets")
  updateTopic(@Param("id", ParseIntPipe) id: number, @Body() body: UpdateTopicDto) { return this.topicsService.updateTopic(id, body); }

  @Delete("topics/:id")
  @RequireAdminPermission("manageNuggets")
  deleteTopic(@Param("id", ParseIntPipe) id: number) { return this.topicsService.deleteTopic(id); }

  @Get("categories")
  @RequireAdminPermission("manageNuggets")
  getCategories() { return this.topicsService.getCategories(); }

  @Post("categories")
  @RequireAdminPermission("manageNuggets")
  createCategory(@Body() body: CreateCategoryDto) { return this.topicsService.createCategory(body); }

  @Patch("categories/:id")
  @RequireAdminPermission("manageNuggets")
  updateCategory(@Param("id", ParseIntPipe) id: number, @Body() body: UpdateCategoryDto) { return this.topicsService.updateCategory(id, body); }

  @Delete("categories/:id")
  @RequireAdminPermission("manageNuggets")
  deleteCategory(@Param("id", ParseIntPipe) id: number) { return this.topicsService.deleteCategory(id); }

  /* =========================================
     SCRIPTURE
  ========================================= */

  @Get("scripture")
  @RequireAdminPermission(
    "manageNuggets",
  )
  getScriptureIndex() {
    return this.scriptureService.getIndex();
  }

  @Get("scripture/verses")
  @RequireAdminPermission("manageNuggets")
  getScriptureVerses(@Query("book") book?: string, @Query("page") page?: string) {
    return this.scriptureVerses.list(book, page);
  }

  @Post("scripture/books")
  @RequireAdminPermission(
    "manageNuggets",
  )
  createScriptureBook(
    @Body()
    body: {
      name: string;
      chapterCount?: number;
    },
  ) {
    return this.scriptureService.createBook(
      body,
    );
  }

  @Patch(
    "scripture/books/:id",
  )
  @RequireAdminPermission(
    "manageNuggets",
  )
  updateScriptureBook(
    @Param("id")
    id: string,

    @Body()
    body: {
      name?: string;
      chapterCount?: number;
      visible?: boolean;
      displayOrder?: number;
    },
  ) {
    return this.scriptureService.updateBook(
      Number(id),
      body,
    );
  }

  /* =========================================
     SCHEDULE
  ========================================= */

  @Get("schedule")
  @RequireAdminPermission(
    "manageNuggets",
  )
  getSchedule() {
    return this.scheduleService.getSchedule();
  }

  @Post("schedule")
  @RequireAdminPermission(
    "manageNuggets",
  )
  createSchedule(
    @Body()
    body: {
      nuggetId: string;
      scheduledFor: string;
    },
  ) {
    return this.scheduleService.createSchedule(
      body,
    );
  }

  @Patch("schedule/:id")
  @RequireAdminPermission(
    "manageNuggets",
  )
  updateSchedule(
    @Param("id")
    id: string,

    @Body()
    body: {
      nuggetId: string;
      scheduledFor: string;
    },
  ) {
    return this.scheduleService.updateSchedule(
      Number(id),
      body,
    );
  }

  @Delete("schedule/:id")
  @RequireAdminPermission(
    "manageNuggets",
  )
  deleteSchedule(
    @Param("id")
    id: string,
  ) {
    return this.scheduleService.deleteSchedule(
      Number(id),
    );
  }

  @Post(
    "schedule/auto-fill",
  )
  @RequireAdminPermission(
    "manageNuggets",
  )
  autoFillSchedule() {
    return this.scheduleService.autoFillWeek();
  }

  /* =========================================
     USERS
  ========================================= */

  @Get("users")
  @RequireAdminPermission(
    "manageUsers",
  )
  getAdminUsers() {
    return this.usersService.getAllUsersForAdmin();
  }

  @Post("users")
  @RequireAdminPermission(
    "manageUsers",
  )
  createAdminUser(
    @Body()
    body: {
      name: string;
      email: string;
      password: string;
      membershipTier?: string;
      accountStatus?: string;
    },
  ) {
    return this.usersService.createUserForAdmin(
      body,
    );
  }

  @Patch("users/:id")
  @RequireAdminPermission(
    "manageUsers",
  )
  updateAdminUser(
    @Request()
    req: any,

    @Param("id")
    id: string,

    @Body()
    body: {
      name?: string;
      email?: string;
      role?: string;
      membershipTier?: string;
      accountStatus?: string;
    },
  ) {
    return this.usersService.updateUserForAdmin(
      Number(id),
      body,
      req.user,
    );
  }

  /* =========================================
     SUBSCRIPTIONS
  ========================================= */

  @Get("subscriptions")
  @RequireAdminPermission(
    "billing",
  )
  getSubscriptions() {
    return this.subscriptionsService.getOverview();
  }

  @Post(
    "subscriptions/plans",
  )
  @RequireAdminPermission(
    "billing",
  )
  createSubscriptionPlan(
    @Body()
    body: {
      name: string;
      slug: string;
      priceCents: number;
      currency?: string;
      billingCycle: string;
      features?: string[];
      maxNuggets?: number;
      accessDurationHours?: number;
      quotaWindowHours?: number;
    },
  ) {
    return this.subscriptionsService.createPlan(
      body,
    );
  }

  @Patch(
    "subscriptions/plans/:id",
  )
  @RequireAdminPermission(
    "billing",
  )
  updateSubscriptionPlan(
    @Param("id")
    id: string,

    @Body()
    body: {
      name?: string;
      priceCents?: number;
      currency?: string;
      billingCycle?: string;
      features?: string[];
      active?: boolean;
      maxNuggets?: number;
      accessDurationHours?: number;
      quotaWindowHours?: number;
    },
  ) {
    return this.subscriptionsService.updatePlan(
      Number(id),
      body,
    );
  }

  /* =========================================
     MODERATION
  ========================================= */

  /*
    Complimentary membership: a paid plan for a number of months with no
    payment. The old "premium" switch on a member only changed a label and
    gave no access; this is the way to give access.
  */
  @Post("subscriptions/grants")
  @RequireAdminPermission("billing")
  async grantMembership(@Body() input: GrantMembershipDto) {
    const userId = input.userId ?? (input.email ? (await this.usersService.findByEmail(input.email))?.id : undefined);
    if (!userId) throw new BadRequestException("No member was found. Give the member's id or the email address of their account.");
    return this.membershipService.grant({ userId, planSlug: input.planSlug, months: input.months, note: input.note });
  }

  // A payment that was refunded: takes back what it gave.
  @Post("subscriptions/transactions/:id/refund")
  @RequireAdminPermission("billing")
  markRefunded(@Param("id", ParseIntPipe) id: number, @Body() input: WithdrawEntryDto) {
    return this.membershipService.withdraw(id, "refunded", input.note);
  }

  // A complimentary grant taken back.
  @Post("subscriptions/transactions/:id/revoke")
  @RequireAdminPermission("billing")
  revokeGrant(@Param("id", ParseIntPipe) id: number, @Body() input: WithdrawEntryDto) {
    return this.membershipService.withdraw(id, "revoked", input.note);
  }

  @Get("subscriptions/topups")
  @RequireAdminPermission("billing")
  listTopUpBundles() { return this.topupsService.listBundles(true); }

  @Post("subscriptions/topups")
  @RequireAdminPermission("billing")
  createTopUpBundle(@Body() input: CreateTopUpBundleDto) {
    return this.topupsService.createBundle(input);
  }

  @Patch("subscriptions/topups/:slug")
  @RequireAdminPermission("billing")
  updateTopUpBundle(@Param("slug") slug: string, @Body() input: UpdateTopUpBundleDto) {
    return this.topupsService.updateBundle(slug, input);
  }

  @Get("moderation")
  @RequireAdminPermission(
    "moderateComments",
  )
  getModerationQueue() {
    return this.moderationService.getAdminComments();
  }

  @Patch(
    "moderation/:id/status",
  )
  @RequireAdminPermission(
    "moderateComments",
  )
  updateModerationStatus(
    @Param("id")
    id: string,

    @Body()
    body: {
      status:
        | "pending"
        | "approved"
        | "flagged"
        | "rejected";
    },
  ) {
    return this.moderationService.updateStatus(
      Number(id),
      body.status,
    );
  }

  @Patch(
    "moderation/:id/reply",
  )
  @RequireAdminPermission(
    "moderateComments",
  )
  replyToComment(
    @Param("id")
    id: string,

    @Body()
    body: {
      reply: string;
    },
  ) {
    return this.moderationService.reply(
      Number(id),
      body.reply,
    );
  }

  @Post(
    "moderation/bulk",
  )
  @RequireAdminPermission(
    "moderateComments",
  )
  bulkModeration(
    @Body()
    body: {
      ids: number[];

      action:
        | "approve"
        | "reject"
        | "pending";
    },
  ) {
    return this.moderationService.bulkAction(
      body.ids,
      body.action,
    );
  }

  /* =========================================
     ANALYTICS
  ========================================= */

  @Get("analytics")
  @RequireAdminPermission(
    "viewAnalytics",
  )
  getAnalytics(
    @Query("days")
    days?: string,
  ) {
    return this.analyticsService.getAdminAnalytics(
      Number(days) || 30,
    );
  }

  /* =========================================
     MOBILE
  ========================================= */

  @Get("mobile")
  @RequireAdminPermission(
    "manageMobile",
  )
  getMobileAppConfig() {
    return this.mobileAppService.getConfig();
  }

  @Patch(
    "mobile/settings",
  )
  @RequireAdminPermission(
    "manageMobile",
  )
  publishMobileSettings(
    @Body()
    body: {
      forceUpdate?: boolean;
      maintenanceMode?: boolean;
      offlineReading?: boolean;
      dailyNuggetWidget?: boolean;
      homeBannerTitle?: string;
    },
  ) {
    return this.mobileAppService.publishSettings(
      body,
    );
  }

  @Patch(
    "mobile/onboarding/:id",
  )
  @RequireAdminPermission(
    "manageMobile",
  )
  updateMobileOnboarding(
    @Param("id")
    id: string,

    @Body()
    body: {
      title?: string;
      description?: string;
    },
  ) {
    return this.mobileAppService.updateOnboarding(
      Number(id),
      body,
    );
  }

  @Patch(
    "mobile/versions/:id",
  )
  @RequireAdminPermission(
    "manageMobile",
  )
  updateMobileVersion(
    @Param("id")
    id: string,

    @Body()
    body: {
      version?: string;
      installCount?: number;
      status?: string;
    },
  ) {
    return this.mobileAppService.updateVersion(
      Number(id),
      body,
    );
  }

  /* =========================================
     NOTIFICATIONS
  ========================================= */

  @Get("notifications")
  @RequireAdminPermission(
    "manageNotifications",
  )
  getNotificationCampaigns() {
    return this.notificationsService.getCampaigns();
  }

  @Post("notifications")
  @RequireAdminPermission(
    "manageNotifications",
  )
  createNotificationCampaign(
    @Body()
    body: {
      title: string;
      message: string;
      channel?: "in-app";
      audience: string;
      platform: string;
      sendAt?: string;
    },
  ) {
    return this.notificationsService.createCampaign(
      body,
    );
  }

  @Patch(
    "notifications/:id/status",
  )
  @RequireAdminPermission(
    "manageNotifications",
  )
  updateNotificationStatus(
    @Param("id")
    id: string,

    @Body()
    body: {
      status: string;
    },
  ) {
    return this.notificationsService.updateStatus(
      Number(id),
      body.status,
    );
  }

  /* =========================================
     ADMIN ROLES
  ========================================= */

  @Post("roles/admins")
@RequireAdminPermission(
  "manageAdmins",
)
async createAdminAccount(
  @Body()
  body: {
    name: string;
    email: string;
    password: string;

    adminRole:
      | "super-admin"
      | "editor"
      | "moderator"
      | "support";
  },
) {
  const admin =
    await this.rolesAccessService.createAdmin(
      body,
    );

  const frontendUrl =
    (
      process.env.FRONTEND_URL ||
      "http://localhost:3000"
    ).replace(
      /\/$/,
      "",
    );

  const loginUrl =
    `${frontendUrl}/login`;

  try {
    await this.emailService.sendAdminInviteEmail(
      body.email,
      body.name,
      loginUrl,
    );
  } catch (error) {
    console.error(
      "Failed to send admin invitation email:",
      error,
    );
  }

  return admin;
}
  /* =========================================
     AUDIT LOGS
  ========================================= */

  @Get("audit-logs")
  @RequireAdminPermission(
    "viewAuditLogs",
  )
  getAuditLogs() {
    return this.auditLogsService.getLogs();
  }

  /* =========================================
     SETTINGS
  ========================================= */

  @Get("settings/site-pages")
  @RequireAdminPermission("settings")
  listCreatedSitePages() {
    return this.legalPagesService.listCustomPages();
  }

  @Post("settings/site-pages")
  @RequireAdminPermission("settings")
  createSitePage(@Body() body: CreateSitePageDto) {
    return this.legalPagesService.createPage(body);
  }

  @Delete("settings/site-pages/:slug")
  @RequireAdminPermission("settings")
  deleteSitePage(@Param("slug") slug: string) {
    return this.legalPagesService.deleteCustomPage(slug);
  }

  @Get(["settings/legal/:slug", "settings/pages/:slug"])
  @RequireAdminPermission("settings")
  async getLegalPage(@Param("slug") slug: string) {
    return { document: await this.legalPagesService.getPageForAdmin(slug) };
  }

  @Patch(["settings/legal/:slug", "settings/pages/:slug"])
  @RequireAdminPermission("settings")
  updateLegalPage(@Param("slug") slug: string, @Body() body: UpdateLegalPageDto) {
    return this.legalPagesService.updatePage(slug, body);
  }

  @Get("settings/branding")
  @RequireAdminPermission("settings")
  getBranding() { return this.appSettingsService.getBranding(); }

  @Patch("settings/branding")
  @RequireAdminPermission("settings")
  updateBranding(@Body() body: UpdateBrandingDto) { return this.appSettingsService.updateBranding(body); }

  @Get("settings/connections")
  @RequireAdminPermission("settings")
  getConnections() { return this.appSettingsService.getConnections(); }

  @Get("settings")
  @RequireAdminPermission(
    "settings",
  )
  getAdminSettings() {
    return this.appSettingsService.getSettings();
  }

  @Patch(
    "settings/general",
  )
  @RequireAdminPermission(
    "settings",
  )
  updateGeneralSettings(
    @Body()
    body: UpdateGeneralSettingsDto,
  ) {
    return this.appSettingsService.updateGeneral(
      body,
    );
  }

  @Patch(
    "settings/security",
  )
  @RequireAdminPermission(
    "settings",
  )
  updateSecuritySettings(
    @Body()
    body: UpdateSecuritySettingsDto,
  ) {
    return this.appSettingsService.updateSecurity(
      body,
    );
  }

  @Patch(
    "settings/maintenance",
  )
  @RequireAdminPermission(
    "settings",
  )
  updateMaintenanceMode(
    @Body()
    body: UpdateMaintenanceModeDto,
  ) {
    return this.appSettingsService.setMaintenanceMode(
      body.enabled,
    );
  }
}