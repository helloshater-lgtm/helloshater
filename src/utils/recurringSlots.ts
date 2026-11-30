/** Weekly repetition for tutor slots (calendar dates, no timezone math). */
export const REPEAT_WEEK_OPTIONS = [0, 4, 8, 12] as const;

/** Returns `date` plus the same weekday for the next (weeks - 1) weeks. weeks <= 1 → just `date`. */
export function weeklyDates(date: string, weeks: number): string[] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || '').slice(0, 10));
  if (!m) return [];
  const n = Math.max(1, Math.min(26, Math.floor(Number(weeks) || 1)));
  const base = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return Array.from({ length: n }, (_, i) => new Date(base + i * 7 * 86400000).toISOString().slice(0, 10));
}

export function repeatLabel(weeks: number): string {
  if (!weeks) return 'مرة واحدة';
  return weeks === 4 ? 'كل أسبوع لمدة شهر' : weeks === 8 ? 'كل أسبوع لمدة شهرين' : weeks === 12 ? 'كل أسبوع لمدة ٣ شهور' : `كل أسبوع لمدة ${weeks} أسابيع`;
}
