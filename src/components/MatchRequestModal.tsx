import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Loader2, MessageCircle, X } from 'lucide-react';
import { ParentLeadService, PARENT_LEAD_COUNTRY_OPTIONS } from '../services/parentLeadService';
import { trackWhatsAppClicked } from '../services/analytics';
import {
  BUDGET_OPTIONS,
  buildMatchWhatsAppText,
  buildWhatsAppUrl,
  DAY_OPTIONS,
  FORMAT_OPTIONS,
  GENDER_OPTIONS,
  MatchFormat,
  MatchGender,
  MatchPrefill,
  MatchRequestSummary,
  MatchTrack,
  OPEN_MATCH_EVENT,
  PERIOD_OPTIONS,
  QURAN_AGE_OPTIONS,
  QURAN_LEVEL_OPTIONS,
  STAGE_OPTIONS,
  SUBJECT_OPTIONS,
  subjectLabel,
  stageLabel,
  budgetLabel,
} from '../utils/matching';

const chip = (active: boolean) =>
  `px-3 py-2 rounded-xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
    active ? 'bg-[#0D4E8B] border-[#0D4E8B] text-white' : 'bg-white border-[#CBD5E1] text-[#1F2A44] hover:border-[#0D4E8B]'
  }`;

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="space-y-2">
    <p className="font-['Cairo'] text-sm font-extrabold text-[#1F2A44]">{label}</p>
    {children}
  </div>
);

const inputCls =
  'w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-sm text-[#1F2A44] focus:outline-none focus:ring-2 focus:ring-[#0D4E8B]/40';

