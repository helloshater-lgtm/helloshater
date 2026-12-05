import React, { useState } from 'react';
import { PageHeader, Segmented } from '../console/AdminConsoleUi';
import { MatchingLeadsBoard } from './MatchingLeadsBoard';
import { TutorInternalView } from './TutorInternalView';
import { GroupWaitlistView } from './GroupWaitlistView';
import { PayoutsView, SubscriptionsView } from './SubscriptionsView';

type DeskTab = 'leads' | 'tutors' | 'groups' | 'subs' | 'payouts';

const TABS: Array<{ value: DeskTab; label: string }> = [
  { value: 'leads', label: 'الطلبات' },
  { value: 'tutors', label: 'ملفات المعلمين' },
  { value: 'groups', label: 'المجموعات' },
  { value: 'subs', label: 'الاشتراكات والحصص' },
  { value: 'payouts', label: 'المرتبات' },
];

/** «مكتب الترشيح»: the team's daily workspace for the matching service. */
export const AdminMatchingDesk: React.FC<{ canEdit: boolean; myEmail?: string | null }> = ({ canEdit, myEmail }) => {
  const [tab, setTab] = useState<DeskTab>('leads');
  return (
    <div className="space-y-4">
      <PageHeader title="مكتب الترشيح" subtitle="طلبات أولياء الأمور ← نرشّح المعلم المناسب ← حصة تجريبية ← اشتراك ← حصص ← مرتبات" />
      <div className="overflow-x-auto pb-1">
        <Segmented label="أقسام مكتب الترشيح" value={tab} options={TABS} onChange={setTab} />
      </div>
      {tab === 'leads' && <MatchingLeadsBoard canEdit={canEdit} myEmail={myEmail} />}
      {tab === 'tutors' && <TutorInternalView canEdit={canEdit} />}
      {tab === 'groups' && <GroupWaitlistView canEdit={canEdit} />}
      {tab === 'subs' && <SubscriptionsView canEdit={canEdit} />}
      {tab === 'payouts' && <PayoutsView canEdit={canEdit} />}
    </div>
  );
};
