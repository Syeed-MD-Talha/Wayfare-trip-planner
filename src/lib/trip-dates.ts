/**
 * Decides whether the weather tool is worth offering. get_weather returns *current* conditions,
 * so it only helps when the trip starts within the next couple of weeks. Without this gate the
 * model calls it for every trip, which adds a slow extra round and shows today's weather for a
 * trip months away.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 14;

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};

const RELATIVE = /\b(today|tonight|tomorrow|this (?:week|weekend)|next (?:week|weekend)|right now)\b/i;
const ISO = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
// "Dec 20", "December 20th", "20 Dec", "20th of December"
const MONTH_DAY = /\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/gi;
const DAY_MONTH = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\b/gi;

function startOfDay(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** A month/day with no year means its next occurrence (a date already past by >1 day rolls over). */
function nextOccurrence(month: number, day: number, today: number): number | null {
  if (day < 1 || day > 31) return null;
  const year = new Date(today).getUTCFullYear();
  let t = Date.UTC(year, month, day);
  if (t < today - DAY_MS) t = Date.UTC(year + 1, month, day);
  return t;
}

function datesIn(text: string, today: number): number[] {
  const found: number[] = [];
  for (const m of text.matchAll(ISO)) {
    const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (!Number.isNaN(t)) found.push(t);
  }
  for (const m of text.matchAll(MONTH_DAY)) {
    const t = nextOccurrence(MONTHS[m[1].toLowerCase()], Number(m[2]), today);
    if (t !== null) found.push(t);
  }
  for (const m of text.matchAll(DAY_MONTH)) {
    const t = nextOccurrence(MONTHS[m[2].toLowerCase()], Number(m[1]), today);
    if (t !== null) found.push(t);
  }
  return found;
}

/** True when any of the user's messages puts the trip within the next two weeks. */
export function tripIsSoon(userTexts: string[], now: Date = new Date()): boolean {
  const today = startOfDay(now);
  return userTexts.some(
    (text) =>
      RELATIVE.test(text) ||
      datesIn(text, today).some((t) => t >= today - DAY_MS && t <= today + WINDOW_DAYS * DAY_MS),
  );
}
