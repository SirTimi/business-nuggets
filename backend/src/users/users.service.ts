import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import * as bcrypt from "bcrypt";

import { db } from "../prisma/db";
import { removeMemberData } from "../prisma/cleanup";
import { mergeAccountSettings, readAccountSettings, type AccountSettingsPatch } from "./account-settings";

@Injectable()
export class UsersService {
  /* =========================================================
     SAFE USER SERIALIZATION

     Never return raw User rows from public/admin response paths.
     This allow-list intentionally excludes passwordHash,
     twoFactorSecret and twoFactorRecoveryCodes.
  ========================================================= */

  private toSafeUser(user: any) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      adminRole: user.adminRole,
      membershipTier: user.membershipTier,
      subscriptionPlan: user.subscriptionPlan,
      subscriptionStatus: user.subscriptionStatus,
      subscriptionExpiresAt: user.subscriptionExpiresAt,
      accountStatus: user.accountStatus,
      interests: user.interests ?? [],
      wisdomNeeds: user.wisdomNeeds ?? [],
      twoFactorEnabled: Boolean(user.twoFactorEnabled),
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  /* =========================================================
     FIND USER BY EMAIL

     Internal authentication lookup. This intentionally returns
     the raw row because auth needs passwordHash/2FA fields.
  ========================================================= */

  async findByEmail(email: string) {
    const normalizedEmail =
      email
        .trim()
        .toLowerCase();

    const exact =
      await db.orm.public.User
        .where({
          email: normalizedEmail,
        })
        .first();

    if (exact) {
      return exact;
    }

    /*
      Accounts registered before emails were normalised may be stored with
      capital letters. Find them as well, so those members can sign in and
      reset their password, and so the same address cannot be registered
      twice in a different case. The oldest account wins if two exist.
    */
    const legacy = await db.runtime().query(db.raw.sql`
      SELECT "id"
      FROM "User"
      WHERE lower("email") = ${normalizedEmail}
      ORDER BY "id"
      LIMIT 1
    `.returnsRow({
      id: "pg/int4@1",
    }).build());

    if (!legacy.length) {
      return null;
    }

    return db.orm.public.User
      .where({
        id: legacy[0].id,
      })
      .first();
  }

  /* =========================================================
     CREATE USER
  ========================================================= */

  async createUser(
    name: string,
    email: string,
    passwordHash: string,
  ) {
    return db.orm.public.User.create({
      name,
      email,
      passwordHash,
    });
  }

  /* =========================================================
     FIND SAFE USER BY ID
  ========================================================= */

  async findById(userId: number) {
    const user =
      await db.orm.public.User
        .where({
          id: userId,
        })
        .first();

    if (!user) {
      throw new NotFoundException(
        "User not found",
      );
    }

    return this.toSafeUser(user);
  }

  /* =========================================================
     FIND AUTH USER BY ID

     Unlike findById(), this intentionally returns the raw row.
     It is for internal authentication/password-reset logic only.
  ========================================================= */

  async findAuthUserById(
    userId: number,
  ) {
    return db.orm.public.User
      .where({
        id: userId,
      })
      .first();
  }

  /* =========================================================
     UPDATE PROFILE
  ========================================================= */

  async updateProfile(
    userId: number,
    data: {
      name?: string;
      email?: string;
    },
  ) {
    const user =
      await db.orm.public.User
        .where({
          id: userId,
        })
        .first();

    if (!user) {
      throw new NotFoundException(
        "User not found",
      );
    }

    // Stored in lower case, like registration, so login can always find it.
    const email =
      data.email !== undefined
        ? data.email.trim().toLowerCase()
        : undefined;

    if (
      email &&
      email !== user.email
    ) {
      const existingEmail =
        await this.findByEmail(
          email,
        );

      if (
        existingEmail &&
        existingEmail.id !== userId
      ) {
        throw new ConflictException(
          "Email is already in use",
        );
      }
    }

    const updatedUser =
      await db.orm.public.User
        .where({
          id: userId,
        })
        .update({
          ...(data.name !== undefined && {
            name: data.name,
          }),
          ...(email !== undefined && {
            email,
          }),
        });

    if (!updatedUser) {
      throw new NotFoundException(
        "User not found",
      );
    }

    return this.toSafeUser(updatedUser);
  }

  /* =========================================================
     CHANGE PASSWORD WHILE LOGGED IN
  ========================================================= */

  async changePassword(
    userId: number,
    currentPassword: string,
    newPassword: string,
  ) {
    const user =
      await db.orm.public.User
        .where({
          id: userId,
        })
        .first();

    if (!user) {
      throw new NotFoundException(
        "User not found",
      );
    }

    const passwordMatches =
      await bcrypt.compare(
        currentPassword,
        user.passwordHash,
      );

    if (!passwordMatches) {
      throw new BadRequestException(
        "Current password is incorrect",
      );
    }

    const passwordHash =
      await bcrypt.hash(
        newPassword,
        10,
      );

    await db.orm.public.User
      .where({
        id: userId,
      })
      .update({
        passwordHash,
      });

    return {
      message:
        "Password changed successfully",
    };
  }

