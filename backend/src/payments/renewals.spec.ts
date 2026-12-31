import { autoRenewFailedEmailTemplate, paymentReceiptEmailTemplate, renewalReminderEmailTemplate } from "../email/email.templates";
import { GRACE_MS } from "../subscriptions/membership-periods";
import { cardLabel, formatDay, formatMoney } from "./payment-notices.service";
import { renewalStage, stageIsNew } from "./renewals.service";

const DAY = 24 * 3600_000;
const end = Date.parse("2027-03-10T09:00:00Z");
const endIso = new Date(end).toISOString();

describe("which renewal stage a member is at", () => {
  it("nothing is due more than seven days before the end", () => {
    expect(renewalStage(end, end - 7 * DAY - 1, false)).toBeNull();
    expect(renewalStage(end, end - 30 * DAY, true)).toBeNull();
  });
  it("seven days before: the first notice, with or without auto-renew", () => {
    expect(renewalStage(end, end - 7 * DAY, false)).toBe("7d");
    expect(renewalStage(end, end - 3 * DAY, true)).toBe("7d");
  });
  it("the day before: a reminder for a manual member, the charge for an auto-renew member", () => {
    expect(renewalStage(end, end - DAY, false)).toBe("1d");
    expect(renewalStage(end, end - DAY, true)).toBe("charge");
    expect(renewalStage(end, end - DAY - 1, true)).toBe("7d");
  });
  it("from the end until the grace is over: the plan-ended notice; after that nothing", () => {
    expect(renewalStage(end, end, false)).toBe("ended");
    expect(renewalStage(end, end + GRACE_MS - 1, true)).toBe("ended");
    expect(renewalStage(end, end + GRACE_MS, false)).toBeNull();
  });
  it("a member with no readable expiry is never due", () => {
    expect(renewalStage(Number.NaN, end, false)).toBeNull();
  });
});

describe("each stage happens once per expiry date", () => {
  it("a stage already recorded, or an earlier one, is not repeated", () => {
    expect(stageIsNew(null, endIso, "7d")).toBe(true);
    expect(stageIsNew(`${endIso}|7d`, endIso, "7d")).toBe(false);
    expect(stageIsNew(`${endIso}|7d`, endIso, "1d")).toBe(true);
    expect(stageIsNew(`${endIso}|1d`, endIso, "7d")).toBe(false);
    // After a failed automatic charge, the next thing is the plan-ended notice, not a "tomorrow" reminder.
    expect(stageIsNew(`${endIso}|charge`, endIso, "1d")).toBe(false);
    expect(stageIsNew(`${endIso}|charge`, endIso, "ended")).toBe(true);
    expect(stageIsNew(`${endIso}|ended`, endIso, "ended")).toBe(false);
  });
  it("a new expiry date (the member renewed) starts the stages again", () => {
    const next = new Date(end + 30 * DAY).toISOString();
    expect(stageIsNew(`${endIso}|ended`, next, "7d")).toBe(true);
  });
});

describe("how money, dates and cards are written", () => {
  it("formats amounts in the payment's currency", () => {
    expect(formatMoney(500000, "NGN")).toMatch(/5,000/);
    expect(formatMoney(8900, "USD")).toMatch(/89/);
    expect(formatMoney(1250, "???")).toBe("??? 12.50");
  });
  it("writes dates in full", () => {
    expect(formatDay("2027-03-10T09:00:00Z")).toBe("10 March 2027");
  });
  it("labels a card by brand and last four digits, never more", () => {
    expect(cardLabel({ brand: "visa", last4: "4081", bank: "TEST BANK" })).toBe("Visa ending 4081");
    expect(cardLabel({ card_type: "MASTERCARD ", last4: "1234" })).toBe("Mastercard ending 1234");
    expect(cardLabel({})).toBe("your saved card");
    expect(cardLabel(undefined)).toBe("your saved card");
  });
});

describe("emails", () => {
  it("a receipt carries the item, amount, date, reference and what the member now has", () => {
    const email = paymentReceiptEmailTemplate({ name: "Ada", item: "Premium Annual (12 months)", amount: "₦50,000", reference: "bnb-7-1", paidOn: "10 March 2027", outcome: "Your paid access now runs until 10 March 2028." });
    for (const part of ["Ada", "Premium Annual (12 months)", "₦50,000", "bnb-7-1", "10 March 2027", "10 March 2028"]) {
      expect(email.text).toContain(part);
      expect(email.html).toContain(part);
    }
    expect(email.subject).toContain("₦50,000");
  });
  it("a member's name cannot inject markup into an email", () => {
    const email = renewalReminderEmailTemplate({ name: '<img src=x onerror="steal()">', planName: "Premium", endsOn: "10 March 2027", renewUrl: "https://businessnuggets.com.ng/membership" }, 7);
    expect(email.html).not.toContain("<img");
    expect(email.html).toContain("&lt;img");
  });
  it("a failed automatic renewal says plainly that nothing was charged", () => {
    const email = autoRenewFailedEmailTemplate({ name: "Ada", planName: "Premium Monthly", endsOn: "10 March 2027", renewUrl: "https://x/membership", cardLabel: "Visa ending 4081" });
    expect(email.text).toContain("You have not been charged");
    expect(email.text).toContain("We will not try the card again");
  });
});
