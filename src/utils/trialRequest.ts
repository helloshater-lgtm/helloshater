/** Trial request without an account (migration 032): options, validation and message texts. */
import { toArabicDigits } from './formatters';

export type TrialRequestTrack = 'school' | 'quran';

export const TRIAL_GOALS: Record<TrialRequestTrack, string[]> = {
  quran: ['تأسيس وقراءة صحيحة', 'حفظ أجزاء جديدة', 'مراجعة وتثبيت الحفظ', 'تجويد وأحكام'],
  school: ['تأسيس من الأول', 'متابعة ومذاكرة أسبوعية', 'تقوية في نقطة ضعف', 'مراجعة قبل الامتحانات'],
};

const toLatinDigits = (s: string) =>
  String(s || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

/** Arabic error for the child's age field, or null when valid (3–25). */
export function childAgeError(raw: string): string | null {
  const v = toLatinDigits(raw).trim();
  if (!v) return 'اكتب سن الطالب.';
  if (!/^\d{1,2}$/.test(v)) return 'اكتب سن الطالب بالأرقام.';
  const n = Number(v);
  if (n < 3 || n > 25) return 'سن الطالب لازم يكون بين ٣ و ٢٥ سنة.';
  return null;
}

/** Parent → team WhatsApp message after sending the request. */
export function buildTrialRequestWhatsAppText(p: {
  code: string;
  tutorName: string;
  childName?: string;
  childAge?: string;
  timeText?: string;
  what?: string;
}): string {
  const lines = [
    `السلام عليكم، بعت طلب حصة تجريبية مع ${p.tutorName} على شاطر كلاسيز.`,
    `رقم الطلب: ${p.code}`,
  ];
  const child = [p.childName?.trim(), p.childAge?.trim() ? `${toArabicDigits(toLatinDigits(p.childAge.trim()))} سنين` : '']
    .filter(Boolean)
    .join(' — ');
  if (child) lines.push(`الطالب: ${child}`);
  if (p.what?.trim()) lines.push(`المطلوب: ${p.what.trim()}`);
  if (p.timeText?.trim()) lines.push(`المعاد: ${p.timeText.trim()}`);
  return lines.join('\n');
}

/** Team → tutor WhatsApp message once the trial is confirmed (no parent phone). */
export function buildTutorTrialNoticeText(p: {
  tutorName: string;
  timeText: string;
  childName?: string;
  childAge?: number | string | null;
  what?: string;
  goal?: string;
  notes?: string;
}): string {
  const lines = [`أهلًا ${p.tutorName}، ده فريق شاطر كلاسيز 🌿`, `اتأكدت معاك حصة تجريبية (٢٠ دقيقة): ${p.timeText}`];
  const child = [p.childName, p.childAge ? `${toArabicDigits(String(p.childAge))} سنين` : ''].filter(Boolean).join(' — ');
  if (child) lines.push(`الطالب: ${child}`);
  if (p.what) lines.push(`المطلوب: ${p.what}`);
  if (p.goal) lines.push(`الهدف: ${p.goal}`);
  if (p.notes) lines.push(`ملاحظات ولي الأمر: ${p.notes}`);
  lines.push('', 'من فضلك حط رابط الحصة (Google Meet أو Zoom) من صفحة «تجاربي» في حسابك قبل المعاد.');
  return lines.join('\n');
}

/** «اتحجز لحد …» label for the hold countdown. */
export function holdRemainingLabel(heldUntil: string | null | undefined, now = Date.now()): string {
  if (!heldUntil) return '';
  const ms = new Date(heldUntil).getTime() - now;
  if (!(ms > 0)) return 'الحجز المبدئي خلص';
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `محجوز مبدئيًا · فاضل ${toArabicDigits(h)} س ${toArabicDigits(m)} د` : `محجوز مبدئيًا · فاضل ${toArabicDigits(m)} دقيقة`;
}
