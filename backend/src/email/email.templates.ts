export function passwordResetEmailTemplate(
  resetUrl: string,
) {
  return {
    subject:
      "Reset your Business Nuggets password",

    text: `
You requested a password reset for your Business Nuggets account.

Reset your password here:
${resetUrl}

This link expires in 15 minutes.

If you did not request this password reset, you can ignore this email.
    `.trim(),

    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; line-height: 1.6; color: #171717;">
        <h2>Reset your Business Nuggets password</h2>
        <p>We received a request to reset your password.</p>
        <p>
          <a href="${resetUrl}" style="display:inline-block;padding:12px 18px;background:#E28906;color:#080808;text-decoration:none;font-weight:700;border-radius:6px;">
            Reset Password
          </a>
        </p>
        <p>This link expires in 15 minutes.</p>
        <p>If you did not request this, you can ignore this email.</p>
      </div>
    `.trim(),
  };
}

export function welcomeEmailTemplate(
  name: string,
) {
  return {
    subject:
      "Welcome to Business Nuggets",

    text: `
Hi ${name},

Welcome to Business Nuggets.

Your account has been created successfully.

We're glad to have you with us.
    `.trim(),

    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; line-height: 1.6; color: #171717;">
        <h2>Welcome to Business Nuggets</h2>
        <p>Hi ${name},</p>
        <p>Your account has been created successfully.</p>
        <p>We're glad to have you with us.</p>
      </div>
    `.trim(),
  };
}

export function passwordChangedEmailTemplate() {
  return {
    subject:
      "Your Business Nuggets password was changed",

    text: `
Your Business Nuggets password was changed successfully.

If you made this change, no further action is required.

If you did not change your password, contact support immediately.
    `.trim(),

    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; line-height: 1.6; color: #171717;">
        <h2>Password changed</h2>
        <p>Your Business Nuggets password was changed successfully.</p>
        <p>If you made this change, no further action is required.</p>
        <p>If you did not change your password, contact support immediately.</p>
      </div>
    `.trim(),
  };
}

export function adminLoginCodeEmailTemplate(
  code: string,
  expiresInMinutes: number,
) {
  return {
    subject:
      "Your Business Nuggets admin sign-in code",

    text: `
Business Nuggets Admin Verification

Your verification code is:

${code}

This code expires in ${expiresInMinutes} minutes and can only be used for this sign-in attempt.

If you did not attempt to sign in to the Business Nuggets Admin Console, you can ignore this email.
    `.trim(),

    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; line-height: 1.6; color: #171717;">
        <h2>Business Nuggets Admin Verification</h2>
        <p>Use this verification code to finish signing in:</p>
        <div style="font-size: 32px; font-weight: 700; letter-spacing: 8px; margin: 24px 0;">
          ${code}
        </div>
        <p>This code expires in ${expiresInMinutes} minutes and can only be used for this sign-in attempt.</p>
        <p>If you did not attempt to sign in to the Business Nuggets Admin Console, you can ignore this email.</p>
      </div>
    `.trim(),
  };
}

export function twoFactorEnabledEmailTemplate() {
  return {
    subject:
      "Admin email verification enabled",

    text: `
Email verification has been enabled for your Business Nuggets administrator account.

When admin two-factor verification is required, a one-time sign-in code will be sent to your email address.

If you did not make this change, contact support immediately.
    `.trim(),

    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; line-height: 1.6; color: #171717;">
        <h2>Admin email verification enabled</h2>
        <p>Email verification has been enabled for your Business Nuggets administrator account.</p>
        <p>When admin two-factor verification is required, a one-time sign-in code will be sent to your email address.</p>
        <p>If you did not make this change, contact support immediately.</p>
      </div>
    `.trim(),
  };
}

export function securityAlertEmailTemplate(
  message: string,
) {
  return {
    subject:
      "Business Nuggets security alert",

    text: `
Security alert

${message}

If this activity was not performed by you, secure your account immediately.
    `.trim(),

    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; line-height: 1.6; color: #171717;">
        <h2>Security alert</h2>
        <p>${message}</p>
        <p>If this activity was not performed by you, secure your account immediately.</p>
      </div>
    `.trim(),
  };
}

