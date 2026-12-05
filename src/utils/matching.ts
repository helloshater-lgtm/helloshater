/**
 * Matching service helpers («نوفّرلك المعلم المناسب»): option lists, labels,
 * WhatsApp links and the global «open the request form» event.
 */
import { SHATIR_CONFIG } from '../config/shatirConfig';
import { toArabicDigits } from './formatters';

export type MatchTrack = 'school' | 'quran';
export type MatchFormat = 'private' | 'group' | 'any';
export type MatchGender = 'male' | 'female' | '';
export type MatchPeriod = 'morning' | 'afternoon' | 'evening';

export const STAGE_OPTIONS = [
  { id: 'elementary', label: 'ابتدائي' },
  { id: 'preparatory', label: 'إعدادي' },
  { id: 'secondary', label: 'ثانوي' },
];

export const SUBJECT_OPTIONS = [
  { id: 'math', label: 'رياضيات' },
  { id: 'arabic', label: 'لغة عربية' },
  { id: 'english', label: 'إنجليزي' },
  { id: 'science', label: 'علوم' },
  { id: 'social', label: 'دراسات' },
  { id: 'physics', label: 'فيزياء' },
  { id: 'chemistry', label: 'كيمياء' },
  { id: 'biology', label: 'أحياء' },
  { id: 'math_en', label: 'Math (لغات)' },
  { id: 'science_en', label: 'Science (لغات)' },
];

export const QURAN_LEVEL_OPTIONS = [
  { id: 'noor_bayan', label: 'تأسيس ونور البيان' },
  { id: 'hifz_tilawa', label: 'حفظ ومراجعة' },
  { id: 'tajweed_rules', label: 'تجويد' },
  { id: 'khatt_imlaa', label: 'خط وإملاء' },
];

export const QURAN_AGE_OPTIONS = [
  { id: 'age_4_7', label: '٤–٧ سنين' },
  { id: 'age_8_12', label: '٨–١٢ سنة' },
  { id: 'age_13_18', label: '١٣–١٨ سنة' },
];

export const BUDGET_OPTIONS = [
  { value: '80', label: 'أقل من ١٠٠ ج للحصة' },
  { value: '125', label: '١٠٠–١٥٠ ج للحصة' },
  { value: '175', label: '١٥٠–٢٠٠ ج للحصة' },
  { value: '250', label: 'أكتر من ٢٠٠ ج' },
];

export const FORMAT_OPTIONS: Array<{ value: MatchFormat; label: string; hint: string }> = [
  { value: 'private', label: 'حصص فردي', hint: 'المعلم لابنك لوحده' },
  { value: 'group', label: 'مجموعة صغيرة', hint: 'لحد ٧ طلاب — أوفر' },
  { value: 'any', label: 'مش فارقة', hint: 'رشّحولي الأنسب' },
];

export const DAY_OPTIONS = [
  { id: 'sat', label: 'السبت' },
  { id: 'sun', label: 'الأحد' },
  { id: 'mon', label: 'الاتنين' },
  { id: 'tue', label: 'التلات' },
  { id: 'wed', label: 'الأربع' },
  { id: 'thu', label: 'الخميس' },
  { id: 'fri', label: 'الجمعة' },
];

export const PERIOD_OPTIONS: Array<{ id: MatchPeriod; label: string }> = [
  { id: 'morning', label: 'الصبح' },
  { id: 'afternoon', label: 'بعد الضهر' },
  { id: 'evening', label: 'بالليل' },
];

export const GENDER_OPTIONS: Array<{ value: MatchGender; label: string }> = [
  { value: '', label: 'مش فارقة' },
  { value: 'female', label: 'معلمة' },
  { value: 'male', label: 'معلم' },
];

export const LEAD_STATUS_LABELS: Record<string, string> = {
  new: 'جديد',
  contacted: 'اتكلمنا معاه',
  matched: 'رشّحنا معلمين',
  trial: 'حصة تجريبية',
  subscribed: 'اشترك',
  lost: 'مكمّلش',
};
export const LEAD_STATUS_ORDER = ['new', 'contacted', 'matched', 'trial', 'subscribed', 'lost'];

export const CHANNEL_LABELS: Record<string, string> = {
  website: 'الموقع',
  whatsapp: 'واتساب',
  messenger: 'ماسنجر',
  phone: 'تليفون',
  booking: 'حجز أونلاين',
  other: 'أخرى',
};

const labelOf = (list: Array<{ id?: string; value?: string; label: string }>, key: string | null | undefined) =>
  list.find((o) => (o.id ?? o.value) === key)?.label || '';

export const subjectLabel = (id?: string | null) => labelOf(SUBJECT_OPTIONS, id);
export const stageLabel = (id?: string | null) => labelOf(STAGE_OPTIONS, id);
export const quranLevelLabel = (id?: string | null) => labelOf(QURAN_LEVEL_OPTIONS, id);
export const quranAgeLabel = (id?: string | null) => labelOf(QURAN_AGE_OPTIONS, id);
export const budgetLabel = (v?: string | null) => labelOf(BUDGET_OPTIONS, v);
export const formatLabel = (v?: string | null) => labelOf(FORMAT_OPTIONS, v);
export const periodLabel = (v?: string | null) => labelOf(PERIOD_OPTIONS, v);
export const genderLabel = (v?: string | null) => (v ? labelOf(GENDER_OPTIONS, v) : '');
export const dayLabels = (days: string[]) => days.map((d) => labelOf(DAY_OPTIONS, d)).filter(Boolean).join('، ');

