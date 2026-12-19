/** Clock and day formatting shared by the chat screens (mirrors the app). */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function yesterdayOf(now: Date): Date {
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  return y;
}

/** "1:15 PM". */
export function formatClockTime(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** "24 Oct" / "24 Oct 2025" (year only when it is not this one). */
export function formatShortDate(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  const day = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === new Date().getFullYear() ? day : `${day} ${d.getFullYear()}`;
}

/** Inbox style: the time today, "Yesterday", a weekday this week, else a date. */
export function formatConversationTimestamp(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (sameDay(d, now)) return formatClockTime(d);
  if (sameDay(d, yesterdayOf(now))) return 'Yesterday';
  if (now.getTime() - d.getTime() < 7 * 24 * 3600 * 1000) return WEEKDAYS[d.getDay()];
  return formatShortDate(d);
}

/** "today at 1:15 PM" / "yesterday at 11:30 PM" / "24 Oct"; callers add "Last seen ". */
export function formatLastSeenLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (sameDay(d, now)) return `today at ${formatClockTime(d)}`;
  if (sameDay(d, yesterdayOf(now))) return `yesterday at ${formatClockTime(d)}`;
  return formatShortDate(d);
}

/** The divider between days in a thread: "Today", "Yesterday" or a date. */
export function formatDayHeader(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (sameDay(d, now)) return 'Today';
  if (sameDay(d, yesterdayOf(now))) return 'Yesterday';
  return `${WEEKDAYS[d.getDay()]}, ${formatShortDate(d)}`;
}

export function isSameDay(a: string, b: string): boolean {
  return sameDay(new Date(a), new Date(b));
}

/** 0:07 / 1:32 for a voice clip. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