  /* =========================================================
     UPDATE PASSWORD HASH

     Used by forgot/reset password flow.
  ========================================================= */

  async updatePasswordHash(
    userId: number,
    passwordHash: string,
  ) {
    const user =
      await db.orm.public.User
        .where({
          id: userId,
        })
        .first();

    if (!user) {
      throw new NotFoundException(
        "User not found",
      );
    }

    return db.orm.public.User
      .where({
        id: userId,
      })
      .update({
        passwordHash,
      });
  }

  /* =========================================================
     DELETE ACCOUNT
  ========================================================= */

  async deleteAccount(
    userId: number,
    password: string,
  ) {
    const user =
      await db.orm.public.User
        .where({
          id: userId,
        })
        .first();

    if (!user) {
      throw new NotFoundException(
        "User not found",
      );
    }

    const passwordMatches =
      await bcrypt.compare(
        password,
        user.passwordHash,
      );

    if (!passwordMatches) {
      throw new BadRequestException(
        "Password is incorrect",
      );
    }

    // The member's saved items, playlists, notes, history, follows,
    // notifications and sessions go with the account. Payment records are
    // kept (prisma/cleanup.ts).
    await removeMemberData(userId);

    await db.orm.public.User
      .where({
        id: userId,
      })
      .delete();

    return {
      message:
        "Account deleted successfully",
    };
  }

  async getPreferences(
    userId: number,
  ) {
    const user =
      await db.orm.public.User
        .where({
          id: userId,
        })
        .first();

    if (!user) {
      throw new NotFoundException(
        "User not found",
      );
    }

    return {
      interests: user.interests ?? [],
      wisdomNeeds: user.wisdomNeeds ?? [],
    };
  }

  /* =========================================================
     ACCOUNT SETTINGS (playback, downloads, notifications)
  ========================================================= */

  /** `saved` is false until the member has saved settings at least once. */
  async getAccountSettings(
    userId: number,
  ) {
    const user =
      await db.orm.public.User
        .where({
          id: userId,
        })
        .select("id", "accountSettings")
        .first();

    if (!user) {
      throw new NotFoundException(
        "User not found",
      );
    }

    return {
      settings: readAccountSettings(user.accountSettings),
      saved: Boolean(user.accountSettings),
    };
  }

  /*
    Applies the fields that were sent and keeps every other choice as it was.

    Two saves can arrive together (two tabs, two devices), each changing a
    different group. Reading, merging and writing in three steps would let the
    later write silently undo the earlier one. So the write only lands if the
    stored value is still the one that was read; otherwise it is read and
    merged again.
  */
  async updateAccountSettings(
    userId: number,
    patch: AccountSettingsPatch,
  ) {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const user =
        await db.orm.public.User
          .where({
            id: userId,
          })
          .select("id", "accountSettings")
          .first();

      if (!user) {
        throw new NotFoundException(
          "User not found",
        );
      }

      // "" stands for "never saved": a stored value is always JSON, never empty.
      const before = user.accountSettings ?? "";
      const settings = mergeAccountSettings(readAccountSettings(before), patch);

      const written = await db.runtime().execute(
        db.raw.sql`
          UPDATE "User"
          SET "accountSettings" = ${JSON.stringify(settings)}
          WHERE "id" = ${userId}
            AND COALESCE("accountSettings", '') = ${before}
        `
          .affectedCount()
          .build(),
      );

      if (written.affectedRows > 0) {
        return {
          settings,
          saved: true,
        };
      }
    }

