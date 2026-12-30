import { ValidationPipe } from "@nestjs/common";

import { defaultAccountSettings, mergeAccountSettings, readAccountSettings } from "./account-settings";
import { UpdateAccountSettingsDto } from "./dto/update-account-settings.dto";

describe("account settings", () => {
  it("starts from the account page's defaults", () => {
    expect(readAccountSettings(null)).toEqual(defaultAccountSettings());
    expect(readAccountSettings("")).toEqual(defaultAccountSettings());
    expect(defaultAccountSettings().notifications.followedTopics).toEqual({ email: false, inApp: true });
  });

  it("a partial update changes only what was sent", () => {
    const next = mergeAccountSettings(defaultAccountSettings(), { playback: { audioSpeed: "1.5x" }, notifications: { dailyNugget: { email: false } } });
    expect(next.playback).toEqual({ audioSpeed: "1.5x", autoplay: true });
    expect(next.notifications.dailyNugget).toEqual({ email: false, inApp: true });
    expect(next.downloads).toEqual(defaultAccountSettings().downloads);
    expect(next.notifications.accountAlerts).toEqual({ email: true, inApp: true });

    // A second partial update builds on the first.
    const later = mergeAccountSettings(next, { playback: { autoplay: false } });
    expect(later.playback).toEqual({ audioSpeed: "1.5x", autoplay: false });
    expect(later.notifications.dailyNugget.email).toBe(false);
  });

  it("ignores fields of the wrong kind and fields it does not know", () => {
    const next = mergeAccountSettings(defaultAccountSettings(), {
      playback: { audioSpeed: "9x", autoplay: "no" },
      downloads: "everything",
      notifications: { dailyNugget: { email: 0 }, somethingElse: { email: false } },
      isAdmin: true,
    });
    expect(next).toEqual(defaultAccountSettings());
    expect(next).not.toHaveProperty("isAdmin");
    expect(next.notifications).not.toHaveProperty("somethingElse");
  });

  it("reads back what was stored, and survives a damaged value", () => {
    const stored = JSON.stringify(mergeAccountSettings(defaultAccountSettings(), { downloads: { wifiOnly: false } }));
    expect(readAccountSettings(stored).downloads).toEqual({ downloadAudio: true, wifiOnly: false });
    expect(readAccountSettings("{not json")).toEqual(defaultAccountSettings());
    expect(readAccountSettings("[1,2,3]")).toEqual(defaultAccountSettings());
    expect(readAccountSettings('"text"')).toEqual(defaultAccountSettings());
    // A stored value from an older shape keeps what still makes sense.
    expect(readAccountSettings('{"playback":{"audioSpeed":"2.0x","gone":1}}').playback).toEqual({ audioSpeed: "2.0x", autoplay: true });
  });
});

describe("PATCH /users/me/settings body", () => {
  // The same pipe settings as main.ts.
  const pipe = new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true });
  const check = (body: unknown) => pipe.transform(body, { type: "body", metatype: UpdateAccountSettingsDto });

  it("accepts what the account page sends", async () => {
    await expect(check({ playback: { audioSpeed: "1.25x", autoplay: false } })).resolves.toBeDefined();
    await expect(check({ downloads: { downloadAudio: false, wifiOnly: true } })).resolves.toBeDefined();
    await expect(check({ notifications: defaultAccountSettings().notifications })).resolves.toBeDefined();
    await expect(check({})).resolves.toBeDefined();
  });

  it.each([
    ["an unknown speed", { playback: { audioSpeed: "3x" } }],
    ["a switch that is not true or false", { playback: { autoplay: "yes" } }],
    ["a nested switch that is not true or false", { notifications: { dailyNugget: { email: "no" } } }],
    ["an unknown group", { theme: { dark: true } }],
    ["an unknown field in a group", { downloads: { wifiOnly: true, path: "/etc" } }],
    ["an unknown notification kind", { notifications: { marketing: { email: true, inApp: true } } }],
  ])("refuses %s", async (_name, body) => {
    await expect(check(body)).rejects.toMatchObject({ status: 400 });
  });
});
