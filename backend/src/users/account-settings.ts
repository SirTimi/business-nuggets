/*
 * A member's playback, download and notification choices (the account page).
 *
 * They used to live only in the browser, so they were lost on another device
 * or when the browser was cleared, and the mobile apps could never have read
 * them. They are now kept on the account, as JSON text in User.accountSettings.
 *
 * Nothing is trusted on the way out either: whatever is stored is read field
 * by field, and anything missing or of the wrong kind falls back to the
 * default. A damaged value therefore never breaks the account page.
 */

export const AUDIO_SPEEDS = ["0.75x", "1.0x (Normal)", "1.25x", "1.5x", "2.0x"] as const;
export type AudioSpeed = (typeof AUDIO_SPEEDS)[number];

export const NOTIFICATION_KINDS = ["dailyNugget", "followedTopics", "wisdomMusicals", "accountAlerts"] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export type NotificationChoice = { email: boolean; inApp: boolean };

export type AccountSettings = {
  playback: { audioSpeed: AudioSpeed; autoplay: boolean };
  downloads: { downloadAudio: boolean; wifiOnly: boolean };
  notifications: Record<NotificationKind, NotificationChoice>;
};

/** A partial update: any group, and any field within it, may be left out. */
export type AccountSettingsPatch = {
  playback?: Partial<AccountSettings["playback"]>;
  downloads?: Partial<AccountSettings["downloads"]>;
  notifications?: Partial<Record<NotificationKind, Partial<NotificationChoice>>>;
};

/** The same defaults the account page has always started from. */
export function defaultAccountSettings(): AccountSettings {
  return {
    playback: { audioSpeed: "1.0x (Normal)", autoplay: true },
    downloads: { downloadAudio: true, wifiOnly: true },
    notifications: {
      dailyNugget: { email: true, inApp: true },
      followedTopics: { email: false, inApp: true },
      wisdomMusicals: { email: false, inApp: true },
      accountAlerts: { email: true, inApp: true },
    },
  };
}

const flag = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);
const group = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** `base` with every well-formed field of `patch` applied. Unknown fields are ignored. */
export function mergeAccountSettings(base: AccountSettings, patch: unknown): AccountSettings {
  const input = group(patch);
  const playback = group(input.playback);
  const downloads = group(input.downloads);
  const notifications = group(input.notifications);

  return {
    playback: {
      audioSpeed: AUDIO_SPEEDS.includes(playback.audioSpeed as AudioSpeed) ? (playback.audioSpeed as AudioSpeed) : base.playback.audioSpeed,
      autoplay: flag(playback.autoplay, base.playback.autoplay),
    },
    downloads: {
      downloadAudio: flag(downloads.downloadAudio, base.downloads.downloadAudio),
      wifiOnly: flag(downloads.wifiOnly, base.downloads.wifiOnly),
    },
    notifications: Object.fromEntries(
      NOTIFICATION_KINDS.map((kind) => {
        const choice = group(notifications[kind]);
        return [kind, { email: flag(choice.email, base.notifications[kind].email), inApp: flag(choice.inApp, base.notifications[kind].inApp) }];
      }),
    ) as AccountSettings["notifications"],
  };
}

/** The settings held in the stored text; the defaults when there is none or it cannot be read. */
export function readAccountSettings(stored: string | null | undefined): AccountSettings {
  if (!stored) return defaultAccountSettings();
  try {
    return mergeAccountSettings(defaultAccountSettings(), JSON.parse(stored));
  } catch {
    return defaultAccountSettings();
  }
}
