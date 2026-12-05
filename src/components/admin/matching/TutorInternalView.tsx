import React, { useEffect, useMemo, useState } from 'react';
import { MessageCircle, Search, Users } from 'lucide-react';
import { InternalTutorRow, MatchingService, TutorInternal } from '../../../services/matchingService';
import {
  buildWhatsAppUrl,
  DAY_OPTIONS,
  PERIOD_OPTIONS,
  summarizeAvailability,
  toggleAvailability,
  toWhatsAppNumber,
  WeeklyAvailability,
} from '../../../utils/matching';
import { toArabicDigits } from '../../../utils/formatters';
import { EmptyState, ErrorNotice, inputClass, LoadingBlock, Pill, primaryButton, RefreshButton, toolbarButton } from '../console/AdminConsoleUi';

const EMPTY: TutorInternal = {
  gender: null, strengths: '', tags: [], availability: {}, privatePrice: null, groupPrice: null, minPrice: null,
  acceptsGroups: true, acceptsStarterPrice: false, rating: null, notes: '',
};

const askTutorText = (t: InternalTutorRow) =>
  [
    `أهلًا ${t.honorific} ${t.name} 🌿 ده فريق شاطر كلاسيز.`,
    'بنجهّز ملف داخلي لكل معلم عشان نرشّحك للطلبات المناسبة بسرعة. ممكن تبعتلنا:',
    '١. أكتر حاجة إنت مميز فيها (مثلًا التأسيس، الأطفال الصغيرين، المراجعة النهائية…)',
    '٢. الأيام والأوقات اللي تقدر تدّي فيها حصص كل أسبوع',
    '٣. سعرك للحصة الفردي، وسعر الطالب في المجموعة (لحد ٧ طلاب)',
    '٤. أقل سعر تقبله في البداية لحد ما تبني تقييمات وطلاب على المنصة',
  ].join('\n');