export function adminInviteEmailTemplate(
  name: string,
  loginUrl: string,
) {
  const adminLoginUrl =
    /\/admin\/login\/?$/i.test(
      loginUrl,
    )
      ? loginUrl
      : loginUrl.replace(
          /\/login\/?$/i,
          "/admin/login",
        );

  return {
    subject:
      "You've been invited to Business Nuggets Admin",

    text: `
Hi ${name},

You have been invited to join the Business Nuggets administration team.

Sign in here:
${adminLoginUrl}

If admin email verification is required, a 6-digit verification code will be sent to your email during sign-in.
    `.trim(),

    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; line-height: 1.6; color: #171717;">
        <h2>Business Nuggets Admin Invitation</h2>
        <p>Hi ${name},</p>
        <p>You have been invited to join the Business Nuggets administration team.</p>
        <p>
          <a href="${adminLoginUrl}" style="display:inline-block;padding:12px 18px;background:#E28906;color:#080808;text-decoration:none;font-weight:700;border-radius:6px;">
            Open Admin Sign In
          </a>
        </p>
        <p>If admin email verification is required, a 6-digit verification code will be sent to your email during sign-in.</p>
      </div>
    `.trim(),
  };
}

export function smtpTestEmailTemplate() {
  return {
    subject:
      "Business Nuggets email test successful",

    text: `
Business Nuggets email delivery is working correctly.

This test confirms that the deployed backend can connect to the configured SMTP provider and send email.
    `.trim(),

    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; line-height: 1.6; color: #171717;">
        <h2>Email delivery is working</h2>
        <p>Business Nuggets successfully sent this message through the configured SMTP provider.</p>
      </div>
    `.trim(),
  };
}

/* =========================================================
   PAYMENTS AND RENEWALS
========================================================= */

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);

const wrap = (heading: string, paragraphs: string[]) => `
      <div style="font-family: Arial, Helvetica, sans-serif; line-height: 1.6; color: #171717;">
        <h2>${escapeHtml(heading)}</h2>
        ${paragraphs.map((paragraph) => `<p>${paragraph}</p>`).join("\n        ")}
      </div>
    `.trim();

export type ReceiptDetails = {
  name: string;
  /** What was bought, e.g. "Premium Annual (12 months)" or "Top-up: 5 Nugget credits". */
  item: string;
  amount: string;
  reference: string;
  paidOn: string;
  /** One line on what the member now has, e.g. "Your plan is active until 31 December 2027." */
  outcome: string;
  /** Present when the plan will renew by itself. */
  autoRenewLine?: string;
};

export function paymentReceiptEmailTemplate(details: ReceiptDetails) {
  const lines = [
    `Hello ${details.name},`,
    `We received your payment. This email is your receipt.`,
    `Item: ${details.item}`,
    `Amount: ${details.amount}`,
    `Date: ${details.paidOn}`,
    `Reference: ${details.reference}`,
    details.outcome,
    ...(details.autoRenewLine ? [details.autoRenewLine] : []),
    `Keep this email for your records. If anything here looks wrong, contact support.`,
  ];

  return {
    subject: `Your Business Nuggets receipt (${details.amount})`,
    text: lines.join("\n\n"),
    html: wrap("Payment received", [
      `Hello ${escapeHtml(details.name)},`,
      "We received your payment. This email is your receipt.",
      [
        `<strong>Item:</strong> ${escapeHtml(details.item)}`,
        `<strong>Amount:</strong> ${escapeHtml(details.amount)}`,
        `<strong>Date:</strong> ${escapeHtml(details.paidOn)}`,
        `<strong>Reference:</strong> ${escapeHtml(details.reference)}`,
      ].join("<br>"),
      escapeHtml(details.outcome),
      ...(details.autoRenewLine ? [escapeHtml(details.autoRenewLine)] : []),
      "Keep this email for your records. If anything here looks wrong, contact support.",
    ]),
  };
}

export type RenewalNotice = {
  name: string;
  planName: string;
  /** "31 December 2027" */
  endsOn: string;
  renewUrl: string;
};

