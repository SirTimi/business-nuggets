import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { db } from "../prisma/db";

type ModerationStatus =
  | "pending"
  | "approved"
  | "flagged"
  | "rejected";

/*
  How many different members must report an approved comment before it is
  hidden without a moderator. One report used to be enough, so any member
  could take down any comment. Reports below this number leave the comment
  showing and put it in the moderators' Flagged list.
*/
export const COMMENT_REPORTS_TO_HIDE = 3;

export const COMMENT_PAGE_SIZE = 20;
export const MAX_COMMENT_PAGE_SIZE = 50;

type CommentRow = {
  id: number;
  authorName: string;
  body: string;
  adminReply?: string | null;
  createdAt: string;
  status: string;
};

/** What any reader may see of an approved comment. */
export function publicComment(row: CommentRow) {
  return {
    id: row.id,
    authorName: row.authorName,
    body: row.body,
    adminReply: row.adminReply || null,
    createdAt: row.createdAt,
  };
}

/** What a member may see of their own comment: the same, plus where it stands. */
export function ownComment(row: CommentRow) {
  return {
    ...publicComment(row),
    status: row.status,
  };
}

@Injectable()
export class ModerationService {
  private commentReportsTableReady = false;

  private async ensureCommentReportsTable() {
    if (this.commentReportsTableReady) {
      return;
    }

    await db.runtime().execute(
      db.raw.sql`
        CREATE TABLE IF NOT EXISTS "CommentReport" (
          "commentId" integer NOT NULL,
          "userId" integer NOT NULL,
          "createdAt" timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY ("commentId", "userId"),
          FOREIGN KEY ("commentId") REFERENCES "Comment"("id") ON DELETE CASCADE,
          FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE
        )
      `
        .affectedCount()
        .build(),
    );

    this.commentReportsTableReady = true;
  }

  /* =========================================================
     MEMBER: CREATE COMMENT
  ========================================================= */

  async createComment(
    userId: number,
    data: {
      nuggetId: string;
      body: string;
    },
  ) {
    const body =
      data.body.trim();

    if (!body) {
      throw new BadRequestException(
        "Comment cannot be empty",
      );
    }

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

    const nugget =
      await db.orm.public.Nugget
        .where({
          id: data.nuggetId,
        })
        .first();

    // A draft answers exactly like a Nugget that does not exist.
    if (
      !nugget ||
      nugget.status !== "published"
    ) {
      throw new NotFoundException(
        "Nugget not found",
      );
    }

    const created =
      await db.orm.public.Comment.create({
        nuggetId:
          nugget.id,

        userId:
          user.id,

        authorName:
          user.name,

        body,

        status:
          "pending",

        reportCount:
          0,

        adminReply:
          null,
      });

    if (!created) {
      throw new BadRequestException(
        "Could not submit comment",
      );
    }

    return ownComment(created);
  }

  /* =========================================================
     PUBLIC: APPROVED COMMENTS FOR A NUGGET
  ========================================================= */

  /*
    The approved comments of one Nugget, newest first, a page at a time.

    The database filters, sorts and pages (this used to load every comment on
    the site and filter in JavaScript), and only the fields a reader needs are
    returned: the author's account id, the report count and the moderation
    status stay on the server.
  */
  async getApprovedForNugget(
    nuggetId: string,
    options: { page?: number; limit?: number } = {},
  ) {
    const limit = Math.min(Math.max(Math.trunc(options.limit ?? COMMENT_PAGE_SIZE) || COMMENT_PAGE_SIZE, 1), MAX_COMMENT_PAGE_SIZE);
    const page = Math.max(Math.trunc(options.page ?? 1) || 1, 1);

    const approved = () =>
      db.orm.public.Comment.where({
        nuggetId,
        status: "approved",
      });

    const [rows, counted] = await Promise.all([
      approved()
        .orderBy([(comment) => comment.createdAt.desc(), (comment) => comment.id.desc()])
        .offset((page - 1) * limit)
        .limit(limit)
        .all(),
      approved().aggregate((aggregate) => ({ total: aggregate.count() })),
    ]);

    const total = Number(counted?.total ?? 0);

    return {
      comments: rows.map(publicComment),
      total,
      page,
      limit,
      hasMore: page * limit < total,
    };
  }

  /* =========================================================
     MEMBER: OWN COMMENTS STILL AWAITING REVIEW
  ========================================================= */

  /*
    A member's own comments on a Nugget that a moderator has not reviewed yet,
    so the page can say "awaiting review" after a reload instead of looking as
    if the comment was lost.
  */
  async getOwnPendingForNugget(
    nuggetId: string,
    userId: number,
  ) {
    const rows = await db.orm.public.Comment.where({
      nuggetId,
      userId,
      status: "pending",
    })
      .orderBy((comment) => comment.createdAt.desc())
      .limit(MAX_COMMENT_PAGE_SIZE)
      .all();

    return rows.map(ownComment);
  }

  /* =========================================================
     MEMBER: REPORT COMMENT
  ========================================================= */