export interface MatchRequestSummary {
  track: MatchTrack;
  stageId?: string;
  subjectId?: string;
  quranLevelId?: string;
  quranAgeGroupId?: string;
  childAge?: string;
  format: MatchFormat;
  budget?: string;
  days: string[];
  period?: string;
  tutorGender?: MatchGender;
  notes?: string;
  tutorName?: string;
  referenceCode?: string | null;
}

/** Lines describing a request, used in the WhatsApp message and the admin board. */
export function describeMatchRequest(s: MatchRequestSummary): string[] {
  const lines: string[] = [];
  if (s.track === 'quran') {
    lines.push(`القسم: قرآن كريم${s.quranLevelId ? ` — ${quranLevelLabel(s.quranLevelId)}` : ''}`);
    if (s.quranAgeGroupId) lines.push(`السن: ${quranAgeLabel(s.quranAgeGroupId)}`);
  } else {
    const what = [subjectLabel(s.subjectId), stageLabel(s.stageId)].filter(Boolean).join(' — ');
    lines.push(`القسم: مناهج${what ? ` — ${what}` : ''}`);
  }
  if (s.childAge) lines.push(`سن الطالب: ${toArabicDigits(s.childAge)}`);
  lines.push(`نوع الحصص: ${formatLabel(s.format)}`);
  if (s.budget) lines.push(`الميزانية: ${budgetLabel(s.budget) || s.budget}`);
  const when = [dayLabels(s.days), periodLabel(s.period)].filter(Boolean).join(' — ');
  if (when) lines.push(`المواعيد المناسبة: ${when}`);
  if (s.tutorGender) lines.push(`أفضّل: ${genderLabel(s.tutorGender)}`);
  if (s.notes?.trim()) lines.push(`ملاحظات: ${s.notes.trim()}`);
  return lines;
}

export function buildWhatsAppUrl(text: string, number: string = SHATIR_CONFIG.adminWhatsAppNumber): string {
  return `https://wa.me/${String(number || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(text)}`;
}

export function buildMatchWhatsAppText(s: MatchRequestSummary): string {
  const head = s.tutorName
    ? `السلام عليكم، مهتم بـ ${s.tutorName} على شاطر كلاسيز وعايز أعرف المواعيد والسعر.`
    : 'السلام عليكم، عايز ترشيح معلم مناسب لابني من شاطر كلاسيز.';
  const ref = s.referenceCode ? [`رقم الطلب: ${s.referenceCode}`] : [];
  return [head, '', ...describeMatchRequest(s), ...ref].join('\n');
}

/** WhatsApp text for asking about one tutor directly (no form). */
export function buildTutorInquiryText(tutorName: string, section?: string): string {
  return `السلام عليكم، مهتم بـ ${tutorName}${section ? ` (${section})` : ''} على شاطر كلاسيز. ممكن أعرف المواعيد المتاحة والسعر؟`;
}

// ---------------------------------------------------------------------------
// Global opener: any component can open the request form.
// ---------------------------------------------------------------------------
export const OPEN_MATCH_EVENT = 'shatir:open-match-request';

export interface MatchPrefill {
  track?: MatchTrack;
  tutorId?: string;
  tutorName?: string;
  source?: string;
}

export function openMatchRequest(prefill: MatchPrefill = {}): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<MatchPrefill>(OPEN_MATCH_EVENT, { detail: prefill }));
}

/** Weekly availability helpers for the internal tutor profile. */
export type WeeklyAvailability = Record<string, MatchPeriod[]>;

export function toggleAvailability(av: WeeklyAvailability, day: string, period: MatchPeriod): WeeklyAvailability {
  const cur = new Set(av[day] || []);
  if (cur.has(period)) cur.delete(period);
  else cur.add(period);
  const next = { ...av };
  if (cur.size) next[day] = PERIOD_OPTIONS.map((p) => p.id).filter((p) => cur.has(p));
  else delete next[day];
  return next;
}

export function summarizeAvailability(av: WeeklyAvailability | null | undefined): string {
  if (!av) return '';
  return DAY_OPTIONS.filter((d) => av[d.id]?.length)
    .map((d) => `${d.label} (${av[d.id].map((p) => periodLabel(p)).join('/')})`)
    .join('، ');
}

/** Whole months as YYYY-MM-01 strings, newest first. */
export function recentMonths(count = 6, from = new Date()): Array<{ value: string; label: string }> {
  const out: Array<{ value: string; label: string }> = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() - i, 1));
    const value = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    out.push({ value, label });
  }
  return out;
}

export const formatMoney = (n: number | null | undefined) => `${toArabicDigits(Number(n || 0).toLocaleString('en-US'))} ج`;

/** International WhatsApp number from a country code (+20) and a local/intl phone. */
export function toWhatsAppNumber(countryCode: string | null | undefined, phone: string | null | undefined): string {
  const cc = String(countryCode || '+20').replace(/[^0-9]/g, '') || '20';
  let p = String(phone || '').replace(/[^0-9]/g, '');
  if (p.startsWith('00')) p = p.slice(2);
  if (p.startsWith(cc) && p.length > cc.length + 8) p = p.slice(cc.length);
  return cc + p.replace(/^0+/, '');
}