const Editor: React.FC<{ t: InternalTutorRow; canEdit: boolean; onSaved: () => void }> = ({ t, canEdit, onSaved }) => {
  const [d, setD] = useState<TutorInternal>({ ...EMPTY, ...(t.internal || {}), availability: t.internal?.availability || {} });
  const [tags, setTags] = useState((t.internal?.tags || []).join('، '));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const n = (v: string) => (v.trim() === '' ? null : Number(v.replace(/[٠-٩]/g, (x) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(x)))));
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      await MatchingService.saveTutorInternal(t.id, { ...d, tags: tags.split(/[،,]/).map((x) => x.trim()).filter(Boolean) });
      onSaved();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const av = d.availability as WeeklyAvailability;
  return (
    <div className="mt-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <select className={inputClass} value={d.gender || ''} disabled={!canEdit} onChange={(e) => setD({ ...d, gender: (e.target.value || null) as TutorInternal['gender'] })}>
          <option value="">معلم / معلمة؟</option><option value="female">معلمة</option><option value="male">معلم</option>
        </select>
        <select className={inputClass} value={d.rating ?? ''} disabled={!canEdit} onChange={(e) => setD({ ...d, rating: n(e.target.value) })}>
          <option value="">تقييمنا الداخلي</option>
          {[5, 4, 3, 2, 1].map((r) => <option key={r} value={r}>{'★'.repeat(r)}</option>)}
        </select>
        <input className={inputClass} placeholder="وسوم (مثلًا: تأسيس، أطفال، لغات)" value={tags} disabled={!canEdit} onChange={(e) => setTags(e.target.value)} />
      </div>
      <textarea className={`${inputClass} h-auto min-h-[60px] py-2`} placeholder="مميز في إيه؟ (اللي هنقوله لولي الأمر)" value={d.strengths || ''} disabled={!canEdit}
        onChange={(e) => setD({ ...d, strengths: e.target.value })} />
      <div className="grid grid-cols-3 gap-2">
        <label className="text-xs font-bold text-[#475569] space-y-1">سعر الفردي
          <input className={inputClass} inputMode="numeric" value={d.privatePrice ?? ''} disabled={!canEdit} onChange={(e) => setD({ ...d, privatePrice: n(e.target.value) })} />
        </label>
        <label className="text-xs font-bold text-[#475569] space-y-1">سعر طالب المجموعة
          <input className={inputClass} inputMode="numeric" value={d.groupPrice ?? ''} disabled={!canEdit} onChange={(e) => setD({ ...d, groupPrice: n(e.target.value) })} />
        </label>
        <label className="text-xs font-bold text-[#475569] space-y-1">أقل سعر يقبله
          <input className={inputClass} inputMode="numeric" value={d.minPrice ?? ''} disabled={!canEdit} onChange={(e) => setD({ ...d, minPrice: n(e.target.value) })} />
        </label>
      </div>
      <div className="flex flex-wrap gap-4 text-sm font-bold text-[#1F2A44]">
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={d.acceptsGroups} disabled={!canEdit} onChange={(e) => setD({ ...d, acceptsGroups: e.target.checked })} /> يقبل مجموعات</label>
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={d.acceptsStarterPrice} disabled={!canEdit} onChange={(e) => setD({ ...d, acceptsStarterPrice: e.target.checked })} /> موافق على سعر البداية</label>
      </div>
      <div>
        <p className="text-xs font-bold text-[#475569] mb-1.5">الأوقات المتاحة كل أسبوع</p>
        <div className="overflow-x-auto">
          <table className="text-xs">
            <thead><tr><th />{DAY_OPTIONS.map((x) => <th key={x.id} className="px-1.5 py-1 font-bold text-[#475569]">{x.label}</th>)}</tr></thead>
            <tbody>
              {PERIOD_OPTIONS.map((p) => (
                <tr key={p.id}>
                  <td className="pe-2 font-bold text-[#475569] whitespace-nowrap">{p.label}</td>
                  {DAY_OPTIONS.map((x) => {
                    const on = Boolean(av[x.id]?.includes(p.id));
                    return (
                      <td key={x.id} className="p-0.5">
                        <button type="button" disabled={!canEdit} aria-pressed={on} aria-label={`${x.label} ${p.label}`}
                          onClick={() => setD({ ...d, availability: toggleAvailability(av, x.id, p.id) })}
                          className={`w-10 h-8 rounded-lg border cursor-pointer ${on ? 'bg-[#0D4E8B] border-[#0D4E8B]' : 'bg-white border-[#CBD5E1]'}`} />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <textarea className={`${inputClass} h-auto min-h-[50px] py-2`} placeholder="ملاحظات داخلية (مش بتظهر لحد)" value={d.notes || ''} disabled={!canEdit}
        onChange={(e) => setD({ ...d, notes: e.target.value })} />
      {err && <p className="text-sm font-bold text-rose-700">{err}</p>}
      {canEdit && <button type="button" className={primaryButton} onClick={save} disabled={busy}>حفظ الملف الداخلي</button>}
    </div>
  );
};

export const TutorInternalView: React.FC<{ canEdit: boolean }> = ({ canEdit }) => {
  const [rows, setRows] = useState<InternalTutorRow[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'missing' | 'quran' | 'school'>('missing');
  const [openId, setOpenId] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try { setRows(await MatchingService.tutors()); } catch (e) { setError(e); }
  };
  useEffect(() => { load(); }, []);

  const list = useMemo(() => (rows || []).filter((t) =>
    (filter === 'all' || (filter === 'missing' ? !t.internal : filter === 'quran' ? t.isQuran : !t.isQuran)) &&
    (!q.trim() || t.name.includes(q.trim()))
  ), [rows, filter, q]);

  if (error && !rows) return <ErrorNotice error={error} onRetry={load} />;
  if (!rows) return <LoadingBlock />;
  const missing = rows.filter((t) => !t.internal).length;

  return (
    <div className="space-y-3">
      <p className="text-sm text-[#475569] bg-[#EBF3FC] rounded-2xl p-3">
        الملف الداخلي هو اللي بيخلّي الترشيح دقيق: نقط قوة المعلم، أوقاته، وأسعاره. فاضل <b>{toArabicDigits(missing)}</b> معلم من غير ملف داخلي —
        ابعتلهم رسالة «كمّل بياناتك» من الزرار جنب كل معلم.
      </p>
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 absolute top-3.5 right-3 text-[#94A3B8]" />
          <input className={`${inputClass} pr-9`} placeholder="بحث باسم المعلم" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className={`${inputClass} w-auto`} value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
          <option value="missing">من غير ملف داخلي</option><option value="all">الكل</option><option value="quran">قرآن</option><option value="school">مناهج</option>
        </select>
        <RefreshButton onClick={load} />
      </div>
      {list.length === 0 ? (
        <EmptyState icon={<Users className="w-6 h-6" />} title="مفيش معلمين هنا" />
      ) : (
        <ul className="space-y-2">
          {list.map((t) => (
            <li key={t.id} className="bg-white rounded-2xl border border-[#E2E8F0] p-3">
              <div className="flex flex-wrap items-center gap-2 justify-between">
                <div className="min-w-0">
                  <p className="font-bold text-[#1F2A44]">{t.honorific} {t.name}</p>
                  <p className="text-xs text-[#64748B]">
                    {t.isQuran ? 'قرآن' : t.subjects.join('، ') || 'مناهج'}
                    {t.internal?.privatePrice ? ` · فردي ${toArabicDigits(t.internal.privatePrice)} ج` : ''}
                    {t.internal?.groupPrice ? ` · مجموعة ${toArabicDigits(t.internal.groupPrice)} ج` : ''}
                    {summarizeAvailability(t.internal?.availability) ? ` · ${summarizeAvailability(t.internal?.availability)}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {!t.published && <Pill tone="amber">مش منشور</Pill>}
                  {t.internal ? <Pill tone="green">ملفه متكمّل</Pill> : <Pill tone="rose">ناقص ملف داخلي</Pill>}
                  {t.activeStudents > 0 && <Pill tone="blue">{toArabicDigits(t.activeStudents)} طالب</Pill>}
                  {t.whatsapp && (
                    <a className={`${toolbarButton} min-h-[36px] text-emerald-700`} target="_blank" rel="noopener noreferrer"
                      href={buildWhatsAppUrl(askTutorText(t), toWhatsAppNumber(t.countryCode, t.whatsapp))}>
                      <MessageCircle className="w-4 h-4" /> كمّل بياناتك
                    </a>
                  )}
                  <button type="button" className={`${toolbarButton} min-h-[36px]`} onClick={() => setOpenId(openId === t.id ? null : t.id)}>
                    {openId === t.id ? 'قفل' : canEdit ? 'تعديل' : 'عرض'}
                  </button>
                </div>
              </div>
              {openId === t.id && <Editor t={t} canEdit={canEdit} onSaved={() => { setOpenId(null); load(); }} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
