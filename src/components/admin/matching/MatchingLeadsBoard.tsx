import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, MessageCircle, Plus, Search, Sparkles, UserCheck, X } from 'lucide-react';
import { MatchingLead, MatchingService, MatchResult } from '../../../services/matchingService';
import {
  BUDGET_OPTIONS,
  buildWhatsAppUrl,
  CHANNEL_LABELS,
  DAY_OPTIONS,
  describeMatchRequest,
  FORMAT_OPTIONS,
  GENDER_OPTIONS,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_ORDER,
  MatchFormat,
  MatchGender,
  MatchTrack,
  PERIOD_OPTIONS,
  QURAN_AGE_OPTIONS,
  QURAN_LEVEL_OPTIONS,
  STAGE_OPTIONS,
  SUBJECT_OPTIONS,
  summarizeAvailability,
  toWhatsAppNumber,
} from '../../../utils/matching';
import { PUBLIC_SITE_URL } from '../../../utils/bookingLinks';
import { toArabicDigits } from '../../../utils/formatters';
import { formatAdminDateTime } from '../../../utils/adminConsole';
import { EmptyState, ErrorNotice, inputClass, LoadingBlock, Pill, primaryButton, RefreshButton, toolbarButton, Tone } from '../console/AdminConsoleUi';
import { SubscriptionForm } from './SubscriptionsView';
import { isTrialLead, TrialRequestPanel, TutorContact } from './TrialRequestPanel';

const STATUS_TONE: Record<string, Tone> = { new: 'amber', contacted: 'blue', matched: 'blue', trial: 'green', subscribed: 'green', lost: 'slate' };

const leadSummary = (l: MatchingLead) => [
  ...(l.details.childName ? [`الطالب: ${l.details.childName}${l.childAge ? ` (${toArabicDigits(l.childAge)} سنين)` : ''}`] : []),
  ...describeMatchRequest({
    track: (l.track || 'school') as MatchTrack,
    stageId: l.details.stageId,
    subjectId: l.details.subjectId,
    quranLevelId: l.quranLevelId || l.details.quranLevelId,
    quranAgeGroupId: l.quranAgeGroupId || undefined,
    format: l.format,
    budget: l.details.budget,
    days: (l.details.days || '').split(',').filter(Boolean),
    period: l.details.period,
    tutorGender: (l.details.tutorGender || '') as MatchGender,
    notes: l.details.notes,
    childAge: l.details.childName ? undefined : l.childAge ? String(l.childAge) : undefined,
  }),
  ...(l.details.gradeLabel ? [`الصف: ${l.details.gradeLabel}`] : []),
  ...(l.details.goal ? [`الهدف: ${l.details.goal}`] : []),
];

/** Trial request still waiting for the team (no confirmed trial yet). */
const isPendingTrial = (l: MatchingLead) =>
  isTrialLead(l) && !(l.trial && l.trial.status !== 'cancelled') && !['subscribed', 'lost'].includes(l.status);

const parentWa = (l: MatchingLead, text: string) => buildWhatsAppUrl(text, toWhatsAppNumber(l.countryCode, l.phone));

