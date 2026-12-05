import React, { useEffect, useState } from 'react';
import { MessageCircle, UsersRound } from 'lucide-react';
import { MatchingService, MatchResult, WaitlistBucket } from '../../../services/matchingService';
import { budgetLabel, buildWhatsAppUrl, toWhatsAppNumber } from '../../../utils/matching';
import { toArabicDigits } from '../../../utils/formatters';
import { EmptyState, ErrorNotice, inputClass, LoadingBlock, Pill, primaryButton, RefreshButton, toolbarButton } from '../console/AdminConsoleUi';

const TARGET = 7;

const bucketTitle = (b: WaitlistBucket) =>
  b.track === 'quran'
    ? ['قرآن', b.quranLevelName, b.quranAgeGroupName].filter(Boolean).join(' — ')
    : ['مناهج', b.subjectName, b.gradeLabel].filter(Boolean).join(' — ');

const OpenGroupForm: React.FC<{ bucket: WaitlistBucket; leadIds: string[]; onDone: () => void; onCancel: () => void }> = ({ bucket, leadIds, onDone, onCancel }) => {
  const [tutors, setTutors] = useState<MatchResult[] | null>(null);
  const [f, setF] = useState({ tutorId: '', title: bucketTitle(bucket), pricePerStudent: '', tutorRatePerStudent: '', sessionsPerMonth: '8',
    durationMinutes: '60', schedule: '', startDate: '' });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    MatchingService.match({ track: bucket.track, subjectId: bucket.subjectId || undefined, stageId: bucket.stageId || undefined,
      quranLevelId: bucket.quranLevelId || undefined, format: 'group' }).then(setTutors).catch((e) => setErr(e.message));
  }, [bucket]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      await MatchingService.openGroup({ ...f, leadIds, subjectLabel: bucketTitle(bucket), quranLevelId: bucket.quranLevelId, quranAgeGroupId: bucket.quranAgeGroupId });
      onDone();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const chosen = tutors?.find((t) => t.id === f.tutorId);
  return (
    <div className="mt-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-2">
      <p className="font-['Cairo'] font-extrabold text-sm">افتح مجموعة بـ {toArabicDigits(leadIds.length)} طالب</p>
      {!tutors ? <LoadingBlock label="بندوّر على معلمين بيقبلوا مجموعات…" /> : (
        <select className={inputClass} value={f.tutorId} onChange={(e) => {
          const t = tutors.find((x) => x.id === e.target.value);
          setF({ ...f, tutorId: e.target.value, tutorRatePerStudent: f.tutorRatePerStudent || (t?.price ? String(Math.round(t.price * 0.7)) : '') });
        }}>
          <option value="">اختار المعلم ({toArabicDigits(tutors.length)} مناسب)</option>
          {tutors.map((t) => <option key={t.id} value={t.id}>{t.honorific} {t.name}{t.price ? ` — ${t.price} ج` : ''} (نقاط {t.score})</option>)}
        </select>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <input className={`${inputClass} col-span-2`} placeholder="اسم المجموعة" value={f.title} onChange={set('title')} />
        <label className="text-xs font-bold text-[#475569] space-y-1">ولي الأمر يدفع للحصة<input className={inputClass} inputMode="numeric" value={f.pricePerStudent} onChange={set('pricePerStudent')} /></label>
        <label className="text-xs font-bold text-[#475569] space-y-1">المعلم ياخد عن الطالب<input className={inputClass} inputMode="numeric" value={f.tutorRatePerStudent} onChange={set('tutorRatePerStudent')} /></label>
        <label className="text-xs font-bold text-[#475569] space-y-1">حصص في الشهر<input className={inputClass} inputMode="numeric" value={f.sessionsPerMonth} onChange={set('sessionsPerMonth')} /></label>
        <label className="text-xs font-bold text-[#475569] space-y-1">مدة الحصة (دقيقة)<input className={inputClass} inputMode="numeric" value={f.durationMinutes} onChange={set('durationMinutes')} /></label>
        <label className="text-xs font-bold text-[#475569] space-y-1">تبدأ يوم<input type="date" className={inputClass} value={f.startDate} onChange={set('startDate')} /></label>
        <label className="text-xs font-bold text-[#475569] space-y-1">المواعيد<input className={inputClass} placeholder="السبت والتلات ٧ م" value={f.schedule} onChange={set('schedule')} /></label>
      </div>
      {err && <p className="text-sm font-bold text-rose-700">{err}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryButton} disabled={busy || !f.tutorId} onClick={save}>افتح المجموعة</button>
        {chosen?.whatsapp && (
          <a className={`${toolbarButton} text-emerald-700`} target="_blank" rel="noopener noreferrer"
            href={buildWhatsAppUrl(`أهلًا ${chosen.honorific} ${chosen.name} 🌿 عندنا مجموعة ${bucketTitle(bucket)} من ${toArabicDigits(leadIds.length)} طلاب جاهزة. متاح تاخدها؟ ${f.schedule ? `المواعيد المقترحة: ${f.schedule}` : 'إيه المواعيد اللي تناسبك؟'}`,
              toWhatsAppNumber(chosen.countryCode, chosen.whatsapp))}>
            <MessageCircle className="w-4 h-4" /> اعرض على المعلم
          </a>
        )}
        <button type="button" className={toolbarButton} onClick={onCancel}>إلغاء</button>
      </div>
    </div>
  );
};

export const GroupWaitlistView: React.FC<{ canEdit: boolean }> = ({ canEdit }) => {
  const [buckets, setBuckets] = useState<WaitlistBucket[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [openKey, setOpenKey] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try { setBuckets(await MatchingService.waitlist()); setPicked({}); setOpenKey(null); } catch (e) { setError(e); }
  };
  useEffect(() => { load(); }, []);

  if (error && !buckets) return <ErrorNotice error={error} onRetry={load} />;
  if (!buckets) return <LoadingBlock />;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-[#475569]">كل طلب «مجموعة» بيدخل هنا ويتجمّع مع الطلبات المشابهة. لما توصل لـ {toArabicDigits(TARGET)}، افتح المجموعة واختار المعلم.</p>
        <RefreshButton onClick={load} />
      </div>
      {buckets.length === 0 ? (
        <EmptyState icon={<UsersRound className="w-6 h-6" />} title="مفيش طلبات مجموعات مستنية" hint="لما ولي أمر يختار «مجموعة صغيرة» في الفورم أو تسجّلها من واتساب، هتظهر هنا." />
      ) : (
        <ul className="space-y-3">
          {buckets.map((b) => {
            const sel = picked[b.key] ?? b.leads.map((l) => l.id);
            const pct = Math.min(100, Math.round((b.count / TARGET) * 100));
            return (
              <li key={b.key} className="bg-white rounded-3xl border border-[#E2E8F0] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-['Cairo'] font-extrabold text-[#1F2A44]">{bucketTitle(b)}</p>
                  <Pill tone={b.count >= TARGET ? 'green' : b.count >= 4 ? 'amber' : 'slate'}>
                    {toArabicDigits(b.count)} / {toArabicDigits(TARGET)} {b.count >= TARGET ? '— جاهزة' : ''}
                  </Pill>
                </div>
                <div className="mt-2 h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                  <div className={`h-full ${b.count >= TARGET ? 'bg-emerald-500' : 'bg-[#FFC629]'}`} style={{ width: `${pct}%` }} />
                </div>
                <ul className="mt-3 divide-y divide-[#F1F5F9]">
                  {b.leads.map((l) => (
                    <li key={l.id} className="py-1.5 flex items-center gap-2 text-sm">
                      {canEdit && <input type="checkbox" checked={sel.includes(l.id)}
                        onChange={() => setPicked({ ...picked, [b.key]: sel.includes(l.id) ? sel.filter((x) => x !== l.id) : [...sel, l.id] })} />}
                      <span className="flex-1 min-w-0">
                        <b>{l.guardianName}</b>{l.childAge ? ` · ${toArabicDigits(l.childAge)} سنة` : ''}
                        {l.budget ? ` · ${budgetLabel(l.budget) || l.budget}` : ''}{l.times ? ` · ${l.times}` : ''}
                      </span>
                      <a href={buildWhatsAppUrl(`أهلًا ${l.guardianName} 👋 ده فريق شاطر كلاسيز. بنجمّع مجموعة ${bucketTitle(b)} وطلبك (${l.code}) معانا — هنبلّغك بالمعاد أول ما تكمل.`, toWhatsAppNumber('', l.phone))}
                        target="_blank" rel="noopener noreferrer" className="text-emerald-700" aria-label="واتساب"><MessageCircle className="w-4 h-4" /></a>
                    </li>
                  ))}
                </ul>
                {canEdit && (openKey === b.key ? (
                  <OpenGroupForm bucket={b} leadIds={sel} onCancel={() => setOpenKey(null)} onDone={load} />
                ) : (
                  <button type="button" className={`${primaryButton} mt-3`} disabled={sel.length < 2} onClick={() => setOpenKey(b.key)}>
                    افتح مجموعة بالمختارين ({toArabicDigits(sel.length)})
                  </button>
                ))}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
