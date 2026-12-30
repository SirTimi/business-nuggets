/*
  Turns the two settings in Admin > Settings > General ("Timezone" and
  "Daily Publish Time") into real moments in time.

  The timezone setting is free text and has held values such as
  "WAT (UTC+1)". Any of these forms is understood:
    - a region name:     Africa/Lagos, Europe/London (follows daylight saving)
    - an offset:         UTC+1, GMT+01:00, UTC-5, (UTC+5:30)
    - a short name:      WAT, CAT, EAT, GMT, UTC
  Anything else is treated as Lagos time (UTC+1), the site's home timezone.
*/

const DEFAULT_OFFSET_MINUTES = 60;

const SHORT_NAMES: Record<string, number> = {
  UTC: 0,
  GMT: 0,
  WAT: 60,
  CET: 60,
  CAT: 120,
  SAST: 120,
  EAT: 180,
};

function regionOffsetMinutes(region: string, at: Date): number | null {
  if (!/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+$/.test(region)) return null;

  try {
    const zoneName = new Intl.DateTimeFormat("en-US", {
      timeZone: region,
      timeZoneName: "longOffset",
    })
      .formatToParts(at)
      .find((part) => part.type === "timeZoneName")?.value;

    return offsetFromText(zoneName ?? "");
  } catch {
    return null;
  }
}

function offsetFromText(text: string): number | null {
  const match = /(?:UTC|GMT)\s*(?:([+\-\u2212])\s*(\d{1,2})(?::?(\d{2}))?)?/i.exec(text);
  if (!match) return null;
  if (!match[1]) return /(?:UTC|GMT)(?![A-Za-z])/i.test(text) ? 0 : null;

  const hours = Number(match[2]);
  const minutes = Number(match[3] ?? 0);
  if (hours > 14 || minutes > 59) return null;

  return (match[1] === "+" ? 1 : -1) * (hours * 60 + minutes);
}

/** Minutes ahead of UTC for the timezone setting, at the given moment. */
export function utcOffsetMinutes(timezone: string | null | undefined, at: Date = new Date()): number {
  const text = (timezone ?? "").trim();
  if (!text) return DEFAULT_OFFSET_MINUTES;

  const region = regionOffsetMinutes(text.split(/\s+/)[0], at);
  if (region !== null) return region;

  // "WAT (UTC+1)": an explicit offset wins over the short name beside it.
  // An offset that makes no sense (UTC+99) falls back to Lagos time.
  if (/(?:UTC|GMT)\s*[+\-\u2212]/i.test(text)) {
    return offsetFromText(text) ?? DEFAULT_OFFSET_MINUTES;
  }

  const shortName = /\b[A-Z]{3,4}\b/.exec(text.toUpperCase())?.[0];
  if (shortName && shortName in SHORT_NAMES) return SHORT_NAMES[shortName];

  return DEFAULT_OFFSET_MINUTES;
}

function parseTime(time: string | null | undefined): { hours: number; minutes: number } {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec((time ?? "").trim());
  return match ? { hours: Number(match[1]), minutes: Number(match[2]) } : { hours: 6, minutes: 0 };
}

/** The calendar day (YYYY-MM-DD) a moment falls on in the site's timezone. */
export function localDayKey(at: Date, timezone: string | null | undefined): string {
  return new Date(at.getTime() + utcOffsetMinutes(timezone, at) * 60_000).toISOString().slice(0, 10);
}

/**
 * The publish moment on each of the next `days` calendar days, counted in the
 * site's timezone and starting tomorrow.
 */
export function upcomingPublishTimes(
  now: Date,
  days: number,
  time: string | null | undefined,
  timezone: string | null | undefined,
): Array<{ day: string; at: Date }> {
  const { hours, minutes } = parseTime(time);
  const [year, month, date] = localDayKey(now, timezone).split("-").map(Number);
  const result: Array<{ day: string; at: Date }> = [];

  for (let offset = 1; offset <= days; offset += 1) {
    // Wall-clock time on that day, then shifted back to UTC. The shift is
    // worked out for that day, so a region with daylight saving stays right.
    const wallClock = Date.UTC(year, month - 1, date + offset, hours, minutes);
    let at = new Date(wallClock - utcOffsetMinutes(timezone, new Date(wallClock)) * 60_000);

    // On the day the clocks change, the first answer can sit on the wrong
    // side of the change. Asking again at that moment settles it. (A time
    // the clocks skip over, such as 02:30 on a spring-forward night, lands
    // an hour later.)
    const settled = new Date(wallClock - utcOffsetMinutes(timezone, at) * 60_000);
    if (settled.getTime() !== at.getTime()) at = settled;

    result.push({ day: new Date(wallClock).toISOString().slice(0, 10), at });
  }

  return result;
}