/** Seven days and one day before a plan ends, for members who renew by hand. */
export function renewalReminderEmailTemplate(notice: RenewalNotice, daysLeft: 7 | 1) {
  const when = daysLeft === 1 ? "tomorrow" : "in 7 days";
  const lines = [
    `Hello ${notice.name},`,
    `Your ${notice.planName} plan ends ${when}, on ${notice.endsOn}.`,
    `Renew before then to keep opening new Nuggets each month. Everything you have already opened stays available while your plan is active, and unused Top-up credits carry over when you renew.`,
    `Renew here: ${notice.renewUrl}`,
  ];
  return {
    subject: `Your Business Nuggets plan ends ${when}`,
    text: lines.join("\n\n"),
    html: wrap(`Your plan ends ${when}`, [
      `Hello ${escapeHtml(notice.name)},`,
      `Your ${escapeHtml(notice.planName)} plan ends ${when}, on <strong>${escapeHtml(notice.endsOn)}</strong>.`,
      "Renew before then to keep opening new Nuggets each month. Everything you have already opened stays available while your plan is active, and unused Top-up credits carry over when you renew.",
      `<a href="${escapeHtml(notice.renewUrl)}">Renew your plan</a>`,
    ]),
  };
}

/** The day a plan ends: the three-day grace has started. */
export function planEndedEmailTemplate(notice: RenewalNotice & { graceEndsOn: string }) {
  const lines = [
    `Hello ${notice.name},`,
    `Your ${notice.planName} plan ended on ${notice.endsOn}.`,
    `Until ${notice.graceEndsOn} you can still reread the Nuggets you have already opened. After that your account goes back to the Free plan.`,
    `Renew here to carry on where you left off: ${notice.renewUrl}`,
  ];
  return {
    subject: "Your Business Nuggets plan has ended",
    text: lines.join("\n\n"),
    html: wrap("Your plan has ended", [
      `Hello ${escapeHtml(notice.name)},`,
      `Your ${escapeHtml(notice.planName)} plan ended on <strong>${escapeHtml(notice.endsOn)}</strong>.`,
      `Until <strong>${escapeHtml(notice.graceEndsOn)}</strong> you can still reread the Nuggets you have already opened. After that your account goes back to the Free plan.`,
      `<a href="${escapeHtml(notice.renewUrl)}">Renew your plan</a>`,
    ]),
  };
}

/** Seven days before an automatic renewal: what will be charged, to which card, and how to stop it. */
export function autoRenewNoticeEmailTemplate(notice: RenewalNotice & { amount: string; cardLabel: string; manageUrl: string }) {
  const lines = [
    `Hello ${notice.name},`,
    `Your ${notice.planName} plan renews automatically on ${notice.endsOn}.`,
    `We will charge ${notice.amount} to ${notice.cardLabel} the day before.`,
    `You do not need to do anything. To stop automatic renewal, turn it off here before then: ${notice.manageUrl}`,
  ];
  return {
    subject: `Your Business Nuggets plan renews on ${notice.endsOn}`,
    text: lines.join("\n\n"),
    html: wrap("Your plan renews soon", [
      `Hello ${escapeHtml(notice.name)},`,
      `Your ${escapeHtml(notice.planName)} plan renews automatically on <strong>${escapeHtml(notice.endsOn)}</strong>.`,
      `We will charge <strong>${escapeHtml(notice.amount)}</strong> to ${escapeHtml(notice.cardLabel)} the day before.`,
      `You do not need to do anything. To stop automatic renewal, <a href="${escapeHtml(notice.manageUrl)}">turn it off</a> before then.`,
    ]),
  };
}

/** An automatic renewal that did not go through. */
export function autoRenewFailedEmailTemplate(notice: RenewalNotice & { cardLabel: string }) {
  const lines = [
    `Hello ${notice.name},`,
    `We could not renew your ${notice.planName} plan automatically: the charge to ${notice.cardLabel} did not go through. You have not been charged.`,
    `Your plan ends on ${notice.endsOn}. To keep it, renew here: ${notice.renewUrl}`,
    `We will not try the card again.`,
  ];
  return {
    subject: "We could not renew your Business Nuggets plan",
    text: lines.join("\n\n"),
    html: wrap("Automatic renewal did not go through", [
      `Hello ${escapeHtml(notice.name)},`,
      `We could not renew your ${escapeHtml(notice.planName)} plan automatically: the charge to ${escapeHtml(notice.cardLabel)} did not go through. <strong>You have not been charged.</strong>`,
      `Your plan ends on <strong>${escapeHtml(notice.endsOn)}</strong>. To keep it, <a href="${escapeHtml(notice.renewUrl)}">renew here</a>.`,
      "We will not try the card again.",
    ]),
  };
}
