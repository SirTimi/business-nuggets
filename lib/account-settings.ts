/*
 * Playback, download and notification choices on the account page.
 * They are kept on the member's account (the API's /users/me/settings); this
 * browser's old copies are moved across once and then removed.
 */

export const ACCOUNT_SETTINGS_PATH = "/api/member/proxy/users/me/settings";

export const AUDIO_SPEEDS = ["0.75x", "1.0x (Normal)", "1.25x", "1.5x", "2.0x"] as const;
export const NOTIFICATION_KINDS = ["dailyNugget", "followedTopics", "wisdomMusicals", "accountAlerts"] as const;

export type NotificationChoice = { email: boolean; inApp: boolean };
export type AccountSettings = {
  playback: { audioSpeed: string; autoplay: boolean };
  downloads: { downloadAudio: boolean; wifiOnly: boolean };
  notifications: Record<(typeof NOTIFICATION_KINDS)[number], NotificationChoice>;
};

/** Where this browser used to keep them. */
export const LOCAL_SETTINGS_KEYS = ["playbackPreferences", "downloadPreferences", "notificationPreferences"] as const;

const object = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

function stored(storage: Pick<Storage, "getItem">, key: string): Record<string, unknown> | null {
  try {
    return object(JSON.parse(storage.getItem(key) ?? "null"));
  } catch {
    return null;
  }
}

/** Is this answer from the API a full set of settings? */
export function isAccountSettings(value: unknown): value is AccountSettings {
  const settings = object(value);
  const playback = object(settings?.playback);
  const downloads = object(settings?.downloads);
  const notifications = object(settings?.notifications);
  return Boolean(
    playback && downloads && notifications &&
    typeof playback.audioSpeed === "string" && typeof playback.autoplay === "boolean" &&
    typeof downloads.downloadAudio === "boolean" && typeof downloads.wifiOnly === "boolean" &&
    NOTIFICATION_KINDS.every((kind) => typeof object(notifications[kind])?.email === "boolean" && typeof object(notifications[kind])?.inApp === "boolean"),
  );
}

/**
 * The choices this browser saved before settings moved to the account, as an
 * update the API will accept: only well-formed fields are included, so an old
 * or damaged value cannot make the whole update fail. null when there is
 * nothing to move.
 */
export function localSettingsPatch(storage: Pick<Storage, "getItem">): Record<string, unknown> | null {
  const patch: Record<string, unknown> = {};

  const playback = stored(storage, "playbackPreferences");
  if (playback) {
    const group: Record<string, unknown> = {};
    if ((AUDIO_SPEEDS as readonly unknown[]).includes(playback.audioSpeed)) group.audioSpeed = playback.audioSpeed;
    if (typeof playback.autoplay === "boolean") group.autoplay = playback.autoplay;
    if (Object.keys(group).length) patch.playback = group;
  }

  const downloads = stored(storage, "downloadPreferences");
  if (downloads) {
    const group: Record<string, unknown> = {};
    if (typeof downloads.downloadAudio === "boolean") group.downloadAudio = downloads.downloadAudio;
    if (typeof downloads.wifiOnly === "boolean") group.wifiOnly = downloads.wifiOnly;
    if (Object.keys(group).length) patch.downloads = group;
  }

  const notifications = stored(storage, "notificationPreferences");
  if (notifications) {
    const group: Record<string, unknown> = {};
    for (const kind of NOTIFICATION_KINDS) {
      const choice = object(notifications[kind]);
      if (!choice) continue;
      const tidy: Record<string, boolean> = {};
      if (typeof choice.email === "boolean") tidy.email = choice.email;
      if (typeof choice.inApp === "boolean") tidy.inApp = choice.inApp;
      if (Object.keys(tidy).length) group[kind] = tidy;
    }
    if (Object.keys(group).length) patch.notifications = group;
  }

  return Object.keys(patch).length ? patch : null;
}
