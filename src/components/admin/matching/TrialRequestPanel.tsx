/**
 * Trial request box inside a lead card (migration 032):
 * held time + countdown, one-click confirm, change time, release/extend hold,
 * and ready WhatsApp messages for the parent and the tutor.
 */
import React, { useState } from 'react';
import { CalendarCheck2, CalendarClock, CheckCircle2, Clock, MessageCircle, Unlock, X } from 'lucide-react';
import { AdminTrialSlot, MatchingLead, MatchingService } from '../../../services/matchingService';
import { buildWhatsAppUrl, quranLevelLabel, stageLabel, subjectLabel, toWhatsAppNumber } from '../../../utils/matching';
import { buildTutorTrialNoticeText, holdRemainingLabel } from '../../../utils/trialRequest';
import { formatAdminDateTime } from '../../../utils/adminConsole';
import { inputClass, Pill, primaryButton, toolbarButton } from '../console/AdminConsoleUi';

export interface TutorContact {
  whatsapp: string | null;
  countryCode: string | null;
  honorific: string;
  name: string;
}

/** Does this lead need the trial box? */
export const isTrialLead = (l: MatchingLead) =>
  Boolean(l.trial || l.slotStartsAt || (l.requestType === 'trial' && l.tutorId));

const leadWhat = (l: MatchingLead) =>
  l.track === 'quran'
    ? quranLevelLabel(l.quranLevelId || l.details.quranLevelId) || 'قرآن'
    : [subjectLabel(l.details.subjectId), l.details.gradeLabel || stageLabel(l.details.stageId)].filter(Boolean).join(' — ');

