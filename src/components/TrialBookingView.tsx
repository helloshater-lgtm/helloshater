import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Gift,
  Loader2,
  MessageCircle,
  Send,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Tutor, TutorAvailableSlot } from '../types';
import { DataService } from '../services/dataService';
import { DirectTrialBookingService } from '../services/directTrialBookingService';
import { PARENT_LEAD_COUNTRY_OPTIONS } from '../services/parentLeadService';
import { TrialRequestError, TrialRequestService } from '../services/trialRequestService';
import { normalizeTutorContactPhone } from '../utils/tutorReadinessAndContact';
import { getTutorPrimaryTrackTitle } from '../utils/publicShowcase';
import { formatSlotDateArabic, formatTimeArabic12h, getTimezoneArabicLabel, toArabicDigits } from '../utils/formatters';
import { filterDirectBookingTrialSlots } from '../utils/directTrialBooking';
import {
  buildWhatsAppUrl,
  DAY_OPTIONS,
  dayLabels,
  PERIOD_OPTIONS,
  periodLabel,
  QURAN_LEVEL_OPTIONS,
  quranLevelLabel,
  STAGE_OPTIONS,
  stageLabel,
  SUBJECT_OPTIONS,
  subjectLabel,
} from '../utils/matching';
import {
  buildTrialRequestWhatsAppText,
  childAgeError,
  TRIAL_GOALS,
  TrialRequestTrack,
} from '../utils/trialRequest';
import { trackTrialBooked } from '../services/analytics';
import { MetaPixelService } from '../services/metaPixelService';

interface TrialBookingViewProps {
  tutorId: string;
  /** Time tapped on the tutor profile («أقرب مواعيد التجربة»), preselected if still open. */
  initialSlotId?: string | null;
  onBack: () => void;
  onOpenTutorProfile: (tutorId: string, options?: { focusBooking?: boolean }) => void;
  /** Kept for the router; parents no longer need an account. */
  onNavigateToMyTrials?: () => void;
}

type Step = 'time' | 'details' | 'done';

const card = 'bg-white rounded-3xl border border-[#E2E8F0] shadow-xs';
const primaryBtn =
  "w-full min-h-[52px] px-6 rounded-2xl bg-[#0D4E8B] hover:bg-[#003767] text-white text-base font-extrabold font-['Cairo'] flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";
const inputCls =
  'w-full h-12 px-4 rounded-2xl border border-[#CBD5E1] bg-white text-base text-[#1F2A44] outline-none focus:border-[#0D4E8B] focus:ring-4 focus:ring-[#0D4E8B]/10';
const chip = (active: boolean) =>
  `min-h-[44px] px-3.5 rounded-2xl border-2 text-sm font-bold cursor-pointer transition-colors ${
    active ? 'border-[#0D4E8B] bg-[#EBF3FC] text-[#0D4E8B]' : 'border-[#E2E8F0] text-[#1F2A44] hover:border-[#94A3B8]'
  }`;

const SLOT_TAKEN_MESSAGE = 'الموعد ده لسه حد طالبه أو مبقاش متاح. اختار موعد تاني، أو قولنا الأيام اللي تناسبك.';

const Field: React.FC<{ label: string; optional?: boolean; hint?: string; children: React.ReactNode }> = ({
  label,
  optional,
  hint,
  children,
}) => (
  <div className="space-y-1.5">
    <span className="text-sm font-bold text-[#1F2A44] block">
      {label} {optional && <span className="font-normal text-[#94A3B8]">· اختياري</span>}
    </span>
    {children}
    {hint && <p className="text-xs text-[#64748B]">{hint}</p>}
  </div>
);

/**
 * «اطلب حصة تجريبية» — no account, no email.
 *   1. pick one of the tutor's open times (held 24h for you) or tell us the days that suit you
 *   2. child's info + name + WhatsApp
 *   3. request code; the team confirms with you on WhatsApp
 */
