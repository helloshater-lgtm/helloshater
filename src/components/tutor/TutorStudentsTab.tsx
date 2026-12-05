import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, Users } from 'lucide-react';
import { SESSION_STATUS_LABELS, TutorWorkService } from '../../services/matchingService';
import { formatMoney, recentMonths } from '../../utils/matching';
import { toArabicDigits } from '../../utils/formatters';

type Students = Awaited<ReturnType<typeof TutorWorkService.myStudents>>['students'];
type Month = Awaited<ReturnType<typeof TutorWorkService.myMonth>>;

const card = 'bg-white rounded-3xl border border-[#E2E8F0] p-4 sm:p-5 shadow-xs';
const btn = "min-h-[44px] px-4 rounded-2xl text-sm font-['Cairo'] font-extrabold cursor-pointer disabled:opacity-50";
const cairoToday = () => new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);

const ERRORS: Record<string, string> = {
  BAD_DATE: 'التاريخ لازم يكون النهارده أو في آخر ٤٠ يوم.',
  SESSION_ALREADY_CONFIRMED: 'الحصة دي اتأكدت من فريق شاطر ومينفعش تتعدل.',
  SUBSCRIPTION_FORBIDDEN: 'الطالب ده مش في قايمتك.',
};
const friendly = (e: any) => {
  const m = String(e?.message || '');
  const k = Object.keys(ERRORS).find((x) => m.includes(x));
  return k ? ERRORS[k] : 'حصلت مشكلة، جرّب تاني.';
};

