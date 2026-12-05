import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Plus, Wallet, X } from 'lucide-react';
import {
  InternalTutorRow,
  MatchingService,
  PAYMENT_METHOD_LABELS,
  PayoutRow,
  SESSION_STATUS_LABELS,
  SessionRow,
  Subscription,
} from '../../../services/matchingService';
import { formatMoney, recentMonths } from '../../../utils/matching';
import { toArabicDigits } from '../../../utils/formatters';
import { Card, EmptyState, ErrorNotice, inputClass, LoadingBlock, Pill, primaryButton, RefreshButton, StatTile, toolbarButton } from '../console/AdminConsoleUi';

const todayIso = () => new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);

// ---------------------------------------------------------------------------
// Subscription form (also used from a lead's match panel)
// ---------------------------------------------------------------------------
export interface SubscriptionDraft {
  id?: string;
  leadId?: string;
  tutorId?: string;
  tutorName?: string;
  studentName?: string;
  guardianName?: string;
  phone?: string;
  format?: 'private' | 'group';
  subjectLabel?: string;
  sessionsPerMonth?: number;
  parentPrice?: number;
  tutorRate?: number;
  status?: string;
  notes?: string;
}

export const SubscriptionForm: React.FC<{
  initial: SubscriptionDraft;
  tutors?: InternalTutorRow[];
  onSaved: () => void;
  onCancel: () => void;
}> = ({ initial, tutors, onSaved, onCancel }) => {
  const [d, setD] = useState<SubscriptionDraft>({ format: 'private', sessionsPerMonth: 8, status: 'active', ...initial });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const num = (k: keyof SubscriptionDraft) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setD({ ...d, [k]: e.target.value === '' ? undefined : Number(e.target.value.replace(/[٠-٩]/g, (x) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(x)))) });
  const txt = (k: keyof SubscriptionDraft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setD({ ...d, [k]: e.target.value });
  const margin = (d.parentPrice || 0) - (d.tutorRate || 0);
  const save = async () => {
    setBusy(true); setErr(null);
    try { await MatchingService.saveSubscription({ ...d }); onSaved(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="bg-white rounded-2xl border border-[#0D4E8B]/30 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="font-['Cairo'] font-extrabold text-[#1F2A44]">{d.id ? 'تعديل الاشتراك' : `اشتراك جديد${d.tutorName ? ` مع ${d.tutorName}` : ''}`}</p>
        <button type="button" onClick={onCancel} className="p-2 rounded-xl hover:bg-slate-100 cursor-pointer" aria-label="إغلاق"><X className="w-4 h-4" /></button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {tutors && !initial.tutorName && (
          <select className={inputClass} value={d.tutorId || ''} onChange={txt('tutorId')}>
            <option value="">اختار المعلم</option>
            {tutors.map((t) => <option key={t.id} value={t.id}>{t.honorific} {t.name}</option>)}
          </select>
        )}
        <input className={inputClass} placeholder="اسم الطالب" value={d.studentName || ''} onChange={txt('studentName')} />
        <input className={inputClass} placeholder="ولي الأمر" value={d.guardianName || ''} onChange={txt('guardianName')} />
        {!d.leadId && <input className={inputClass} placeholder="موبايل ولي الأمر" value={d.phone || ''} onChange={txt('phone')} dir="ltr" />}
        <input className={inputClass} placeholder="المادة / المستوى" value={d.subjectLabel || ''} onChange={txt('subjectLabel')} />
        <select className={inputClass} value={d.format} onChange={txt('format')}>
          <option value="private">فردي</option><option value="group">مجموعة</option>
        </select>
        <label className="text-xs font-bold text-[#475569] space-y-1">عدد الحصص في الشهر
          <input className={inputClass} inputMode="numeric" value={d.sessionsPerMonth ?? ''} onChange={num('sessionsPerMonth')} />
        </label>
        <label className="text-xs font-bold text-[#475569] space-y-1">ولي الأمر يدفع للحصة
          <input className={inputClass} inputMode="numeric" value={d.parentPrice ?? ''} onChange={num('parentPrice')} />
        </label>
        <label className="text-xs font-bold text-[#475569] space-y-1">المعلم ياخد عن الحصة
          <input className={inputClass} inputMode="numeric" value={d.tutorRate ?? ''} onChange={num('tutorRate')} />
        </label>
        {d.id && (
          <select className={inputClass} value={d.status} onChange={txt('status')}>
            <option value="active">شغال</option><option value="paused">متوقف مؤقتًا</option><option value="ended">خلص</option>
          </select>
        )}
      </div>
      <p className="text-xs text-[#475569]">
        المطلوب من ولي الأمر في الشهر: <b>{formatMoney((d.parentPrice || 0) * (d.sessionsPerMonth || 0))}</b> ·
        هامش المنصة في الحصة: <b className={margin < 0 ? 'text-rose-700' : 'text-emerald-700'}>{formatMoney(margin)}</b>
      </p>
      {err && <p className="text-sm text-rose-700 font-bold">{err}</p>}
      <button type="button" className={primaryButton} onClick={save} disabled={busy || (!d.tutorId && !d.id)}>حفظ</button>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Subscriptions + payments + sessions
// ---------------------------------------------------------------------------
export const SubscriptionsView: React.FC<{ canEdit: boolean }> = ({ canEdit }) => {
  const months = useMemo(() => recentMonths(6), []);
  const [month, setMonth] = useState(months[0].value);
  const [subs, setSubs] = useState<Subscription[] | null>(null);
  const [sessions, setSessions] = useState<SessionRow[] | null>(null);
  const [tutors, setTutors] = useState<InternalTutorRow[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [form, setForm] = useState<SubscriptionDraft | null>(null);
  const [payFor, setPayFor] = useState<Subscription | null>(null);
  const [pay, setPay] = useState({ amount: '', method: 'instapay', reference: '' });
  const [picked, setPicked] = useState<string[]>([]);
  const [view, setView] = useState<'subs' | 'sessions'>('subs');

  const load = async () => {
    setError(null);
    try {
      const [s, x] = await Promise.all([MatchingService.subscriptions(month), MatchingService.monthSessions(month)]);
      setSubs(s); setSessions(x); setPicked([]);
    } catch (e) { setError(e); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [month]);
  useEffect(() => { MatchingService.tutors().then(setTutors).catch(() => undefined); }, []);

  const savePayment = async () => {
    if (!payFor) return;
    try {
      await MatchingService.recordPayment({ subscriptionId: payFor.id, amount: Number(pay.amount), method: pay.method, reference: pay.reference, month });
      setPayFor(null); setPay({ amount: '', method: 'instapay', reference: '' }); load();
    } catch (e) { setError(e); }
  };
  const logToday = async (s: Subscription) => {
    try { await MatchingService.logSession(s.id, todayIso()); load(); } catch (e) { setError(e); }
  };
  const confirm = async (ids: string[], ok = true) => {
    try { await MatchingService.confirmSessions(ids, ok); load(); } catch (e) { setError(e); }
  };

  if (error && !subs) return <ErrorNotice error={error} onRetry={load} />;
  if (!subs || !sessions) return <LoadingBlock />;

  const active = subs.filter((s) => s.status === 'active');
  const due = active.reduce((a, s) => a + s.monthDue, 0);
  const paid = subs.reduce((a, s) => a + s.monthPaid, 0);
  const pending = sessions.filter((s) => !s.confirmed);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center">
        <select className={`${inputClass} w-auto`} value={month} onChange={(e) => setMonth(e.target.value)}>
          {months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
        <div className="inline-flex p-1 rounded-2xl bg-[#F1F5F9]">
          {(['subs', 'sessions'] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)} className={`min-h-[36px] px-3.5 rounded-xl text-sm font-bold cursor-pointer ${view === v ? 'bg-white text-[#0D4E8B]' : 'text-[#64748B]'}`}>
              {v === 'subs' ? 'الاشتراكات' : `الحصص${pending.length ? ` (${toArabicDigits(pending.length)} مستنية تأكيد)` : ''}`}
            </button>
          ))}
        </div>
        {canEdit && view === 'subs' && <button type="button" className={primaryButton} onClick={() => setForm({})}><Plus className="w-4 h-4" /> اشتراك جديد</button>}
        <RefreshButton onClick={load} />
      </div>
      {error ? <ErrorNotice error={error} /> : null}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <StatTile label="اشتراكات شغالة" value={toArabicDigits(active.length)} />
        <StatTile label="المفروض يتحصّل الشهر" value={formatMoney(due)} />
        <StatTile label="اتحصّل فعلًا" value={formatMoney(paid)} tone="green" />
        <StatTile label="حصص الشهر" value={toArabicDigits(sessions.filter((s) => s.status === 'done' || s.status === 'student_absent').length)} />
      </div>

      {form && <SubscriptionForm initial={form} tutors={tutors} onCancel={() => setForm(null)} onSaved={() => { setForm(null); load(); }} />}

      {view === 'subs' ? (
        subs.length === 0 ? (
          <EmptyState icon={<Wallet className="w-6 h-6" />} title="مفيش اشتراكات لسه" hint="لما ولي أمر يوافق على معلم، اعمله اشتراك من هنا أو من زرار «اشترك معاه» في الطلب." />
        ) : (
          <ul className="space-y-2">
            {subs.map((s) => (
              <li key={s.id} className="bg-white rounded-2xl border border-[#E2E8F0] p-3 space-y-2">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#1F2A44]">{s.studentName} <span className="text-xs font-normal text-[#64748B]">مع {s.tutorName}</span></p>
                    <p className="text-xs text-[#64748B]">
                      {s.format === 'group' ? `مجموعة${s.groupTitle ? ` «${s.groupTitle}»` : ''}` : 'فردي'}{s.subjectLabel ? ` · ${s.subjectLabel}` : ''} ·
                      {' '}{toArabicDigits(s.sessionsPerMonth)} حصص/شهر · ولي الأمر {formatMoney(s.parentPrice)} · المعلم {formatMoney(s.tutorRate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Pill tone={s.status === 'active' ? 'green' : 'slate'}>{s.status === 'active' ? 'شغال' : s.status === 'paused' ? 'متوقف' : 'خلص'}</Pill>
                    <Pill tone={s.monthPaid >= s.monthDue && s.monthDue > 0 ? 'green' : 'amber'}>دفع {formatMoney(s.monthPaid)} من {formatMoney(s.monthDue)}</Pill>
                    <Pill tone="blue">{toArabicDigits(s.monthSessions)} حصة الشهر</Pill>
                  </div>
                </div>
                {canEdit && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={toolbarButton} onClick={() => { setPayFor(s); setPay({ amount: String(Math.max(s.monthDue - s.monthPaid, 0) || ''), method: 'instapay', reference: '' }); }}>سجّل دفع</button>
                    {s.status === 'active' && <button type="button" className={toolbarButton} onClick={() => logToday(s)}>سجّل حصة النهارده</button>}
                    <button type="button" className={toolbarButton} onClick={() => setForm({ id: s.id, tutorId: s.tutorId, tutorName: s.tutorName, studentName: s.studentName, guardianName: s.guardianName || undefined, format: s.format, subjectLabel: s.subjectLabel || undefined, sessionsPerMonth: s.sessionsPerMonth, parentPrice: s.parentPrice, tutorRate: s.tutorRate, status: s.status, notes: s.notes || undefined, leadId: s.leadId || undefined })}>تعديل</button>
                  </div>
                )}
                {payFor?.id === s.id && (
                  <div className="flex flex-wrap gap-2 items-center bg-[#F8FAFC] rounded-xl p-2">
                    <input className={`${inputClass} w-28`} placeholder="المبلغ" inputMode="numeric" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
                    <select className={`${inputClass} w-auto`} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
                      {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <input className={`${inputClass} w-40`} placeholder="رقم العملية (اختياري)" value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} />
                    <button type="button" className={primaryButton} onClick={savePayment} disabled={!Number(pay.amount)}>حفظ</button>
                    <button type="button" className={toolbarButton} onClick={() => setPayFor(null)}>إلغاء</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )
      ) : sessions.length === 0 ? (
        <EmptyState icon={<CheckCircle2 className="w-6 h-6" />} title="مفيش حصص متسجلة الشهر ده" hint="المعلم بيسجّل كل حصة من «طلابي» في حسابه، وإنتوا تأكدوها هنا." />
      ) : (
        <Card title="حصص الشهر" subtitle="أكّد الحصص بعد ما تتأكد مع ولي الأمر. الحصص المؤكدة بس هي اللي بتتحسب في مرتب المعلم.">
          {canEdit && pending.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-3">
              <button type="button" className={primaryButton} disabled={!picked.length} onClick={() => confirm(picked)}>أكّد المختار ({toArabicDigits(picked.length)})</button>
              <button type="button" className={toolbarButton} onClick={() => setPicked(pending.map((p) => p.id))}>اختار كل المستني</button>
            </div>
          )}
          <ul className="divide-y divide-[#F1F5F9]">
            {sessions.map((x) => (
              <li key={x.id} className="py-2 flex items-center gap-2 text-sm">
                {canEdit && !x.confirmed && (
                  <input type="checkbox" checked={picked.includes(x.id)} onChange={() => setPicked(picked.includes(x.id) ? picked.filter((p) => p !== x.id) : [...picked, x.id])} />
                )}
                <span className="flex-1 min-w-0">
                  <b>{x.studentName}</b> <span className="text-[#64748B]">مع {x.tutorName} · {toArabicDigits(x.date)}</span>
                  {x.notes && <span className="block text-xs text-[#64748B]">{x.notes}</span>}
                </span>
                <Pill tone={x.status === 'done' ? 'green' : 'amber'}>{SESSION_STATUS_LABELS[x.status]}</Pill>
                {x.confirmed ? (
                  <Pill tone="blue">مؤكدة</Pill>
                ) : canEdit ? (
                  <button type="button" className={`${toolbarButton} min-h-[32px] px-2 text-xs`} onClick={() => confirm([x.id])}>أكّد</button>
                ) : <Pill tone="amber">مستنية</Pill>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Monthly payouts
// ---------------------------------------------------------------------------
export const PayoutsView: React.FC<{ canEdit: boolean }> = ({ canEdit }) => {
  const months = useMemo(() => recentMonths(6), []);
  const [month, setMonth] = useState(months[1].value);
  const [data, setData] = useState<{ collected: number; tutors: PayoutRow[] } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [payMethod, setPayMethod] = useState<Record<string, { method: string; reference: string }>>({});
  const current = month === months[0].value;

  const load = async () => {
    setError(null);
    try { setData(await MatchingService.payouts(month)); } catch (e) { setError(e); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [month]);

  const markPaid = async (t: PayoutRow) => {
    const m = payMethod[t.tutorId] || { method: 'instapay', reference: '' };
    try { await MatchingService.markPayoutPaid(t.tutorId, month, m.method, m.reference); load(); } catch (e) { setError(e); }
  };

  if (error && !data) return <ErrorNotice error={error} onRetry={load} />;
  if (!data) return <LoadingBlock />;
  const total = data.tutors.reduce((a, t) => a + t.amount, 0);
  const paidOut = data.tutors.reduce((a, t) => a + (t.paid?.amount || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center">
        <select className={`${inputClass} w-auto`} value={month} onChange={(e) => setMonth(e.target.value)}>
          {months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
        <RefreshButton onClick={load} />
      </div>
      {current && <p className="text-sm text-amber-800 bg-amber-50 rounded-2xl p-3">الشهر ده لسه مخلصش — المرتبات بتتصرف بعد ما الشهر يخلص. الأرقام دي تقديرية.</p>}
      {error ? <ErrorNotice error={error} /> : null}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <StatTile label="اتحصّل من أولياء الأمور" value={formatMoney(data.collected)} tone="green" />
        <StatTile label="مستحق للمعلمين" value={formatMoney(total)} />
        <StatTile label="اتصرف" value={formatMoney(paidOut)} />
        <StatTile label="صافي المنصة" value={formatMoney(data.collected - total)} tone={data.collected - total >= 0 ? 'green' : 'rose'} />
      </div>
      {data.tutors.length === 0 ? (
        <EmptyState icon={<Wallet className="w-6 h-6" />} title="مفيش حصص في الشهر ده" />
      ) : (
        <ul className="space-y-2">
          {data.tutors.map((t) => (
            <li key={t.tutorId} className="bg-white rounded-2xl border border-[#E2E8F0] p-3 flex flex-wrap items-center gap-2 justify-between">
              <div>
                <p className="font-bold text-[#1F2A44]">{t.tutorName}</p>
                <p className="text-xs text-[#64748B]">
                  {toArabicDigits(t.confirmedSessions)} حصة مؤكدة{t.pendingSessions ? ` · ${toArabicDigits(t.pendingSessions)} مستنية تأكيد` : ''}
                  {t.payoutMethod ? ` · يستلم على ${t.payoutMethod}${t.payoutDetails ? ` (${t.payoutDetails})` : ''}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-['Cairo'] font-extrabold text-[#1F2A44]">{formatMoney(t.amount)}</span>
                {t.paid ? (
                  <Pill tone="green">اتصرف {formatMoney(t.paid.amount)} {t.paid.method ? `· ${PAYMENT_METHOD_LABELS[t.paid.method] || t.paid.method}` : ''}</Pill>
                ) : canEdit && !current && t.amount > 0 ? (
                  <>
                    <select className={`${inputClass} w-auto h-9`} value={payMethod[t.tutorId]?.method || 'instapay'}
                      onChange={(e) => setPayMethod({ ...payMethod, [t.tutorId]: { method: e.target.value, reference: payMethod[t.tutorId]?.reference || '' } })}>
                      {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <input className={`${inputClass} w-32 h-9`} placeholder="رقم العملية" value={payMethod[t.tutorId]?.reference || ''}
                      onChange={(e) => setPayMethod({ ...payMethod, [t.tutorId]: { method: payMethod[t.tutorId]?.method || 'instapay', reference: e.target.value } })} />
                    <button type="button" className={primaryButton} onClick={() => markPaid(t)}>اتصرف</button>
                  </>
                ) : !t.paid && t.pendingSessions ? <Pill tone="amber">أكّد الحصص الأول</Pill> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