export const TrialRequestPanel: React.FC<{
  lead: MatchingLead;
  canEdit: boolean;
  tutor?: TutorContact | null;
  onChanged: () => void;
}> = ({ lead: l, canEdit, tutor, onChanged }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [slots, setSlots] = useState<AdminTrialSlot[] | null>(null);
  const [custom, setCustom] = useState('');

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      setPicking(false);
      onChanged();
    } catch (e: any) {
      setErr(e?.message || 'حصلت مشكلة، جرّب تاني');
    } finally {
      setBusy(false);
    }
  };

  const openPicker = async () => {
    setPicking(true);
    setErr(null);
    if (!l.tutorId) return;
    try {
      setSlots(await MatchingService.tutorTrialSlots(l.tutorId, l.id));
    } catch (e: any) {
      setErr(e?.message || 'تعذر تحميل مواعيد المعلم');
      setSlots([]);
    }
  };

  const confirmed = l.trial && l.trial.status !== 'cancelled' ? l.trial : null;
  const tutorName = tutor ? `${tutor.honorific} ${tutor.name}` : l.tutorName || 'المعلم';
  const timeText = formatAdminDateTime(confirmed?.startsAt || l.slotStartsAt);

  const parentConfirmMsg = [
    `أهلًا ${l.guardianName} 👋 ده فريق شاطر كلاسيز.`,
    `اتأكدت الحصة التجريبية المجانية لـ ${l.details.childName || 'ابنك'} مع ${tutorName}:`,
    `🗓 ${timeText} (بتوقيت مصر) · ٢٠ دقيقة أونلاين`,
    '',
    'هنبعتلك رابط الحصة هنا قبل المعاد. لو حصل أي تغيير كلّمنا على طول 🌿',
  ].join('\n');
  const parentAskMsg = l.slotStartsAt
    ? `أهلًا ${l.guardianName} 👋 ده فريق شاطر كلاسيز بخصوص طلب الحصة التجريبية (${l.code}) مع ${tutorName}.\nحضرتك اخترت ${timeText}. نأكد المعاد ده؟`
    : `أهلًا ${l.guardianName} 👋 ده فريق شاطر كلاسيز بخصوص طلب الحصة التجريبية (${l.code}) مع ${tutorName}.\nقلت إن الأنسب: ${l.details.preferredTime || 'مش محدد'}. إيه أنسب يوم وساعة نحجزلك فيهم؟`;
  const tutorMsg = buildTutorTrialNoticeText({
    tutorName,
    timeText: `${timeText} (بتوقيت مصر)`,
    childName: l.details.childName,
    childAge: l.childAge,
    what: leadWhat(l),
    goal: l.details.goal,
    notes: l.details.notes,
  });
  const parentWa = (text: string) => buildWhatsAppUrl(text, toWhatsAppNumber(l.countryCode, l.phone));
  const tutorWa = tutor?.whatsapp ? buildWhatsAppUrl(tutorMsg, toWhatsAppNumber(tutor.countryCode, tutor.whatsapp)) : null;

  return (
    <div className={`mt-3 rounded-2xl border p-3 space-y-2.5 ${confirmed ? 'bg-emerald-50/60 border-emerald-200' : 'bg-[#FFF8E1] border-[#FFC629]/60'}`}>
      {confirmed ? (
        <>
          <p className="font-['Cairo'] font-extrabold text-sm text-emerald-900 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> حصة تجريبية متأكدة · {timeText} · مع {confirmed.tutorName || tutorName}
          </p>
          <div className="flex flex-wrap gap-1.5">
            <Pill tone={confirmed.status === 'completed' ? 'green' : 'blue'}>{confirmed.status === 'completed' ? 'اتعملت' : 'جاية'}</Pill>
            <Pill tone={confirmed.hasLink ? 'green' : 'amber'}>{confirmed.hasLink ? 'المعلم حط الرابط' : 'لسه مفيش رابط'}</Pill>
          </div>
          <div className="flex flex-wrap gap-2">
            <a className={`${toolbarButton} text-emerald-700`} href={parentWa(parentConfirmMsg)} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="w-4 h-4" /> ابعت التأكيد لولي الأمر
            </a>
            {tutorWa && (
              <a className={`${toolbarButton} text-emerald-700`} href={tutorWa} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="w-4 h-4" /> بلّغ المعلم
              </a>
            )}
          </div>
          <p className="text-xs text-[#475569]">المعلم شايف الحصة في حسابه ببيانات الطالب بس، من غير رقم ولي الأمر.</p>
        </>
      ) : (
        <>
          <p className="font-['Cairo'] font-extrabold text-sm text-[#1F2A44] flex items-center gap-1.5 flex-wrap">
            <CalendarClock className="w-4 h-4 text-[#B45309]" />
            طلب تجربة مع {tutorName}
            {l.slotStartsAt ? <> · {timeText}</> : <> · الأنسب: {l.details.preferredTime || 'مش محدد'}</>}
          </p>
          {l.slotStartsAt && (
            <p className={`text-xs font-bold flex items-center gap-1 ${l.holdActive ? 'text-[#B45309]' : 'text-rose-700'}`}>
              <Clock className="w-3.5 h-3.5" />
              {l.holdActive ? holdRemainingLabel(l.slotHeldUntil) : 'الحجز المبدئي خلص — المعاد ممكن يتاخد. أكّد بسرعة أو غيّره.'}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <a className={`${toolbarButton} text-emerald-700`} href={parentWa(parentAskMsg)} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="w-4 h-4" /> كلّم ولي الأمر
            </a>
            {canEdit && l.slotStartsAt && (
              <button type="button" className={primaryButton} disabled={busy} onClick={() => run(() => MatchingService.confirmTrial(l.id))}>
                <CalendarCheck2 className="w-4 h-4" /> أكّد المعاد
              </button>
            )}
            {canEdit && (
              <button type="button" className={toolbarButton} disabled={busy} onClick={openPicker}>
                <CalendarClock className="w-4 h-4" /> {l.slotStartsAt ? 'غيّر المعاد' : 'حدد معاد وأكّد'}
              </button>
            )}
            {canEdit && l.holdActive && (
              <button type="button" className={toolbarButton} disabled={busy} onClick={() => run(() => MatchingService.setTrialHold(l.id, 0))}>
                <Unlock className="w-4 h-4" /> فك الحجز
              </button>
            )}
            {canEdit && l.slotStartsAt && (
              <button type="button" className={toolbarButton} disabled={busy} onClick={() => run(() => MatchingService.setTrialHold(l.id, 24))}>
                <Clock className="w-4 h-4" /> مدّ ٢٤ ساعة
              </button>
            )}
          </div>
          <p className="text-xs text-[#475569]">المعلم مش هيشوف الطلب غير لما تأكّد المعاد.</p>
        </>
      )}

      {picking && (
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-[#1F2A44]">مواعيد {tutorName} الفاضية</p>
            <button type="button" onClick={() => setPicking(false)} className="p-2 rounded-xl hover:bg-slate-100 cursor-pointer" aria-label="إغلاق">
              <X className="w-4 h-4" />
            </button>
          </div>
          {!slots ? (
            <p className="text-xs text-[#64748B]">بنحمّل…</p>
          ) : slots.length === 0 ? (
            <p className="text-xs text-[#64748B]">مفيش مواعيد فاضية. اكتب معاد اتفقت عليه مع المعلم تحت.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {slots.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  disabled={busy || Boolean(s.heldBy) || s.minutes < 20}
                  onClick={() => run(() => MatchingService.confirmTrial(l.id, { slotId: s.id }))}
                  title={s.heldBy ? `محجوز مبدئيًا لطلب ${s.heldBy}` : 'أكّد على المعاد ده'}
                  className="px-3 h-9 rounded-xl text-xs font-bold border border-[#CBD5E1] bg-white hover:border-[#0D4E8B] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {formatAdminDateTime(s.startsAt)}
                  {s.heldBy ? ' · محجوز' : ''}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <label className="text-xs font-bold text-[#475569]">أو معاد اتفقنا عليه (بتوقيت مصر):</label>
            <input type="datetime-local" className={`${inputClass} w-auto h-10`} value={custom} onChange={(e) => setCustom(e.target.value)} />
            <button
              type="button"
              className={primaryButton}
              disabled={busy || !custom}
              onClick={() => run(() => MatchingService.confirmTrial(l.id, { startsLocal: custom }))}
            >
              أكّد
            </button>
          </div>
        </div>
      )}
      {err && <p className="text-sm font-bold text-rose-700">{err}</p>}
    </div>
  );
};