  async reportComment(
    id: number,
    userId: number,
  ) {
    const comment =
      await db.orm.public.Comment
        .where({
          id,
        })
        .first();

    // Only a comment readers can see can be reported. Anything else (awaiting
    // review, rejected, already hidden) answers as if it does not exist, so
    // the endpoint cannot be used to probe or read unpublished comments.
    if (
      !comment ||
      comment.status !== "approved"
    ) {
      throw new NotFoundException(
        "Comment not found",
      );
    }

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

    await this.ensureCommentReportsTable();

    const inserted =
      await db.runtime().query(
        db.raw.sql`
          INSERT INTO "CommentReport" (
            "commentId",
            "userId"
          )
          VALUES (
            ${id},
            ${userId}
          )
          ON CONFLICT (
            "commentId",
            "userId"
          )
          DO NOTHING
          RETURNING "commentId"
        `
          .returnsRow({
            commentId:
              "pg/int4@1",
          })
          .build(),
      );

    if (inserted.length === 0) {
      return {
        id,
        alreadyReported: true,
        message:
          "You have already reported this comment",
      };
    }

    await db.runtime().execute(
      db.raw.sql`
        UPDATE "Comment"
        SET
          "reportCount" = "reportCount" + 1,
          "status" = CASE
            WHEN "status" = 'approved'
              AND "reportCount" + 1 >= ${COMMENT_REPORTS_TO_HIDE}
            THEN 'flagged'
            ELSE "status"
          END,
          "updatedAt" = now()
        WHERE "id" = ${id}
      `
        .affectedCount()
        .build(),
    );

    // The reporter learns that the report was taken, nothing about the
    // comment's author, report count or moderation status.
    return {
      id,
      alreadyReported: false,
      message:
        "Thank you. A moderator will review this comment.",
    };
  }

  /* =========================================================
     ADMIN: GET MODERATION QUEUE
  ========================================================= */

  async getAdminComments() {
    const comments =
      await db.orm.public.Comment.all();

    const nuggets =
      await db.orm.public.Nugget.all();

    const rows =
      comments
        .map(
          (comment) => {
            const nugget =
              nuggets.find(
                (item) =>
                  item.id ===
                  comment.nuggetId,
              );

            return {
              ...comment,

              nugget: nugget
                ? {
                    id:
                      nugget.id,

                    title:
                      nugget.title,

                    slug:
                      nugget.slug,

                    number:
                      nugget.number,
                  }
                : null,
            };
          },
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

    const counts = {
      pending:
        rows.filter(
          (item) =>
            item.status ===
            "pending",
        ).length,

      approved:
        rows.filter(
          (item) =>
            item.status ===
            "approved",
        ).length,

      // Hidden after enough reports, or still showing with reports to review.
      flagged:
        rows.filter(
          (item) =>
            item.status ===
              "flagged" ||
            (item.status ===
              "approved" &&
              item.reportCount > 0),
        ).length,

      rejected:
        rows.filter(
          (item) =>
            item.status ===
            "rejected",
        ).length,
    };

    return {
      comments: rows,
      counts,
    };
  }

  /* =========================================================
     ADMIN: UPDATE STATUS
  ========================================================= */

  async updateStatus(
    id: number,
    status: ModerationStatus,
  ) {
    const allowed: ModerationStatus[] =
      [
        "pending",
        "approved",
        "flagged",
        "rejected",
      ];

    if (
      !allowed.includes(
        status,
      )
    ) {
      throw new BadRequestException(
        "Invalid moderation status",
      );
    }

    const comment =
      await db.orm.public.Comment
        .where({
          id,
        })
        .first();

    if (!comment) {
      throw new NotFoundException(
        "Comment not found",
      );
    }

    const updated =
      await db.orm.public.Comment
        .where({
          id,
        })
        .update({
          status,
          // Approving is the moderator's answer to the reports so far.
          ...(status === "approved"
            ? { reportCount: 0 }
            : {}),
        });

    if (!updated) {
      throw new NotFoundException(
        "Comment not found",
      );
    }

    return updated;
  }

  /* =========================================================
     ADMIN: REPLY
  ========================================================= */

  async reply(
    id: number,
    reply: string,
  ) {
    const cleanReply =
      reply.trim();

    if (!cleanReply) {
      throw new BadRequestException(
        "Reply cannot be empty",
      );
    }

    const comment =
      await db.orm.public.Comment
        .where({
          id,
        })
        .first();

    if (!comment) {
      throw new NotFoundException(
        "Comment not found",
      );
    }

    const updated =
      await db.orm.public.Comment
        .where({
          id,
        })
        .update({
          adminReply:
            cleanReply,
        });

    if (!updated) {
      throw new NotFoundException(
        "Comment not found",
      );
    }

    return updated;
  }

  /* =========================================================
     ADMIN: BULK ACTION
  ========================================================= */

  async bulkAction(
    ids: number[],
    action:
      | "approve"
      | "reject"
      | "pending",
  ) {
    if (
      !Array.isArray(ids) ||
      ids.length === 0
    ) {
      throw new BadRequestException(
        "Select at least one comment",
      );
    }

    const status:
      ModerationStatus =
      action === "approve"
        ? "approved"
        : action ===
            "reject"
          ? "rejected"
          : "pending";

    const updatedIds:
      number[] = [];

    for (const id of ids) {
      const existing =
        await db.orm.public.Comment
          .where({
            id,
          })
          .first();

      if (!existing) {
        continue;
      }

      const updated =
        await db.orm.public.Comment
          .where({
            id,
          })
          .update({
            status,
            ...(status === "approved"
              ? { reportCount: 0 }
              : {}),
          });

      if (updated) {
        updatedIds.push(
          id,
        );
      }
    }

    return {
      updated:
        updatedIds.length,

      ids:
        updatedIds,
    };
  }
}
