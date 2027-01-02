import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("account switches have a bounded track and anchored knob", () => {
  const page = read("app/library/account/page.tsx");
  const css = read("app/library/account/settings.module.css");
  assert.match(page, /role="switch"[\s\S]*?aria-label=\{label\}/);
  assert.equal((page.match(/<Switch\b/g) || []).length, 4);
  assert.match(css, /\.switchTrack\s*\{[\s\S]*?width: 44px;[\s\S]*?overflow: hidden;/);
  assert.match(css, /\.switchKnob\s*\{[\s\S]*?left: 2px;[\s\S]*?width: 20px;/);
  assert.match(css, /translateX\(20px\)/);
  assert.match(css, /color: #FFC46B !important/);
});
test("membership prices do not split and top-ups retain a dark surface", () => {
  const css = read("app/membership/membership.module.css");
  // The price is one unbreakable piece; only "/ month" may drop to the next line.
  assert.match(css, /\.price strong \{[^}]*white-space: nowrap;[^}]*tabular-nums/);
  const plans = read("components/PremiumCheckout.tsx");
  assert.match(plans, /<strong>\{formatMoney\(plan\.priceCents, plan\.currency\)\}<\/strong>/);
  // The balance, allowance bar and bundles sit on a dark surface inside the light section.
  const topups = read("components/TopUpBundles.tsx");
  assert.match(topups, /className=\{`bn-dark-surface bg-\[#111111\][^`]*`\}/);
  assert.match(topups, /whitespace-nowrap[^"]*tabular-nums text-white">\{formatMoney/);
});