// ---------------------------------------------------------------------------
// New lead (from WhatsApp / Messenger / phone)
// ---------------------------------------------------------------------------
const NewLeadForm: React.FC<{ onDone: () => void; onCancel: () => void }> = ({ onDone, onCancel }) => {
  const [f, setF] = useState({
    guardianName: '', countryCode: '+20', phone: '', channel: 'whatsapp', track: 'school' as MatchTrack, format: 'any' as MatchFormat,
    childAge: '', stageId: '', subjectId: '', quranLevelId: '', quranAgeGroupId: '', budget: '', period: '', tutorGender: '', notes: '',
  });
  const [days, setDays] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      await MatchingService.saveLead({
        guardianName: f.guardianName, countryCode: f.countryCode, phone: f.phone, channel: f.channel, track: f.track, format: f.format,
        childAge: f.childAge, quranLevelId: f.track === 'quran' ? f.quranLevelId : '', quranAgeGroupId: f.track === 'quran' ? f.quranAgeGroupId : '',
        details: { stageId: f.stageId, subjectId: f.subjectId, quranLevelId: f.quranLevelId, budget: f.budget, period: f.period,
          tutorGender: f.tutorGender, days: days.join(','), notes: f.notes },
      });
      onDone();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="bg-white rounded-3xl border border-[#0D4E8B]/30 p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-['Cairo'] font-extrabold text-[#1F2A44]">طلب جديد (من واتساب / ماسنجر / تليفون)</h3>
        <button type="button" onClick={onCancel} className="p-2 rounded-xl hover:bg-slate-100 cursor-pointer" aria-label="إغلاق"><X className="w-4 h-4" /></button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input className={inputClass} placeholder="اسم ولي الأمر" value={f.guardianName} onChange={set('guardianName')} />
        <div className="grid grid-cols-[90px_1fr] gap-2" dir="ltr">
          <input className={inputClass} value={f.countryCode} onChange={set('countryCode')} />
          <input className={inputClass} placeholder="رقم الموبايل" value={f.phone} onChange={set('phone')} />
        </div>
        <select className={inputClass} value={f.channel} onChange={set('channel')}>
          {['whatsapp', 'messenger', 'phone', 'other'].map((c) => <option key={c} value={c}>{CHANNEL_LABELS[c]}</option>)}
        </select>
        <select className={inputClass} value={f.track} onChange={set('track')}>
          <option value="school">مناهج</option><option value="quran">قرآن</option>
        </select>
        {f.track === 'school' ? (
          <>
            <select className={inputClass} value={f.stageId} onChange={set('stageId')}><option value="">المرحلة</option>{STAGE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
            <select className={inputClass} value={f.subjectId} onChange={set('subjectId')}><option value="">المادة</option>{SUBJECT_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
          </>
        ) : (
          <>
            <select className={inputClass} value={f.quranLevelId} onChange={set('quranLevelId')}><option value="">المستوى</option>{QURAN_LEVEL_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
            <select className={inputClass} value={f.quranAgeGroupId} onChange={set('quranAgeGroupId')}><option value="">السن</option>{QURAN_AGE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
          </>
        )}
        <select className={inputClass} value={f.format} onChange={set('format')}>{FORMAT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        <select className={inputClass} value={f.budget} onChange={set('budget')}><option value="">الميزانية</option>{BUDGET_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        <input className={inputClass} placeholder="سن الطالب" value={f.childAge} onChange={set('childAge')} />
        <select className={inputClass} value={f.period} onChange={set('period')}><option value="">الفترة</option>{PERIOD_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
        <select className={inputClass} value={f.tutorGender} onChange={set('tutorGender')}>{GENDER_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label === 'مش فارقة' ? 'معلم/معلمة: مش فارقة' : o.label}</option>)}</select>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {DAY_OPTIONS.map((d) => (
          <button key={d.id} type="button" onClick={() => setDays(days.includes(d.id) ? days.filter((x) => x !== d.id) : [...days, d.id])}
            className={`px-3 h-9 rounded-xl text-xs font-bold border cursor-pointer ${days.includes(d.id) ? 'bg-[#0D4E8B] text-white border-[#0D4E8B]' : 'bg-white border-[#CBD5E1]'}`}>{d.label}</button>
        ))}
      </div>
      <textarea className={`${inputClass} h-auto py-2 min-h-[60px]`} placeholder="ملاحظات عن الطالب" value={f.notes} onChange={set('notes')} />
      {err && <p className="text-sm text-rose-700 font-bold">{err}</p>}
      <button type="button" onClick={save} disabled={busy} className={primaryButton}>حفظ الطلب</button>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Match panel for one lead
// ---------------------------------------------------------------------------
const MatchPanel: React.FC<{ lead: MatchingLead; canEdit: boolean; onSaved: () => void }> = ({ lead, canEdit, onSaved }) => {
  const [results, setResults] = useState<MatchResult[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [selected, setSelected] = useState<string[]>(lead.proposed.map((p) => p.id));
  const [subFor, setSubFor] = useState<MatchResult | null>(null);
  const run = async () => {
    setError(null);
    try {
      setResults(await MatchingService.match({
        track: lead.track, subjectId: lead.details.subjectId, stageId: lead.details.stageId,
        quranLevelId: lead.quranLevelId || lead.details.quranLevelId, budget: lead.details.budget,
        format: lead.format, tutorGender: lead.details.tutorGender, period: lead.details.period,
        days: (lead.details.days || '').split(',').filter(Boolean),
      }));
    } catch (e) { setError(e); }
  };
  useEffect(() => { run(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [lead.id]);

  const saveProposals = async () => {
    await MatchingService.saveLead({ id: lead.id, proposedTutorIds: selected, status: lead.status === 'new' || lead.status === 'contacted' ? 'matched' : lead.status });
    onSaved();
  };
  const chosen = (results || []).filter((r) => selected.includes(r.id));
  const parentMsg = [
    `أهلًا ${lead.guardianName} 👋 ده فريق شاطر كلاسيز.`,
    'رشّحنالك المعلمين دول حسب طلبك:',
    ...chosen.map((r, i) => `${toArabicDigits(i + 1)}. ${r.honorific} ${r.name} — ${PUBLIC_SITE_URL}/#tutor/${r.id}`),
    '',
    'تحب نحجزلك حصة تجريبية مع مين فيهم؟ وإيه المعاد اللي يناسبك؟',
  ].join('\n');
  const tutorMsg = (r: MatchResult) => [
    `أهلًا ${r.honorific} ${r.name}، ده فريق شاطر كلاسيز 🌿`,
    'عندنا طلب ممكن يناسبك:',
    ...leadSummary(lead).filter((x) => !x.startsWith('الميزانية')),
    '',
    'متاح؟ وإيه المواعيد اللي تقدر فيها؟',
  ].join('\n');

  return (
    <div className="mt-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="font-['Cairo'] font-extrabold text-sm text-[#1F2A44] flex items-center gap-1.5"><Sparkles className="w-4 h-4 text-[#0D4E8B]" /> أنسب المعلمين للطلب ده</p>
        <RefreshButton onClick={run} />
      </div>
      {error ? <ErrorNotice error={error} onRetry={run} /> : !results ? <LoadingBlock label="بندوّر على الأنسب…" /> : results.length === 0 ? (
        <p className="text-sm text-[#64748B]">مفيش معلمين مطابقين. جرّب تفتح الطلب وتشيل شرط (مثلًا معلم/معلمة).</p>
      ) : (
        <ul className="space-y-2">
          {results.slice(0, 8).map((r) => (
            <li key={r.id} className="bg-white rounded-2xl border border-[#E2E8F0] p-3 flex flex-col sm:flex-row sm:items-center gap-2">
              <label className="flex items-start gap-2 flex-1 min-w-0 cursor-pointer">
                {canEdit && <input type="checkbox" className="mt-1" checked={selected.includes(r.id)}
                  onChange={() => setSelected(selected.includes(r.id) ? selected.filter((x) => x !== r.id) : [...selected, r.id])} />}
                <span className="min-w-0">
                  <span className="font-bold text-[#1F2A44]">{r.honorific} {r.name}</span>
                  {!r.published && <span className="ms-2"><Pill tone="amber">مش منشور</Pill></span>}
                  <span className="ms-2 text-xs text-[#64748B]">نقاط {toArabicDigits(r.score)}</span>
                  <span className="block text-xs text-[#475569]">
                    {r.price ? `سعره ${toArabicDigits(r.price)} ج` : 'سعره مش متسجل'}{r.minPrice ? ` (أقل ${toArabicDigits(r.minPrice)})` : ''}
                    {r.activeStudents ? ` · ${toArabicDigits(r.activeStudents)} طالب حالي` : ''}
                    {summarizeAvailability(r.availability) ? ` · ${summarizeAvailability(r.availability)}` : ''}
                  </span>
                  {r.strengths && <span className="block text-xs text-[#0D4E8B]">⭐ {r.strengths}</span>}
                  <span className="flex flex-wrap gap-1 mt-1">{r.reasons.map((x) => <Pill key={x} tone={x.includes('أغلى') || x.includes('مش متكمّل') ? 'amber' : 'green'}>{x}</Pill>)}</span>
                </span>
              </label>
              <div className="flex gap-2 shrink-0">
                {r.whatsapp && (
                  <a href={buildWhatsAppUrl(tutorMsg(r), toWhatsAppNumber(r.countryCode, r.whatsapp))} target="_blank" rel="noopener noreferrer"
                    className={`${toolbarButton} text-emerald-700`}><MessageCircle className="w-4 h-4" /> كلّم المعلم</a>
                )}
                {canEdit && <button type="button" className={toolbarButton} onClick={() => setSubFor(r)}><UserCheck className="w-4 h-4" /> اشترك معاه</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {canEdit && results && results.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={primaryButton} onClick={saveProposals} disabled={!selected.length}>احفظ الترشيحات ({toArabicDigits(selected.length)})</button>
          {chosen.length > 0 && (
            <a className={`${toolbarButton} text-emerald-700`} href={parentWa(lead, parentMsg)} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="w-4 h-4" /> ابعت الترشيحات لولي الأمر
            </a>
          )}
        </div>
      )}
      {subFor && (
        <SubscriptionForm
          initial={{ leadId: lead.id, tutorId: subFor.id, tutorName: `${subFor.honorific} ${subFor.name}`, guardianName: lead.guardianName,
            studentName: lead.details.childName || '', format: lead.format === 'group' ? 'group' : 'private', tutorRate: subFor.price || undefined,
            subjectLabel: leadSummary(lead).find((x) => x.startsWith('القسم: '))?.replace('القسم: ', '') }}
          onCancel={() => setSubFor(null)}
          onSaved={() => { setSubFor(null); onSaved(); }}
        />
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Board
// ---------------------------------------------------------------------------
export const MatchingLeadsBoard: React.FC<{ canEdit: boolean; myEmail?: string | null }> = ({ canEdit, myEmail }) => {
  const [leads, setLeads] = useState<MatchingLead[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [status, setStatus] = useState<string>('open');
  const [track, setTrack] = useState<string>('');
  const [q, setQ] = useState('');
  const [mine, setMine] = useState(false);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editNotes, setEditNotes] = useState<Record<string, string>>({});
  const [tutorContacts, setTutorContacts] = useState<Record<string, TutorContact>>({});
  useEffect(() => {
    MatchingService.tutors()
      .then((rows) => setTutorContacts(Object.fromEntries(rows.map((t) => [t.id, { whatsapp: t.whatsapp, countryCode: t.countryCode, honorific: t.honorific, name: t.name }]))))
      .catch(() => undefined);
  }, []);

  const load = async () => {
    setError(null);
    try { setLeads(await MatchingService.listLeads()); } catch (e) { setError(e); }
  };
  useEffect(() => { load(); }, []);

  const counts = useMemo(() => {
    const c: Record<string, number> = { open: 0, trialreq: 0 };
    (leads || []).forEach((l) => {
      c[l.status] = (c[l.status] || 0) + 1;
      if (!['subscribed', 'lost'].includes(l.status)) c.open++;
      if (isPendingTrial(l)) c.trialreq++;
    });
    return c;
  }, [leads]);

  const list = useMemo(() => (leads || []).filter((l) =>
    (status === 'all' || (status === 'open' ? !['subscribed', 'lost'].includes(l.status)
      : status === 'trialreq' ? isPendingTrial(l) : l.status === status)) &&
    (!track || l.track === track) && (!mine || l.assignedTo === myEmail) &&
    (!q.trim() || `${l.guardianName} ${l.phone} ${l.code} ${l.notes || ''}`.includes(q.trim()))
  ), [leads, status, track, q, mine, myEmail]);

  const update = async (id: string, patch: Record<string, unknown>) => {
    try { await MatchingService.saveLead({ id, ...patch }); await load(); } catch (e) { setError(e); }
  };

  if (error && !leads) return <ErrorNotice error={error} onRetry={load} />;
  if (!leads) return <LoadingBlock />;

  const statusTabs = [{ value: 'open', label: 'شغالين' }, { value: 'trialreq', label: 'طلبات تجربة مستنية تأكيد' }, ...LEAD_STATUS_ORDER.map((s) => ({ value: s, label: LEAD_STATUS_LABELS[s] })), { value: 'all', label: 'الكل' }];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        {canEdit && <button type="button" className={primaryButton} onClick={() => setAdding(true)}><Plus className="w-4 h-4" /> طلب جديد</button>}
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 absolute top-3.5 right-3 text-[#94A3B8]" />
          <input className={`${inputClass} pr-9`} placeholder="بحث بالاسم أو الرقم أو كود الطلب" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className={`${inputClass} w-auto`} value={track} onChange={(e) => setTrack(e.target.value)}>
          <option value="">كل الأقسام</option><option value="school">مناهج</option><option value="quran">قرآن</option>
        </select>
        <label className="flex items-center gap-1.5 text-sm font-bold text-[#1F2A44]"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> طلباتي</label>
        <RefreshButton onClick={load} />
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {statusTabs.map((t) => (
          <button key={t.value} type="button" onClick={() => setStatus(t.value)}
            className={`shrink-0 h-9 px-3 rounded-full text-xs font-bold cursor-pointer ${status === t.value ? 'bg-[#0D4E8B] text-white' : 'bg-white border border-[#E2E8F0] text-[#1F2A44]'}`}>
            {t.label} {counts[t.value] ? <span className="opacity-75">({toArabicDigits(counts[t.value])})</span> : null}
          </button>
        ))}
      </div>
      {adding && <NewLeadForm onCancel={() => setAdding(false)} onDone={() => { setAdding(false); load(); }} />}
      {error ? <ErrorNotice error={error} /> : null}

      {list.length === 0 ? (
        <EmptyState icon={<MessageCircle className="w-6 h-6" />} title="مفيش طلبات هنا" hint="الطلبات اللي بتيجي من فورم «رشّحولي معلم» في الموقع، أو اللي تضيفها من واتساب، بتظهر هنا." />
      ) : (
        <ul className="space-y-2.5">
          {list.map((l) => {
            const overdue = l.nextFollowUpAt && new Date(l.nextFollowUpAt) < new Date();
            return (
              <li key={l.id} className="bg-white rounded-3xl border border-[#E2E8F0] p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-['Cairo'] font-extrabold text-[#1F2A44]">
                      {l.guardianName} <span className="text-xs font-normal text-[#64748B]" dir="ltr">{l.countryCode}{l.phone}</span>
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {l.code} · {CHANNEL_LABELS[l.channel] || l.channel} · {formatAdminDateTime(l.createdAt, { withTime: true })}
                      {l.tutorName ? ` · سأل عن ${l.tutorName}` : ''}{l.utmCampaign ? ` · حملة ${l.utmCampaign}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Pill tone={STATUS_TONE[l.status]}>{LEAD_STATUS_LABELS[l.status] || l.status}</Pill>
                    <Pill tone={l.track === 'quran' ? 'green' : 'blue'}>{l.track === 'quran' ? 'قرآن' : 'مناهج'}</Pill>
                    {l.format === 'group' && <Pill tone="amber">مجموعة</Pill>}
                    {overdue && <Pill tone="rose">متابعة متأخرة</Pill>}
                    {isPendingTrial(l) && <Pill tone="amber">تجربة مستنية تأكيد</Pill>}
                  </div>
                </div>
                <ul className="mt-2 text-sm text-[#475569] space-y-0.5">{leadSummary(l).map((x) => <li key={x}>{x}</li>)}</ul>
                {isTrialLead(l) && (
                  <TrialRequestPanel lead={l} canEdit={canEdit} tutor={l.tutorId ? tutorContacts[l.tutorId] : null} onChanged={load} />
                )}
                {l.proposed.length > 0 && <p className="mt-1 text-xs text-[#0D4E8B] font-bold">اترشّح: {l.proposed.map((p) => p.name).join('، ')}</p>}
                <p className="mt-1 text-xs text-[#64748B]">مسؤول: {l.assignedTo || 'محدش لسه'}</p>

                <div className="mt-3 flex flex-wrap gap-2 items-center">
                  <a className={`${toolbarButton} text-emerald-700`} target="_blank" rel="noopener noreferrer"
                    href={parentWa(l, `أهلًا ${l.guardianName} 👋 ده فريق شاطر كلاسيز بخصوص طلبك (${l.code}).`)}><MessageCircle className="w-4 h-4" /> واتساب ولي الأمر</a>
                  <button type="button" className={toolbarButton} onClick={() => setOpenId(openId === l.id ? null : l.id)}><Sparkles className="w-4 h-4" /> رشّح معلمين</button>
                  {canEdit && (
                    <>
                      <select aria-label="الحالة" className={`${inputClass} w-auto`} value={l.status} onChange={(e) => update(l.id, { status: e.target.value })}>
                        {LEAD_STATUS_ORDER.map((s) => <option key={s} value={s}>{LEAD_STATUS_LABELS[s]}</option>)}
                      </select>
                      {myEmail && l.assignedTo !== myEmail && (
                        <button type="button" className={toolbarButton} onClick={() => update(l.id, { assignedTo: myEmail })}>استلمه</button>
                      )}
                      <label className="flex items-center gap-1 text-xs font-bold text-[#475569]">
                        <CalendarClock className="w-4 h-4" />
                        <input type="date" className={`${inputClass} w-auto h-9`} value={l.nextFollowUpAt ? l.nextFollowUpAt.slice(0, 10) : ''}
                          onChange={(e) => update(l.id, { nextFollowUpAt: e.target.value ? `${e.target.value}T09:00:00+02:00` : '' })} />
                      </label>
                    </>
                  )}
                </div>
                {canEdit && (
                  <div className="mt-2 flex gap-2">
                    <input className={inputClass} placeholder="ملاحظات الفريق" value={editNotes[l.id] ?? l.notes ?? ''}
                      onChange={(e) => setEditNotes({ ...editNotes, [l.id]: e.target.value })} />
                    {editNotes[l.id] !== undefined && editNotes[l.id] !== (l.notes ?? '') && (
                      <button type="button" className={toolbarButton} onClick={() => update(l.id, { notes: editNotes[l.id] })}>حفظ</button>
                    )}
                  </div>
                )}
                {openId === l.id && <MatchPanel lead={l} canEdit={canEdit} onSaved={load} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