/** «ساعدنا نختارلك المعلم المناسب»: one-step request form → saved lead → WhatsApp with a full summary. */
export const MatchRequestModal: React.FC<{ isOpen: boolean; prefill?: MatchPrefill; onClose: () => void }> = ({
  isOpen,
  prefill,
  onClose,
}) => {
  const [track, setTrack] = useState<MatchTrack>('school');
  const [stageId, setStageId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [quranLevelId, setQuranLevelId] = useState('');
  const [quranAgeGroupId, setQuranAgeGroupId] = useState('');
  const [childAge, setChildAge] = useState('');
  const [format, setFormat] = useState<MatchFormat>('any');
  const [budget, setBudget] = useState('');
  const [days, setDays] = useState<string[]>([]);
  const [period, setPeriod] = useState('');
  const [tutorGender, setTutorGender] = useState<MatchGender>('');
  const [notes, setNotes] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [countryCode, setCountryCode] = useState('+20');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(true);
  const [website, setWebsite] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ url: string; code: string | null } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDone(null);
    setError(null);
    if (prefill?.track) setTrack(prefill.track);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const summary: MatchRequestSummary = {
    track,
    stageId: track === 'school' ? stageId : undefined,
    subjectId: track === 'school' ? subjectId : undefined,
    quranLevelId: track === 'quran' ? quranLevelId : undefined,
    quranAgeGroupId: track === 'quran' ? quranAgeGroupId : undefined,
    childAge,
    format,
    budget,
    days,
    period,
    tutorGender,
    notes,
    tutorName: prefill?.tutorName,
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (website.trim()) {
      setDone({ url: buildWhatsAppUrl(buildMatchWhatsAppText(summary)), code: null });
      return;
    }
    if (guardianName.trim().length < 2) return setError('اكتب اسمك من فضلك.');
    if (phone.replace(/[^0-9٠-٩]/g, '').length < 8) return setError('اكتب رقم موبايل صحيح (عليه واتساب).');
    if (!consent) return setError('لازم توافق إننا نتواصل معاك بخصوص الطلب.');
    setBusy(true);
    const details: Record<string, string> = {
      subjectId: summary.subjectId || '',
      subjectLabel: subjectLabel(summary.subjectId) || '',
      stageId: summary.stageId || '',
      gradeLabel: stageLabel(summary.stageId) || '',
      quranLevelId: summary.quranLevelId || '',
      budget,
      budgetLabel: budgetLabel(budget),
      days: days.join(','),
      period,
      tutorGender,
      notes: notes.trim(),
    };
    const res = await ParentLeadService.submitParentLead({
      guardianName,
      countryCode,
      phone,
      childAge: childAge ? Number(childAge.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))) : null,
      consent,
      requestType: 'recommendation',
      track,
      tutorId: prefill?.tutorId || null,
      quranAgeGroupId: summary.quranAgeGroupId || null,
      quranLevelId: summary.quranLevelId || null,
      leadFormat: format,
      details,
    });
    setBusy(false);
    if (res.status === 'validation_error') return setError(res.message);
    const code = res.status === 'success' ? res.referenceCode : null;
    // Even if saving failed, the parent can still reach us on WhatsApp.
    setDone({ url: buildWhatsAppUrl(buildMatchWhatsAppText({ ...summary, referenceCode: code })), code });
  };

  const openWhatsApp = () => {
    if (!done) return;
    trackWhatsAppClicked(prefill?.source || 'match_request');
    window.open(done.url, '_blank', 'noopener,noreferrer');
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-[#0F172A]/55 p-0 sm:p-4" dir="rtl" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="ساعدنا نختارلك المعلم المناسب"
        className="w-full sm:max-w-xl max-h-[94vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-white border-b border-[#F1F5F9] px-5 py-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-['Cairo'] text-lg font-extrabold text-[#1F2A44]">
              {prefill?.tutorName ? `اسأل عن ${prefill.tutorName}` : 'نوفّرلك المعلم المناسب'}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">قولّنا ظروف ابنك وميزانيتك، وفريق شاطر يرشّحلك الأنسب على واتساب.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="p-2 rounded-xl hover:bg-[#F1F5F9] cursor-pointer">
            <X className="w-5 h-5 text-[#64748B]" />
          </button>
        </div>

        {done ? (
          <div className="p-6 text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <div className="space-y-1">
              <p className="font-['Cairo'] text-lg font-extrabold text-[#1F2A44]">طلبك وصلنا ✅</p>
              {done.code && <p className="text-sm text-[#64748B]">رقم الطلب: <b dir="ltr">{done.code}</b></p>}
              <p className="text-sm text-[#535E7B]">كمّل على واتساب عشان فريقنا يرد عليك بالترشيحات بسرعة.</p>
            </div>
            <button
              type="button"
              onClick={openWhatsApp}
              className="w-full min-h-[48px] rounded-xl bg-[#25D366] hover:bg-[#20ba5a] text-white font-['Cairo'] font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <MessageCircle className="w-5 h-5" /> كمّل على واتساب
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="p-5 space-y-5">
            <Field label="محتاج معلم في إيه؟">
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className={chip(track === 'school')} onClick={() => setTrack('school')}>المناهج الدراسية</button>
                <button type="button" className={chip(track === 'quran')} onClick={() => setTrack('quran')}>القرآن الكريم</button>
              </div>
            </Field>

            {track === 'school' ? (
              <div className="grid grid-cols-2 gap-3">
                <select aria-label="المرحلة" className={inputCls} value={stageId} onChange={(e) => setStageId(e.target.value)}>
                  <option value="">المرحلة</option>
                  {STAGE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
                <select aria-label="المادة" className={inputCls} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                  <option value="">المادة</option>
                  {SUBJECT_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <select aria-label="المستوى" className={inputCls} value={quranLevelId} onChange={(e) => setQuranLevelId(e.target.value)}>
                  <option value="">المستوى</option>
                  {QURAN_LEVEL_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
                <select aria-label="السن" className={inputCls} value={quranAgeGroupId} onChange={(e) => setQuranAgeGroupId(e.target.value)}>
                  <option value="">السن</option>
                  {QURAN_AGE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </div>
            )}

            <Field label="نوع الحصص">
              <div className="grid grid-cols-3 gap-2">
                {FORMAT_OPTIONS.map((o) => (
                  <button key={o.value} type="button" className={`${chip(format === o.value)} flex flex-col items-center`} onClick={() => setFormat(o.value)}>
                    <span>{o.label}</span>
                    <span className={`text-[10px] font-medium ${format === o.value ? 'text-white/80' : 'text-[#64748B]'}`}>{o.hint}</span>
                  </button>
                ))}
              </div>
            </Field>

            <Field label="ميزانيتك للحصة">
              <div className="grid grid-cols-2 gap-2">
                {BUDGET_OPTIONS.map((o) => (
                  <button key={o.value} type="button" className={chip(budget === o.value)} onClick={() => setBudget(budget === o.value ? '' : o.value)}>
                    {o.label}
                  </button>
                ))}
              </div>
            </Field>

            <Field label="الأيام والوقت المناسب">
              <div className="flex flex-wrap gap-2">
                {DAY_OPTIONS.map((d) => (
                  <button key={d.id} type="button" className={chip(days.includes(d.id))}
                    onClick={() => setDays(days.includes(d.id) ? days.filter((x) => x !== d.id) : [...days, d.id])}>
                    {d.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {PERIOD_OPTIONS.map((p) => (
                  <button key={p.id} type="button" className={chip(period === p.id)} onClick={() => setPeriod(period === p.id ? '' : p.id)}>
                    {p.label}
                  </button>
                ))}
              </div>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="سن الطالب">
                <input className={inputCls} inputMode="numeric" maxLength={2} placeholder="مثلًا ٨" value={childAge} onChange={(e) => setChildAge(e.target.value)} />
              </Field>
              <Field label="تفضّل">
                <select aria-label="تفضّل معلم أو معلمة" className={inputCls} value={tutorGender} onChange={(e) => setTutorGender(e.target.value as MatchGender)}>
                  {GENDER_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </Field>
            </div>

            <Field label="أي حاجة عايزنا نعرفها عن ابنك؟ (اختياري)">
              <textarea className={`${inputCls} py-2 min-h-[70px]`} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)}
                placeholder="مثلًا: ضعيف في الحساب، أو عايز يختم جزء عمّ" />
            </Field>

            <div className="border-t border-[#F1F5F9] pt-4 space-y-3">
              <input className={inputCls} placeholder="اسم ولي الأمر" value={guardianName} onChange={(e) => setGuardianName(e.target.value)} autoComplete="name" />
              <div className="grid grid-cols-[110px_1fr] gap-2" dir="ltr">
                <select aria-label="كود الدولة" className={inputCls} value={countryCode} onChange={(e) => setCountryCode(e.target.value)}>
                  {PARENT_LEAD_COUNTRY_OPTIONS.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                </select>
                <input className={inputCls} inputMode="tel" placeholder="رقم الموبايل (واتساب)" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" dir="ltr" />
              </div>
              <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden" aria-hidden="true" />
              <label className="flex items-start gap-2 text-xs text-[#535E7B] cursor-pointer">
                <input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>موافق إن فريق شاطر يتواصل معايا على الرقم ده بخصوص طلبي.</span>
              </label>
            </div>

            {error && <p className="text-sm font-bold text-red-600" role="alert">{error}</p>}

            <button type="submit" disabled={busy}
              className="w-full min-h-[48px] rounded-xl bg-[#0D4E8B] hover:bg-[#083D77] disabled:opacity-60 text-white font-['Cairo'] font-bold inline-flex items-center justify-center gap-2 cursor-pointer">
              {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <MessageCircle className="w-5 h-5" />}
              ابعت الطلب وكمّل على واتساب
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
};

const HELP_PREFILL: MatchPrefill = { source: 'help_me_choose_cta' };

/** Mount once in App: listens for openMatchRequest() calls anywhere on the site. */
export const MatchRequestHost: React.FC<{ externalOpen?: boolean; onExternalClose?: () => void }> = ({ externalOpen, onExternalClose }) => {
  const [state, setState] = useState<{ open: boolean; prefill?: MatchPrefill }>({ open: false });
  useEffect(() => {
    const h = (e: Event) => setState({ open: true, prefill: (e as CustomEvent<MatchPrefill>).detail || {} });
    window.addEventListener(OPEN_MATCH_EVENT, h);
    return () => window.removeEventListener(OPEN_MATCH_EVENT, h);
  }, []);
  const open = state.open || Boolean(externalOpen);
  return (
    <MatchRequestModal
      isOpen={open}
      prefill={state.open ? state.prefill : HELP_PREFILL}
      onClose={() => {
        setState({ open: false });
        onExternalClose?.();
      }}
    />
  );
};