    throw new ConflictException(
      "Your settings were being changed elsewhere. Please try again.",
    );
  }

  async updatePreferences(
    userId: number,
    data: {
      interests?: string[];
      wisdomNeeds?: string[];
    },
  ) {
    const user =
      await db.orm.public.User
        .where({
          id: userId,
        })
        .first();

    if (!user) {
      throw new NotFoundException(
        "User not found",
      );
    }

    const interests = [
      ...new Set(
        (data.interests ?? [])
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    ];

    const wisdomNeeds = [
      ...new Set(
        (data.wisdomNeeds ?? [])
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    ];

    await db.orm.public.User
      .where({
        id: userId,
      })
      .update({
        interests,
        wisdomNeeds,
      });

    return {
      message:
        "Preferences updated successfully",
      interests,
      wisdomNeeds,
    };
  }

  async getAllUsersForAdmin() {
    const users =
      await db.orm.public.User.all();

    return users
      .map((user) =>
        this.toSafeUser(user),
      )
      .sort(
        (a, b) =>
          new Date(
            b.createdAt,
          ).getTime() -
          new Date(
            a.createdAt,
          ).getTime(),
      );
  }

  async updateUserForAdmin(
    userId: number,
    data: {
      name?: string;
      email?: string;
      role?: string;
      membershipTier?: string;
      accountStatus?: string;
    },
    actor: {
      role?: string | null;
      adminRole?: string | null;
    },
  ) {
    const user =
      await db.orm.public.User
        .where({
          id: userId,
        })
        .first();

    if (!user) {
      throw new NotFoundException(
        "User not found",
      );
    }

    /*
      This endpoint is for member accounts. Changing an admin's email here
      would let the editor reset that admin's password and take the account
      over, so the owner is never editable here and other admins only by a
      Super Admin.
    */
    if (user.role === "owner") {
      throw new ForbiddenException(
        "The owner account cannot be changed from Users",
      );
    }

    const targetIsAdmin =
      user.role === "admin" ||
      Boolean(user.adminRole);

    const actorIsSuperAdmin =
      actor.role === "owner" ||
      actor.adminRole === "super-admin";

    if (
      targetIsAdmin &&
      !actorIsSuperAdmin
    ) {
      throw new ForbiddenException(
        "Only a Super Admin can change an admin account",
      );
    }

    if (
      data.email &&
      data.email.trim().toLowerCase() !==
        user.email.trim().toLowerCase()
    ) {
      const existing =
        await this.findByEmail(
          data.email,
        );

      if (
        existing &&
        existing.id !== userId
      ) {
        throw new ConflictException(
          "Email is already in use",
        );
      }
    }

    const allowedRoles = [
      "user",
      "admin",
    ];

    const allowedMemberships = [
      "free",
      "premium",
    ];

    const allowedStatuses = [
      "active",
      "overdue",
      "suspended",
    ];

    if (
      data.role &&
      !allowedRoles.includes(
        data.role,
      )
    ) {
      throw new BadRequestException(
        "Invalid role",
      );
    }

    if (
      data.membershipTier &&
      !allowedMemberships.includes(
        data.membershipTier,
      )
    ) {
      throw new BadRequestException(
        "Invalid membership tier",
      );
    }

    if (
      data.accountStatus &&
      !allowedStatuses.includes(
        data.accountStatus,
      )
    ) {
      throw new BadRequestException(
        "Invalid account status",
      );
    }

    const updated =
      await db.orm.public.User
        .where({
          id: userId,
        })
        .update({
          ...(data.name !== undefined && {
            name: data.name.trim(),
          }),
          ...(data.email !== undefined && {
            email:
              data.email.trim().toLowerCase(),
          }),
          ...(data.role !== undefined && {
            role: data.role,
          }),
          ...(data.membershipTier !== undefined && {
            membershipTier:
              data.membershipTier,
          }),
          ...(data.accountStatus !== undefined && {
            accountStatus:
              data.accountStatus,
          }),
        });

    if (!updated) {
      throw new NotFoundException(
        "User not found",
      );
    }

    return this.toSafeUser(updated);
  }

  async createUserForAdmin(
    data: {
      name: string;
      email: string;
      password: string;
      membershipTier?: string;
      accountStatus?: string;
    },
  ) {
    const name =
      data.name.trim();

    const email =
      data.email.trim().toLowerCase();

    if (
      !name ||
      !email ||
      !data.password
    ) {
      throw new BadRequestException(
        "Name, email and initial password are required",
      );
    }

    if (
      data.password.length < 8
    ) {
      throw new BadRequestException(
        "Initial password must be at least 8 characters",
      );
    }

    const allowedMemberships = [
      "free",
      "premium",
    ];

    const allowedStatuses = [
      "active",
      "overdue",
      "suspended",
    ];

    if (
      data.membershipTier &&
      !allowedMemberships.includes(
        data.membershipTier,
      )
    ) {
      throw new BadRequestException(
        "Invalid membership tier",
      );
    }

    if (
      data.accountStatus &&
      !allowedStatuses.includes(
        data.accountStatus,
      )
    ) {
      throw new BadRequestException(
        "Invalid account status",
      );
    }

    const existing =
      await db.orm.public.User
        .where({
          email,
        })
        .first();

    if (existing) {
      throw new ConflictException(
        "Email is already registered",
      );
    }

    const passwordHash =
      await bcrypt.hash(
        data.password,
        10,
      );

    const createdUser =
      await db.orm.public.User.create({
        name,
        email,
        passwordHash,
        role: "user",
        membershipTier:
          data.membershipTier ?? "free",
        accountStatus:
          data.accountStatus ?? "active",
      });

    if (!createdUser) {
      throw new BadRequestException(
        "Could not create user",
      );
    }

    return this.toSafeUser(createdUser);
  }

  async markLastLogin(
    userId: number,
  ) {
    return db.orm.public.User
      .where({
        id: userId,
      })
      .update({
        lastLoginAt:
          new Date().toISOString(),
      });
  }
}