export const TrialBookingView: React.FC<TrialBookingViewProps> = ({ tutorId, initialSlotId, onBack, onOpenTutorProfile }) => {
  const [tutor, setTutor] = useState<Tutor | null>(null);
  const [rawSlots, setRawSlots] = useState<TutorAvailableSlot[]>([]);
  const [noticeMinutes, setNoticeMinutes] = useState(240);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [step, setStep] = useState<Step>('time');
  const [flexible, setFlexible] = useState(false);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [days, setDays] = useState<string[]>([]);
  const [period, setPeriod] = useState('');
  const [timeNote, setTimeNote] = useState('');
  const [pickNotice, setPickNotice] = useState<string | null>(null);

  const [childName, setChildName] = useState('');
  const [childAge, setChildAge] = useState('');
  const [stageId, setStageId] = useState('');
  const [gradeLabel, setGradeLabel] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [quranLevelId, setQuranLevelId] = useState('');
  const [goal, setGoal] = useState('');
  const [notes, setNotes] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [countryCode, setCountryCode] = useState('+20');
  const [localPhone, setLocalPhone] = useState('');
  const [consent, setConsent] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ code: string; heldUntil: string | null; slot: TutorAvailableSlot | null } | null>(null);

  const loadSlots = async () => {
    const slots = await DataService.getTutorAvailableSlots(tutorId).catch(() => []);
    setRawSlots(slots || []);
    return slots || [];
  };

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError(null);
    Promise.all([
      DataService.getTutorById(tutorId),
      DataService.getTutorAvailableSlots(tutorId).catch(() => []),
      DirectTrialBookingService.getDirectTrialBookingPolicy(tutorId).catch(() => null),
    ])
      .then(([t, slots, pol]) => {
        if (!active) return;
        setTutor(t);
        setRawSlots(slots || []);
        if (pol?.minimumNoticeMinutes != null) setNoticeMinutes(pol.minimumNoticeMinutes);
        if (!t) setLoadError('ملف المعلم غير متاح حاليًا.');
      })
      .catch(() => active && setLoadError('تعذر تحميل بيانات المعلم. حاول مرة أخرى.'))
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
  }, [tutorId]);

  const track: TrialRequestTrack = useMemo(
    () => (tutor?.offerings?.some((o) => o.track === 'school') ? 'school' : 'quran'),
    [tutor]
  );

  // Only 20-minute trial times, far enough ahead for the team to confirm.
  const slots = useMemo(
    () =>
      filterDirectBookingTrialSlots(rawSlots, noticeMinutes).filter((s) => {
        const [sh, sm] = s.startTime.split(':').map(Number);
        const [eh, em] = s.endTime.split(':').map(Number);
        return eh * 60 + em - (sh * 60 + sm) >= 20;
      }),
    [rawSlots, noticeMinutes]
  );
  const slotsByDate = useMemo(() => {
    const map = new Map<string, TutorAvailableSlot[]>();
    for (const s of slots) map.set(s.slotDate, [...(map.get(s.slotDate) || []), s]);
    return map;
  }, [slots]);
  const dates = useMemo(() => Array.from(slotsByDate.keys()).sort(), [slotsByDate]);
  const selectedSlot = slots.find((s) => s.id === selectedSlotId) || null;
  const noSlots = !isLoading && dates.length === 0;
  const useFlexible = flexible || noSlots;

  useEffect(() => {
    if (!selectedDate && dates.length > 0) setSelectedDate(dates[0]);
  }, [dates, selectedDate]);

  useEffect(() => {
    if (!initialSlotId || selectedSlotId) return;
    const preset = slots.find((x) => x.id === initialSlotId);
    if (preset) {
      setSelectedDate(preset.slotDate);
      setSelectedSlotId(preset.id);
    }
  }, [initialSlotId, slots, selectedSlotId]);

  // Subjects / Quran levels this tutor actually teaches (known labels only).
  const tutorSubjects = useMemo(() => {
    const ids = new Set((tutor?.offerings || []).flatMap((o) => (o.track === 'school' ? [o.subjectId] : [])));
    return SUBJECT_OPTIONS.filter((o) => ids.has(o.id));
  }, [tutor]);
  const tutorStages = useMemo(() => {
    const ids = new Set((tutor?.offerings || []).flatMap((o) => (o.track === 'school' ? [String(o.stageId)] : [])));
    const list = STAGE_OPTIONS.filter((o) => ids.has(o.id));
    return list.length ? list : STAGE_OPTIONS;
  }, [tutor]);
  const tutorLevels = useMemo(() => {
    const ids = new Set((tutor?.offerings || []).flatMap((o) => (o.track === 'quran' ? [o.levelId] : [])));
    const list = QURAN_LEVEL_OPTIONS.filter((o) => ids.has(o.id));
    return list.length ? list : QURAN_LEVEL_OPTIONS;
  }, [tutor]);

  useEffect(() => {
    if (tutorSubjects.length === 1 && !subjectId) setSubjectId(tutorSubjects[0].id);
  }, [tutorSubjects, subjectId]);

  const slotText = (s: TutorAvailableSlot) => {
    const d = formatSlotDateArabic(s.slotDate, s.timezone || 'Africa/Cairo');
    return `${d.fullLabel} · ${formatTimeArabic12h(s.startTime.slice(0, 5))}`;
  };
  const preferredText = [dayLabels(days), periodLabel(period), timeNote.trim()].filter(Boolean).join(' — ');
  const canContinue = useFlexible ? days.length > 0 || Boolean(period) || timeNote.trim().length > 2 : Boolean(selectedSlot);

  const goToDetails = () => {
    if (!canContinue) return;
    setPickNotice(null);
    setFormError(null);
    setStep('details');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tutor) return;
    setFormError(null);
    if (childName.trim().length < 2) return setFormError('اكتب اسم الطالب.');
    const ageErr = childAgeError(childAge);
    if (ageErr) return setFormError(ageErr);
    if (guardianName.trim().length < 2) return setFormError('اكتب اسم وليّ الأمر.');
    const phone = normalizeTutorContactPhone(localPhone, countryCode);
    if (!phone.isValid) return setFormError(phone.invalidReason || 'اكتب رقم واتساب صحيح.');
    if (!consent) return setFormError('لازم توافق إن فريق شاطر يكلّمك على واتساب بخصوص الطلب.');

    const slot = useFlexible ? null : selectedSlot;
    setSending(true);
    try {
      const res = await TrialRequestService.submit({
        tutorId: tutor.id,
        slotId: slot?.id || null,
        track,
        guardianName,
        countryCode,
        phone: localPhone,
        childAge,
        quranLevelId: track === 'quran' ? quranLevelId || null : null,
        consent,
        details: {
          childName,
          goal,
          notes,
          stageId: track === 'school' ? stageId : '',
          gradeLabel: track === 'school' ? gradeLabel : '',
          subjectId: track === 'school' ? subjectId : '',
          quranLevelId: track === 'quran' ? quranLevelId : '',
          days: slot ? '' : days.join(','),
          period: slot ? '' : period,
          preferredTime: slot ? slotText(slot) : preferredText,
        },
      });
      setResult({ code: res.referenceCode, heldUntil: res.heldUntil, slot });
      trackTrialBooked(tutor.id, 'guest');
      MetaPixelService.trackTrialBooked({ bookingId: res.referenceCode, tutor });
      setStep('done');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const e2 = err as TrialRequestError;
      if (e2?.isSlotUnavailable) {
        await loadSlots();
        setSelectedSlotId('');
        setPickNotice(SLOT_TAKEN_MESSAGE);
        setStep('time');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setFormError(e2?.message || 'تعذر إرسال الطلب. جرّب تاني.');
      }
    } finally {
      setSending(false);
    }
  };

  // ------------------------------------------------------------------ render
  if (isLoading) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 flex flex-col items-center gap-3 text-[#64748B]" dir="rtl">
        <Loader2 className="w-8 h-8 animate-spin text-[#0D4E8B]" />
        <span className="text-sm">جاري تحميل المواعيد...</span>
      </div>
    );
  }

  if (!tutor || loadError) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16" dir="rtl">
        <div className={`${card} p-6 text-center space-y-4`}>
          <AlertCircle className="w-10 h-10 text-slate-400 mx-auto" />
          <p className="font-['Cairo'] text-lg font-extrabold text-[#1F2A44]">{loadError || 'ملف المعلم غير متاح.'}</p>
          <button type="button" onClick={onBack} className={primaryBtn}>
            الرجوع للمعلمين
          </button>
        </div>
      </div>
    );
  }

  const tutorFullName = `${tutor.honorific} ${tutor.name}`;
  const trialMinutes = tutor.trialDurationMinutes || 20;
  const stepIndex = step === 'time' ? 1 : 2;
  const chosenTimeText = useFlexible ? preferredText : selectedSlot ? slotText(selectedSlot) : '';

  return (
    <div className="max-w-xl mx-auto px-4 pt-4 pb-36 sm:pb-12 space-y-4" dir="rtl">
      {/* Top bar */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => (step === 'details' ? setStep('time') : onBack())}
          aria-label="رجوع"
          className="w-11 h-11 rounded-2xl hover:bg-white flex items-center justify-center text-[#1F2A44] cursor-pointer"
        >
          <ArrowRight className="w-5 h-5" />
        </button>
        <h1 className="font-['Cairo'] text-lg sm:text-xl font-extrabold text-[#1F2A44] flex-1">
          {step === 'done' ? 'طلبك وصل' : 'اطلب حصة تجريبية مجانية'}
        </h1>
        {step !== 'done' && (
          <span className="text-xs font-bold text-[#64748B] tabular-nums">خطوة {toArabicDigits(stepIndex)} من ٢</span>
        )}
      </div>

      <div className={`${card} p-4 flex items-center gap-3.5`}>
        <div className="w-14 h-14 rounded-2xl overflow-hidden bg-[#F0F6FD] border border-[#E2E8F0] shrink-0 flex items-center justify-center">
          {tutor.avatarUrl ? (
            <img src={tutor.avatarUrl} alt={tutor.name} className="w-full h-full object-cover object-top" referrerPolicy="no-referrer" />
          ) : (
            <User className="w-6 h-6 text-[#0D4E8B]" strokeWidth={1.75} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-['Cairo'] text-base font-extrabold text-[#1F2A44] truncate">{tutorFullName}</p>
          <p className="text-sm font-bold text-[#0D4E8B] truncate">{getTutorPrimaryTrackTitle(tutor)}</p>
          <p className="text-xs text-emerald-700 font-bold flex items-center gap-1">
            <Gift className="w-3.5 h-3.5" /> تجربة مجانية · {toArabicDigits(trialMinutes)} دقيقة أونلاين
          </p>
        </div>
      </div>

      {/* ================= STEP 1: time ================= */}
      {step === 'time' && (
        <>
          {pickNotice && (
            <div role="alert" className="px-4 py-3 rounded-2xl bg-amber-50 text-amber-950 text-sm font-bold flex items-start gap-2">
              <AlertCircle className="w-5 h-5 shrink-0" strokeWidth={1.75} />
              <span>{pickNotice}</span>
            </div>
          )}

          {!useFlexible ? (
            <div className={`${card} p-4 sm:p-5 space-y-4`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-['Cairo'] text-base font-extrabold text-[#1F2A44]">اختار اليوم</h2>
                <span className="text-xs text-[#64748B]">{getTimezoneArabicLabel(slots[0]?.timezone || 'Africa/Cairo')}</span>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1" role="tablist" aria-label="الأيام المتاحة">
                {dates.map((date) => {
                  const d = formatSlotDateArabic(date);
                  const active = date === selectedDate;
                  return (
                    <button
                      key={date}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedDate(date)}
                      className={`shrink-0 w-[84px] py-2.5 rounded-2xl border-2 flex flex-col items-center gap-0.5 cursor-pointer transition-colors ${
                        active ? 'border-[#0D4E8B] bg-[#EBF3FC] text-[#0D4E8B]' : 'border-[#E2E8F0] text-[#1F2A44] hover:border-[#94A3B8]'
                      }`}
                    >
                      <span className="text-xs font-bold">{d.relativeBadge || d.dayName}</span>
                      <span className="font-['Cairo'] text-base font-extrabold">{d.shortDate}</span>
                      <span className="text-[11px] text-[#64748B]">{toArabicDigits(slotsByDate.get(date)?.length || 0)} موعد</span>
                    </button>
                  );
                })}
              </div>
              <h2 className="font-['Cairo'] text-base font-extrabold text-[#1F2A44] pt-1">اختار الساعة</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="المواعيد">
                {(slotsByDate.get(selectedDate) || []).map((s) => {
                  const active = s.id === selectedSlotId;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      data-slot-id={s.id}
                      onClick={() => {
                        setSelectedSlotId(s.id);
                        setPickNotice(null);
                      }}
                      className={`h-12 rounded-2xl border-2 font-['Cairo'] text-base font-extrabold cursor-pointer transition-colors ${
                        active ? 'border-[#0D4E8B] bg-[#0D4E8B] text-white' : 'border-[#E2E8F0] text-[#1F2A44] hover:border-[#0D4E8B]/50'
                      }`}
                    >
                      {formatTimeArabic12h(s.startTime.slice(0, 5))}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-[#64748B] flex items-start gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#0D4E8B] shrink-0" strokeWidth={1.75} />
                <span>المعاد هيتحجزلك مبدئيًا ٢٤ ساعة لحد ما فريق شاطر يأكده معاك على واتساب.</span>
              </p>
              <button
                type="button"
                onClick={() => {
                  setFlexible(true);
                  setSelectedSlotId('');
                }}
                className="text-sm font-bold text-[#0D4E8B] hover:underline cursor-pointer"
              >
                مفيش معاد مناسب؟ قولنا الأيام اللي تناسبك
              </button>
            </div>
          ) : (
            <div className={`${card} p-4 sm:p-5 space-y-4`}>
              <div className="space-y-1">
                <h2 className="font-['Cairo'] text-base font-extrabold text-[#1F2A44] flex items-center gap-2">
                  <CalendarClock className="w-5 h-5 text-[#0D4E8B]" /> إيه الأيام والوقت اللي يناسبوك؟
                </h2>
                <p className="text-sm text-[#64748B]">
                  {noSlots
                    ? 'المعلم لسه منزّلش مواعيد. قولنا اللي يناسبك وفريق شاطر هينسّق معاه ويرجعلك.'
                    : 'فريق شاطر هينسّق مع المعلم ويرجعلك بأقرب معاد مناسب.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="الأيام">
                {DAY_OPTIONS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    aria-pressed={days.includes(d.id)}
                    onClick={() => setDays(days.includes(d.id) ? days.filter((x) => x !== d.id) : [...days, d.id])}
                    className={chip(days.includes(d.id))}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="الفترة">
                {PERIOD_OPTIONS.map((p) => (
                  <button key={p.id} type="button" role="radio" aria-checked={period === p.id} onClick={() => setPeriod(period === p.id ? '' : p.id)} className={chip(period === p.id)}>
                    {p.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={timeNote}
                onChange={(e) => setTimeNote(e.target.value)}
                maxLength={80}
                placeholder="مثلًا: بعد ٥ المغرب (اختياري)"
                aria-label="وقت محدد"
                className={inputCls}
              />
              {!noSlots && (
                <button type="button" onClick={() => setFlexible(false)} className="text-sm font-bold text-[#0D4E8B] hover:underline cursor-pointer">
                  رجوع لمواعيد المعلم
                </button>
              )}
            </div>
          )}

          <div
            className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-[#E2E8F0] p-3 sm:static sm:bg-transparent sm:border-0 sm:p-0"
            style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
          >
            <div className="max-w-xl mx-auto space-y-2">
              {chosenTimeText && <p className="text-center text-sm font-bold text-[#1F2A44] sm:hidden">{chosenTimeText}</p>}
              <button type="button" onClick={goToDetails} disabled={!canContinue} className={primaryBtn}>
                {canContinue ? 'متابعة' : useFlexible ? 'اختار يوم أو فترة' : 'اختار موعد للمتابعة'}
              </button>
              {noSlots && (
                <button
                  type="button"
                  onClick={() => onOpenTutorProfile(tutorId)}
                  className="w-full text-sm font-bold text-[#0D4E8B] hover:underline cursor-pointer"
                >
                  الرجوع لصفحة المعلم
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {/* ================= STEP 2: details ================= */}
      {step === 'details' && (
        <form onSubmit={submit} noValidate className="space-y-4" aria-label="بيانات الطلب">
          <section className={`${card} p-4 flex items-center justify-between gap-3`}>
            <div className="min-w-0">
              <p className="text-xs text-[#64748B]">{useFlexible ? 'الأوقات اللي تناسبك' : 'المعاد اللي اخترته'}</p>
              <p className="font-['Cairo'] text-base font-extrabold text-[#1F2A44]">{chosenTimeText}</p>
            </div>
            <button type="button" onClick={() => setStep('time')} className="shrink-0 text-sm font-bold text-[#0D4E8B] hover:underline cursor-pointer">
              تغيير
            </button>
          </section>

          <section className={`${card} p-4 sm:p-5 space-y-4`} aria-label="عن الطالب">
            <div>
              <h2 className="font-['Cairo'] text-base font-extrabold text-[#1F2A44]">عن الطالب</h2>
              <p className="text-xs text-[#64748B]">عشان المعلم يحضّر للتجربة صح ويعرف يقيّم المستوى.</p>
            </div>
            <div className="grid grid-cols-[1fr_96px] gap-2">
              <Field label="اسم الطالب">
                <input type="text" aria-label="اسم الطالب" value={childName} onChange={(e) => setChildName(e.target.value)} maxLength={60} className={inputCls} />
              </Field>
              <Field label="السن">
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="السن"
                  value={childAge}
                  onChange={(e) => setChildAge(e.target.value)}
                  maxLength={2}
                  className={`${inputCls} text-center`}
                />
              </Field>
            </div>

            {track === 'school' ? (
              <>
                <Field label="المرحلة">
                  <div className="flex flex-wrap gap-2">
                    {tutorStages.map((o) => (
                      <button key={o.id} type="button" aria-pressed={stageId === o.id} onClick={() => setStageId(stageId === o.id ? '' : o.id)} className={chip(stageId === o.id)}>
                        {o.label}
                      </button>
                    ))}
                  </div>
                </Field>
                <Field label="الصف" optional>
                  <input type="text" aria-label="الصف" value={gradeLabel} onChange={(e) => setGradeLabel(e.target.value)} maxLength={40} placeholder="مثلًا: تالتة ابتدائي" className={inputCls} />
                </Field>
                {tutorSubjects.length > 1 && (
                  <Field label="المادة">
                    <div className="flex flex-wrap gap-2">
                      {tutorSubjects.map((o) => (
                        <button key={o.id} type="button" aria-pressed={subjectId === o.id} onClick={() => setSubjectId(subjectId === o.id ? '' : o.id)} className={chip(subjectId === o.id)}>
                          {o.label}
                        </button>
                      ))}
                    </div>
                  </Field>
                )}
              </>
            ) : (
              <Field label="مستواه دلوقتي">
                <div className="flex flex-wrap gap-2">
                  {tutorLevels.map((o) => (
                    <button key={o.id} type="button" aria-pressed={quranLevelId === o.id} onClick={() => setQuranLevelId(quranLevelId === o.id ? '' : o.id)} className={chip(quranLevelId === o.id)}>
                      {o.label}
                    </button>
                  ))}
                </div>
              </Field>
            )}

            <Field label="عايز توصل لإيه؟">
              <div className="flex flex-wrap gap-2">
                {TRIAL_GOALS[track].map((g) => (
                  <button key={g} type="button" aria-pressed={goal === g} onClick={() => setGoal(goal === g ? '' : g)} className={chip(goal === g)}>
                    {g}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="حاجة تحب المعلم يعرفها؟" optional>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={300}
                rows={3}
                placeholder="مثلًا: بيحفظ كويس بس بينسى بسرعة، أو عنده صعوبة في الكسور"
                className={`${inputCls} h-auto py-3`}
              />
            </Field>
          </section>

          <section className={`${card} p-4 sm:p-5 space-y-4`} aria-label="بيانات التواصل">
            <div>
              <h2 className="font-['Cairo'] text-base font-extrabold text-[#1F2A44]">هنكلمك على واتساب</h2>
              <p className="text-xs text-[#64748B]">من غير حساب ولا إيميل. رقمك بيوصل لفريق شاطر بس، مش للمعلم.</p>
            </div>
            <Field label="اسم وليّ الأمر">
              <input type="text" aria-label="اسم وليّ الأمر" autoComplete="name" value={guardianName} onChange={(e) => setGuardianName(e.target.value)} maxLength={80} className={inputCls} />
            </Field>
            <Field label="رقم الواتساب">
              <div className="flex gap-2" dir="ltr">
                <select value={countryCode} onChange={(e) => setCountryCode(e.target.value)} aria-label="كود الدولة" className="h-12 w-28 px-2 rounded-2xl border border-[#CBD5E1] bg-white text-sm">
                  {PARENT_LEAD_COUNTRY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  value={localPhone}
                  onChange={(e) => setLocalPhone(e.target.value)}
                  placeholder="10xxxxxxxx"
                  aria-label="رقم الواتساب"
                  className={inputCls}
                />
              </div>
            </Field>
            <label className="flex items-start gap-2 text-xs text-[#475569] cursor-pointer">
              <input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>موافق إن فريق شاطر يتواصل معايا على واتساب بخصوص الطلب ده.</span>
            </label>
            {formError && (
              <p role="alert" className="text-sm font-bold text-rose-700">
                {formError}
              </p>
            )}
            <button type="submit" disabled={sending} className={primaryBtn}>
              {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
              <span>ابعت الطلب</span>
            </button>
            <p className="text-xs text-[#64748B] text-center">مفيش أي دفع دلوقتي. التجربة مجانية.</p>
          </section>
        </form>
      )}

      {/* ================= STEP 3: done ================= */}
      {step === 'done' && result && (
        <section aria-label="تم استلام الطلب" className={`${card} p-5 sm:p-6 space-y-5`}>
          <div className="text-center space-y-2">
            <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" strokeWidth={1.75} />
            </div>
            <h2 className="font-['Cairo'] text-xl font-extrabold text-[#1F2A44]">طلبك وصل لفريق شاطر</h2>
            <p className="text-sm text-[#64748B]">
              رقم الطلب: <span className="font-['Cairo'] font-extrabold text-[#1F2A44] tracking-wide" dir="ltr">{result.code}</span>
            </p>
          </div>

          {result.slot && result.heldUntil ? (
            <div className="px-4 py-3 rounded-2xl bg-[#EBF3FC] text-[#0D4E8B] text-sm font-bold flex items-start gap-2">
              <Clock className="w-5 h-5 shrink-0" strokeWidth={1.75} />
              <span>
                حجزنالك معاد {slotText(result.slot)} مع {tutorFullName} مبدئيًا لمدة ٢٤ ساعة، لحد ما نأكده معاك.
              </span>
            </div>
          ) : (
            <div className="px-4 py-3 rounded-2xl bg-[#EBF3FC] text-[#0D4E8B] text-sm font-bold flex items-start gap-2">
              <CalendarClock className="w-5 h-5 shrink-0" strokeWidth={1.75} />
              <span>هننسّق مع {tutorFullName} على الأوقات اللي قلتها ({preferredText}) ونرجعلك بأقرب معاد.</span>
            </div>
          )}

          <ol className="space-y-3">
            {[
              'فريق شاطر هيكلمك على واتساب في أقرب وقت (من ١٠ الصبح لـ ١٠ بالليل).',
              'نأكد معاك المعاد ونعرّف المعلم بالطالب.',
              'يوصلك رابط الحصة على واتساب قبل المعاد.',
            ].map((t, i) => (
              <li key={t} className="flex items-start gap-3 text-sm text-[#1F2A44]">
                <span className="w-7 h-7 rounded-full bg-[#FFC629] text-[#1F2A44] font-['Cairo'] font-extrabold flex items-center justify-center shrink-0">
                  {toArabicDigits(i + 1)}
                </span>
                <span className="pt-1">{t}</span>
              </li>
            ))}
          </ol>

          <a
            href={buildWhatsAppUrl(
              buildTrialRequestWhatsAppText({
                code: result.code,
                tutorName: tutorFullName,
                childName,
                childAge,
                timeText: result.slot ? slotText(result.slot) : preferredText,
                what:
                  track === 'quran'
                    ? quranLevelLabel(quranLevelId)
                    : [subjectLabel(subjectId), gradeLabel.trim() || stageLabel(stageId)].filter(Boolean).join(' — '),
              })
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[52px] rounded-2xl bg-[#25D366] hover:bg-[#1EBE5A] text-white font-['Cairo'] text-base font-extrabold flex items-center justify-center gap-2"
          >
            <MessageCircle className="w-5 h-5" />
            <span>مستعجل؟ كلّمنا على واتساب دلوقتي</span>
          </a>
          <button type="button" onClick={onBack} className="w-full text-sm font-bold text-[#0D4E8B] hover:underline cursor-pointer">
            الرجوع للمعلمين
          </button>
        </section>
      )}
    </div>
  );
};
