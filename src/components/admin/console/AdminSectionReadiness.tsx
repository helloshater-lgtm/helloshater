import React, { useEffect, useState } from 'react';
import { Megaphone } from 'lucide-react';
import { getSectionReadiness, SectionCount, SectionReadiness } from '../../../services/tutorDirectoryService';
import { toArabicDigits } from '../../../utils/formatters';
import { Card, ICON, Pill } from './AdminConsoleUi';

/** Tutors needed in a section before we spend on its own ad campaign. */
export const ADS_READY_TARGET = 5;

const Row: React.FC<{ item: Pick<SectionCount, 'name' | 'published' | 'pending'> }> = ({ item }) => {
  const ready = item.published >= ADS_READY_TARGET;
  const width = Math.min(100, Math.round((100 * item.published) / ADS_READY_TARGET));
  return (
    <li className="py-2.5">
      <div className="flex items-center gap-2 text-sm">
        <span className="flex-1 min-w-0 font-bold text-[#1F2A44] truncate">{item.name}</span>
        <span className="tabular-nums text-[#1F2A44]">
          <span className="font-['Cairo'] font-extrabold">{toArabicDigits(item.published)}</span>
          <span className="text-xs text-[#64748B]"> / {toArabicDigits(ADS_READY_TARGET)}</span>
        </span>
        {ready ? (
          <Pill tone="green">جاهز للإعلان</Pill>
        ) : (
          <Pill tone="amber">ناقص {toArabicDigits(ADS_READY_TARGET - item.published)}</Pill>
        )}
      </div>
      <div className="mt-1.5 h-2 rounded-full bg-[#F1F5F9] overflow-hidden" aria-hidden="true">
        <div className={`h-full rounded-full ${ready ? 'bg-emerald-500' : 'bg-[#FFC629]'}`} style={{ width: `${width}%` }} />
      </div>
      {item.pending > 0 && (
        <p className="mt-1 text-xs text-[#64748B]">{toArabicDigits(item.pending)} معلم مسجّل ولسه مش منشور، ذكّرهم يضيفوا مواعيد</p>
      )}
    </li>
  );
};

/** Which subject / stage / Quran has enough published tutors to run its own ad. */
export const AdminSectionReadiness: React.FC = () => {
  const [data, setData] = useState<SectionReadiness | null | undefined>(undefined);
  const [tab, setTab] = useState<'subjects' | 'stages'>('subjects');

  useEffect(() => {
    getSectionReadiness().then(setData).catch(() => setData(null));
  }, []);

  if (data === undefined) return null;
  if (data === null) {
    return (
      <Card title="جاهزية الأقسام للإعلانات" subtitle="محتاج تطبيق migration 029." icon={<Megaphone {...ICON} />}>
        <p className="text-sm text-[#64748B]">بعد تطبيق 029 هيظهر هنا عدد المعلمين المنشورين في كل مادة ومرحلة والقرآن.</p>
      </Card>
    );
  }

  const list = tab === 'subjects' ? data.subjects : data.stages;
  const readyCount =
    [...data.subjects, { published: data.quran.published }].filter((x) => x.published >= ADS_READY_TARGET).length;

  return (
    <Card
      title="جاهزية الأقسام للإعلانات"
      subtitle={`أي قسم فيه ${toArabicDigits(ADS_READY_TARGET)} معلمين منشورين بمواعيد يبقى جاهز يتعمله إعلان.`}
      icon={<Megaphone {...ICON} />}
      aside={<Pill tone={readyCount ? 'green' : 'amber'}>{toArabicDigits(readyCount)} جاهز</Pill>}
    >
      <ul className="divide-y divide-[#F1F5F9]">
        <Row item={{ name: 'القرآن الكريم', ...data.quran }} />
      </ul>
      <div className="mt-3 flex gap-1.5" role="tablist" aria-label="نوع التقسيم">
        {([['subjects', 'المواد'], ['stages', 'المراحل']] as const).map(([v, label]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={tab === v}
            onClick={() => setTab(v)}
            className={`h-9 px-3 rounded-xl text-xs font-bold cursor-pointer ${
              tab === v ? 'bg-[#0D4E8B] text-white' : 'bg-[#F1F5F9] text-[#64748B] hover:bg-[#E2E8F0]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="mt-2 text-sm text-[#64748B]">مفيش معلمين مسجلين هنا لسه.</p>
      ) : (
        <ul className="mt-1 divide-y divide-[#F1F5F9] max-h-96 overflow-y-auto">
          {list.map((s) => (
            <Row key={s.id} item={s} />
          ))}
        </ul>
      )}
    </Card>
  );
};
