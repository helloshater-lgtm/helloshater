/** Matching helpers: WhatsApp numbers/text, availability, months. */
import assert from 'node:assert/strict';
import {
  buildMatchWhatsAppText,
  buildWhatsAppUrl,
  describeMatchRequest,
  recentMonths,
  summarizeAvailability,
  toggleAvailability,
  toWhatsAppNumber,
} from '../src/utils/matching';
import { formatPublicSessionPrice } from '../src/utils/formatters';

assert.equal(toWhatsAppNumber('+20', '01011111111'), '201011111111');
assert.equal(toWhatsAppNumber('+20', '+2001011111111'), '201011111111');
assert.equal(toWhatsAppNumber('', '+201011111111'), '201011111111');
assert.equal(toWhatsAppNumber('+966', '0501234567'), '966501234567');
assert.equal(toWhatsAppNumber('+20', '00201011111111'), '201011111111');

const lines = describeMatchRequest({ track: 'quran', quranLevelId: 'hifz_tilawa', quranAgeGroupId: 'age_4_7', format: 'group',
  budget: '80', days: ['sat', 'tue'], period: 'evening', tutorGender: 'female', notes: ' ضعيف ' });
assert.deepEqual(lines, [
  'القسم: قرآن كريم — حفظ ومراجعة', 'السن: ٤–٧ سنين', 'نوع الحصص: مجموعة صغيرة', 'الميزانية: أقل من ١٠٠ ج للحصة',
  'المواعيد المناسبة: السبت، التلات — بالليل', 'أفضّل: معلمة', 'ملاحظات: ضعيف',
]);
const text = buildMatchWhatsAppText({ track: 'school', subjectId: 'math', stageId: 'elementary', format: 'any', days: [], referenceCode: 'P-1' });
assert.match(text, /رياضيات — ابتدائي/);
assert.match(text, /رقم الطلب: P-1/);
assert.match(buildWhatsAppUrl('hi', '+20 100'), /^https:\/\/wa\.me\/20100\?text=hi$/);

let av = toggleAvailability({}, 'sat', 'evening');
av = toggleAvailability(av, 'sat', 'morning');
assert.deepEqual(av, { sat: ['morning', 'evening'] });
assert.equal(summarizeAvailability(av), 'السبت (الصبح/بالليل)');
assert.deepEqual(toggleAvailability(toggleAvailability(av, 'sat', 'morning'), 'sat', 'evening'), {});

const months = recentMonths(3, new Date(Date.UTC(2026, 0, 15)));
assert.deepEqual(months.map((m) => m.value), ['2026-01-01', '2025-12-01', '2025-11-01']);

const p = formatPublicSessionPrice({ minPrice: 150, durationMinutes: 50 });
assert.equal(p.priceText, 'حسب ميزانيتك');
assert.ok(!p.combinedText.includes('١٥٠'));
console.log('matching ok');