/** «طلابي وحصصي»: tutor logs each session; the team confirms; monthly pay is computed from confirmed sessions. */
export const TutorStudentsTab: React.FC = () => {
  const months = useMemo(() => recentMonths(4), []);
  const [month, setMonth] = useState(months[0].value);
  const [students, setStudents] = useState<Students | null>(null);
  const [data, setData] = useState<Month | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [date, setDate] = useState(cairoToday());
  const [status, setStatus] = useState('done');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setError(null);
    try {
      const [s, m] = await Promise.all([TutorWorkService.myStudents(), TutorWorkService.myMonth(month)]);
      setStudents(s.students); setData(m);
    } catch (e) { setError(friendly(e)); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [month]);

  // Groups: one tap selects all students of the group.
  const groups = useMemo(() => {
    const g = new Map<string, { title: string; ids: string[] }>();
    (students || []).forEach((s) => {
      if (!s.groupId) return;
      const cur = g.get(s.groupId) || { title: s.groupTitle || 'مجموعة', ids: [] };
      cur.ids.push(s.id); g.set(s.groupId, cur);
    });
    return Array.from(g.values());
  }, [students]);

  const log = async () => {
    setBusy(true); setError(null); setNotice(null);
    try {
      const r = await TutorWorkService.logSession(picked, date, status, notes);
      setNotice(`اتسجّل ${toArabicDigits(r.logged)} ${r.logged === 1 ? 'حصة' : 'حصص'} ✅ فريق شاطر هيأكدها.`);
      setPicked([]); setNotes('');
      await load();
    } catch (e) { setError(friendly(e)); } finally { setBusy(false); }
  };

  if (!students || !data) {
    return error ? <p className={`${card} text-rose-700 font-bold`}>{error}</p> : (
      <div className={`${card} flex items-center justify-center gap-2 text-[#64748B]`}><Loader2 className="w-5 h-5 animate-spin" /> جاري التحميل…</div>
    );
  }

  return (
    <div className="space-y-4" dir="rtl">
      <section className={card}>
        <h2 className="font-['Cairo'] text-lg font-extrabold text-[#1F2A44]">سجّل حصة</h2>
        <p className="text-sm text-[#64748B] mb-3">بعد كل حصة اختار الطالب (أو المجموعة) وسجّلها. مرتبك آخر الشهر بيتحسب من الحصص اللي فريق شاطر أكدها — وحصة غياب الطالب بتتحسبلك.</p>
        {students.length === 0 ? (
          <div className="py-6 text-center text-[#64748B] space-y-2">
            <Users className="w-8 h-8 mx-auto" />
            <p className="font-bold text-[#1F2A44]">لسه مفيش طلاب مشتركين معاك</p>
            <p className="text-sm">لما فريق شاطر يوصّلك بطالب ويشترك، هيظهر هنا.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {groups.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {groups.map((g) => (
                  <button key={g.title + g.ids[0]} type="button" onClick={() => setPicked(g.ids)}
                    className={`${btn} border border-[#0D4E8B]/40 text-[#0D4E8B] bg-[#EBF3FC]`}>كل «{g.title}» ({toArabicDigits(g.ids.length)})</button>
                ))}
              </div>
            )}
            <ul className="divide-y divide-[#F1F5F9]">
              {students.map((s) => (
                <li key={s.id}>
                  <label className="py-2 flex items-center gap-3 cursor-pointer">
                    <input type="checkbox" className="w-5 h-5" checked={picked.includes(s.id)}
                      onChange={() => setPicked(picked.includes(s.id) ? picked.filter((x) => x !== s.id) : [...picked, s.id])} />
                    <span className="flex-1 min-w-0">
                      <span className="font-bold text-[#1F2A44]">{s.studentName}</span>
                      <span className="block text-xs text-[#64748B]">
                        {s.format === 'group' ? `مجموعة ${s.groupTitle || ''}` : 'فردي'}{s.subjectLabel ? ` · ${s.subjectLabel}` : ''} ·
                        {' '}{toArabicDigits(s.monthDone)} من {toArabicDigits(s.sessionsPerMonth)} حصص الشهر ده
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input type="date" max={cairoToday()} value={date} onChange={(e) => setDate(e.target.value)}
                className="h-11 rounded-2xl border border-[#CBD5E1] px-3 text-sm" aria-label="تاريخ الحصة" />
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-11 rounded-2xl border border-[#CBD5E1] px-3 text-sm" aria-label="حالة الحصة">
                {Object.entries(SESSION_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} placeholder="ملاحظة (اختياري)"
                className="h-11 rounded-2xl border border-[#CBD5E1] px-3 text-sm" />
            </div>
            {error && <p className="text-sm font-bold text-rose-700">{error}</p>}
            {notice && <p className="text-sm font-bold text-emerald-700">{notice}</p>}
            <button type="button" disabled={!picked.length || busy} onClick={log} className={`${btn} w-full bg-[#0D4E8B] text-white`}>
              {busy ? 'جاري التسجيل…' : `سجّل الحصة (${toArabicDigits(picked.length)})`}
            </button>
          </div>
        )}
      </section>

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="font-['Cairo'] text-lg font-extrabold text-[#1F2A44]">حساب الشهر</h2>
          <select value={month} onChange={(e) => setMonth(e.target.value)} className="h-10 rounded-2xl border border-[#CBD5E1] px-3 text-sm" aria-label="الشهر">
            {months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2 mb-3">
          <div className="rounded-2xl bg-emerald-50 p-3">
            <p className="text-xs font-bold text-emerald-800">مؤكد</p>
            <p className="font-['Cairo'] text-xl font-extrabold text-emerald-900">{formatMoney(data.confirmedAmount)}</p>
          </div>
          <div className="rounded-2xl bg-amber-50 p-3">
            <p className="text-xs font-bold text-amber-800">مستني تأكيد</p>
            <p className="font-['Cairo'] text-xl font-extrabold text-amber-900">{formatMoney(data.pendingAmount)}</p>
          </div>
        </div>
        {data.payout && (
          <p className="mb-3 text-sm font-bold text-emerald-800 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> اتصرفلك {formatMoney(data.payout.amount)}
          </p>
        )}
        {data.sessions.length === 0 ? (
          <p className="text-sm text-[#64748B]">مفيش حصص متسجلة في الشهر ده.</p>
        ) : (
          <ul className="divide-y divide-[#F1F5F9] text-sm">
            {data.sessions.map((x) => (
              <li key={x.id} className="py-2 flex items-center justify-between gap-2">
                <span><b>{x.studentName}</b> <span className="text-[#64748B]">· {toArabicDigits(x.date)} · {SESSION_STATUS_LABELS[x.status]}</span></span>
                <span className={`text-xs font-bold ${x.confirmed ? 'text-emerald-700' : 'text-amber-700'}`}>{x.confirmed ? 'مؤكدة' : 'مستنية'}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
