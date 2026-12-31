import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";

import {
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

import { db } from "../prisma/db";
import { MembershipService } from "../subscriptions/membership.service";
import { monthsForCycle } from "../subscriptions/membership-periods";
import { SubscriptionsService } from "../subscriptions/subscriptions.service";
import { TopUpsService, TOP_UP_PLAN_PREFIX } from "../topups/topups.service";

type PaystackInitializeResponse = {
  status: boolean;
  message?: string;
  data?: {
    authorization_url: string;
    access_code: string;
    reference: string;
  };
};

type PaystackVerifyResponse = {
  status: boolean;
  message?: string;
  data?: {
    status: string;
    reference: string;
    amount: number;
    currency: string;
    paid_at?: string | null;
  };
};

type PaystackWebhookEvent = {
  event?: string;
  data?: {
    // charge.success
    reference?: string;
    // refund.processed
    transaction_reference?: string;
    refund_reference?: string;
    amount?: string | number;
  };
};

@Injectable()
export class PaymentsService {
  private readonly paystackBaseUrl =
    "https://api.paystack.co";

  constructor(
    private readonly subscriptionsService:
      SubscriptionsService,
    private readonly topups: TopUpsService,
    private readonly membership: MembershipService,
  ) {}

  async getPlans() {
    return this.subscriptionsService.getPublicPlans();
  }

  async initializePayment(userId: number, planSlug: string) {
    const normalizedPlanSlug = planSlug?.trim().toLowerCase();
    if (!normalizedPlanSlug) throw new BadRequestException("Choose a subscription plan or Top-up bundle.");

    const isTopUp = normalizedPlanSlug.startsWith(TOP_UP_PLAN_PREFIX);
    const user = await db.orm.public.User.where({ id: userId }).first();
    if (!user) throw new NotFoundException("User not found.");

    const reference = `bnb-${userId}-${Date.now()}-${randomBytes(5).toString("hex")}`;
    let amountCents: number;
    let currency: string;
    // What this purchase buys is fixed now: a later edit to the plan's
    // billing cycle must not change what this payment paid for.
    let periodMonths: number | null = null;
    if (isTopUp) {
      const slug = normalizedPlanSlug.slice(TOP_UP_PLAN_PREFIX.length);
      // Snapshot credit count and price once: admin price edits cannot affect pending orders.
      const bundle = await this.topups.saveOrder(reference, userId, slug);
      amountCents = bundle.priceCents;
      currency = bundle.currency.toUpperCase();
    } else {
      await this.subscriptionsService.getPublicPlans();
      const plan = await db.orm.public.SubscriptionPlan.where({ slug: normalizedPlanSlug }).first();
      if (!plan || !plan.active) throw new NotFoundException("Subscription plan not found.");
      if (plan.priceCents <= 0 || plan.billingCycle === "free")
        throw new BadRequestException("The free plan does not require payment.");
      amountCents = plan.priceCents;
      currency = plan.currency.toUpperCase();
      periodMonths = monthsForCycle(plan.billingCycle);
      if (!periodMonths) throw new BadRequestException("This plan has an unsupported billing cycle.");
    }

    await db.orm.public.BillingTransaction.create({
      userId,
      planSlug: normalizedPlanSlug,
      amountCents, currency, status: "pending", provider: "paystack",
      providerReference: reference, paidAt: null,
      periodMonths,
    });
    const callbackUrl = process.env.PAYSTACK_CALLBACK_URL ||
      `${process.env.FRONTEND_URL || "https://businessnuggets.com.ng"}/payment/callback`;
    try {
      const payload = await this.initializeWithPaystack({
        email: user.email, amount: amountCents, currency, reference, callbackUrl,
        metadata: { userId, planSlug: normalizedPlanSlug },
      });
      return { provider: "paystack", authorizationUrl: payload.authorization_url,
        accessCode: payload.access_code, reference: payload.reference, purchaseType: isTopUp ? "topup" : "subscription" };
    } catch (error) {
      await db.orm.public.BillingTransaction.where({ providerReference: reference }).update({ status: "failed" });
      throw error;
    }
  }

  async verifyPaymentForUser(
    userId: number,
    reference: string,
  ) {
    return this.verifyAndFulfill(
      reference,
      userId,
    );
  }

  async handleWebhook(
    rawBody: Buffer,
    signature: string | undefined,
    event: PaystackWebhookEvent,
  ) {
    this.assertValidWebhookSignature(
      rawBody,
      signature,
    );

    // A refund that Paystack has completed takes back what the payment gave.
    if (event.event === "refund.processed") {
      const refunded = event.data?.transaction_reference;
      if (refunded) {
        await this.membership.refundByReference(
          refunded,
          Number(event.data?.amount),
          `Refund processed by Paystack${event.data?.refund_reference ? ` (${event.data.refund_reference})` : ""}.`,
        );
      }
      return {
        received: true,
      };
    }

    if (
      event.event !==
      "charge.success"
    ) {
      return {
        received: true,
      };
    }

    const reference =
      event.data?.reference;

    if (!reference) {
      return {
        received: true,
      };
    }

    const transaction =
      await db.orm.public.BillingTransaction
        .where({
          providerReference:
            reference,
        })
        .first();

    if (!transaction) {
      return {
        received: true,
      };
    }

    await this.verifyAndFulfill(
      reference,
    );

    return {
      received: true,
    };
  }

  private async verifyAndFulfill(
    reference: string,
    expectedUserId?: number,
  ) {
    const normalizedReference =
      reference?.trim();

    if (!normalizedReference) {
      throw new BadRequestException(
        "Payment reference is required.",
      );
    }

    const transaction =
      await db.orm.public.BillingTransaction
        .where({
          providerReference:
            normalizedReference,
        })
        .first();

    if (!transaction) {
      throw new NotFoundException(
        "Payment transaction not found.",
      );
    }

    if (
      expectedUserId !==
        undefined &&
      transaction.userId !==
        expectedUserId
    ) {
      throw new UnauthorizedException(
        "This payment does not belong to your account.",
      );
    }

    /*
      A payment that was refunded or revoked stays that way. Paystack goes on
      reporting the original charge as successful (always, for a refund sent
      by bank transfer), so checking it again must not hand the access back.
    */
    if (
      transaction.status === "refunded" ||
      transaction.status === "revoked"
    ) {
      throw new BadRequestException(
        "This payment was refunded, so it no longer gives access.",
      );
    }

    const verified =
      await this.verifyWithPaystack(
        normalizedReference,
      );

    if (
      verified.status !==
      "success"
    ) {
      await db.orm.public.BillingTransaction
        .where({
          id:
            transaction.id,
        })
        .update({
          status:
            verified.status ||
            "failed",
        });

      throw new BadRequestException(
        "Payment has not been completed successfully.",
      );
    }

    const expectedCurrency =
      transaction.currency.toUpperCase();

    if (
      verified.reference !==
        normalizedReference ||
      verified.amount !==
        transaction.amountCents ||
      verified.currency.toUpperCase() !==
        expectedCurrency
    ) {
      await db.orm.public.BillingTransaction
        .where({
          id:
            transaction.id,
        })
        .update({
          status:
            "mismatch",
        });

      throw new BadRequestException(
        "Payment verification did not match the expected transaction.",
      );
    }

    const paidAt =
      verified.paid_at &&
      !Number.isNaN(
        new Date(
          verified.paid_at,
        ).getTime(),
      )
        ? new Date(
            verified.paid_at,
          ).toISOString()
        : new Date()
            .toISOString();

    // One statement, so a refund recorded while Paystack was being asked wins.
    const settled = await db.runtime().execute(db.raw.sql`
      UPDATE "BillingTransaction"
      SET "status" = 'paid', "paidAt" = ${paidAt}::timestamptz
      WHERE "id" = ${transaction.id} AND "status" NOT IN ('refunded', 'revoked')
    `.affectedCount().build());

    if (!settled.affectedRows) {
      throw new BadRequestException(
        "This payment was refunded, so it no longer gives access.",
      );
    }

    if (transaction.planSlug.startsWith(TOP_UP_PLAN_PREFIX)) {
      const topUp = await this.topups.grantVerifiedCredits(normalizedReference, transaction.userId);
      return {
        success: true, reference: normalizedReference, transactionStatus: "paid",
        purchaseType: "topup", topUp,
      };
    }

    const membership =
      await this.membership.refreshMember(
        transaction.userId,
      );
    // Unused Top-up credits carry over a renewal or upgrade: the member paid
    // for them separately. They still expire three months after purchase.

    return {
      success: true,
      reference:
        normalizedReference,
      transactionStatus:
        "paid",
      membership,
    };
  }

  private async initializeWithPaystack(
    input: {
      email: string;
      amount: number;
      currency: string;
      reference: string;
      callbackUrl: string;
      metadata: Record<
        string,
        string | number
      >;
    },
  ) {
    const secretKey =
      this.getSecretKey();

    let response: Response;

    try {
      response =
        await fetch(
          `${this.paystackBaseUrl}/transaction/initialize`,
          {
            method:
              "POST",
            headers: {
              Authorization:
                `Bearer ${secretKey}`,
              "Content-Type":
                "application/json",
            },
            body:
              JSON.stringify({
                email:
                  input.email,
                amount:
                  String(
                    input.amount,
                  ),
                currency:
                  input.currency,
                reference:
                  input.reference,
                callback_url:
                  input.callbackUrl,
                metadata:
                  JSON.stringify(
                    input.metadata,
                  ),
              }),
          },
        );
    } catch {
      throw new BadGatewayException(
        "Could not connect to Paystack.",
      );
    }

    const payload =
      (await response
        .json()
        .catch(() => null)) as
        | PaystackInitializeResponse
        | null;

    if (
      !response.ok ||
      !payload?.status ||
      !payload.data
    ) {
      throw new BadGatewayException(
        payload?.message ||
          "Paystack could not initialize the payment.",
      );
    }

    return payload.data;
  }

  private async verifyWithPaystack(
    reference: string,
  ) {
    const secretKey =
      this.getSecretKey();

    let response: Response;

    try {
      response =
        await fetch(
          `${this.paystackBaseUrl}/transaction/verify/${encodeURIComponent(
            reference,
          )}`,
          {
            headers: {
              Authorization:
                `Bearer ${secretKey}`,
            },
          },
        );
    } catch {
      throw new BadGatewayException(
        "Could not connect to Paystack.",
      );
    }

    const payload =
      (await response
        .json()
        .catch(() => null)) as
        | PaystackVerifyResponse
        | null;

    if (
      !response.ok ||
      !payload?.status ||
      !payload.data
    ) {
      throw new BadGatewayException(
        payload?.message ||
          "Paystack could not verify the payment.",
      );
    }

    return payload.data;
  }

  private assertValidWebhookSignature(
    rawBody: Buffer,
    signature?: string,
  ) {
    const secretKey =
      this.getSecretKey();

    if (!signature) {
      throw new UnauthorizedException(
        "Missing Paystack signature.",
      );
    }

    const expected =
      createHmac(
        "sha512",
        secretKey,
      )
        .update(rawBody)
        .digest("hex");

    const expectedBuffer =
      Buffer.from(
        expected,
        "utf8",
      );

    const providedBuffer =
      Buffer.from(
        signature,
        "utf8",
      );

    if (
      expectedBuffer.length !==
        providedBuffer.length ||
      !timingSafeEqual(
        expectedBuffer,
        providedBuffer,
      )
    ) {
      throw new UnauthorizedException(
        "Invalid Paystack signature.",
      );
    }
  }

  private getSecretKey() {
    const secretKey =
      process.env
        .PAYSTACK_SECRET_KEY;

    if (!secretKey) {
      throw new ServiceUnavailableException(
        "Payments are not configured yet.",
      );
    }

    return secretKey;
  }
}
