/** Trial request helpers: age validation, WhatsApp texts (tutor never gets the parent's phone), hold label. */
import assert from 'node:assert/strict';
import {
  buildTrialRequestWhatsAppText,
  buildTutorTrialNoticeText,
  childAgeError,
  holdRemainingLabel,
  TRIAL_GOALS,
} from '../src/utils/trialRequest';
import { cleanDetails } from '../src/services/trialRequestService';

assert.equal(childAgeError('7'), null);
assert.equal(childAgeError('٧'), null, 'Arabic digits accepted');
assert.match(childAgeError('') || '', /اكتب سن/);
assert.match(childAgeError('2') || '', /بين/);
assert.match(childAgeError('ابني') || '', /بالأرقام/);

const parent = buildTrialRequestWhatsAppText({ code: 'P-ABC1234', tutorName: 'أ. منى', childName: 'يوسف', childAge: '7', timeText: 'السبت ٥ م', what: 'حفظ ومراجعة' });
assert.ok(parent.includes('P-ABC1234'));
assert.ok(parent.includes('يوسف — ٧ سنين'));
assert.ok(parent.includes('المعاد: السبت ٥ م'));

const tutor = buildTutorTrialNoticeText({ tutorName: 'أ. منى', timeText: 'السبت ٥ م', childName: 'يوسف', childAge: 7, goal: 'حفظ جزء عم', notes: 'خجول' });
assert.ok(tutor.includes('الطالب: يوسف — ٧ سنين'));
assert.ok(tutor.includes('الهدف: حفظ جزء عم'));
assert.ok(!/\+?\d{8,}/.test(tutor), 'no phone numbers in the tutor message');

const now = Date.parse('2026-12-06T10:00:00Z');
assert.equal(holdRemainingLabel(null, now), '');
assert.equal(holdRemainingLabel('2026-12-06T09:00:00Z', now), 'الحجز المبدئي خلص');
assert.equal(holdRemainingLabel('2026-12-07T08:30:00Z', now), 'محجوز مبدئيًا · فاضل ٢٢ س ٣٠ د');
assert.equal(holdRemainingLabel('2026-12-06T10:20:00Z', now), 'محجوز مبدئيًا · فاضل ٢٠ دقيقة');

assert.deepEqual(cleanDetails({ a: ' x ', b: '', c: undefined }), { a: 'x' });
assert.equal(TRIAL_GOALS.quran.length, 4);
console.log('trialRequest ok');
