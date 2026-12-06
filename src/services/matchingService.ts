/** Matching desk RPCs (migration 030). */
import { supabase } from '../lib/supabase';
import { MatchPeriod, WeeklyAvailability } from '../utils/matching';

export interface MatchingLead {
  id: string;
  code: string;
  status: string;
  guardianName: string;
  countryCode: string;
  phone: string;
  childAge: number | null;
  track: 'school' | 'quran' | null;
  requestType: string;
  format: 'private' | 'group' | 'any';
  channel: string;
  details: Record<string, string>;
  tutorId: string | null;
  tutorName: string | null;
  assignedTo: string | null;
  proposed: Array<{ id: string; name: string }>;
  nextFollowUpAt: string | null;
  groupId: string | null;
  notes: string | null;
  quranLevelId: string | null;
  quranAgeGroupId: string | null;
  utmCampaign: string | null;
  createdAt: string;
  updatedAt: string;
  /** Trial request (migration 032): the time the parent picked and its 24h hold. */
  slotId?: string | null;
  slotStartsAt?: string | null;
  slotHeldUntil?: string | null;
  holdActive?: boolean;
  trial?: { id: string; status: string; startsAt: string; tutorId: string; tutorName: string | null; hasLink: boolean } | null;
}

export interface AdminTrialSlot {
  id: string;
  startsAt: string;
  minutes: number;
  heldBy: string | null;
}

export interface TutorInternal {
  gender: 'male' | 'female' | null;
  strengths: string | null;
  tags: string[];
  availability: WeeklyAvailability;
  privatePrice: number | null;
  groupPrice: number | null;
  minPrice: number | null;
  acceptsGroups: boolean;
  acceptsStarterPrice: boolean;
  rating: number | null;
  notes: string | null;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface InternalTutorRow {
  id: string;
  name: string;
  honorific: string;
  avatarUrl: string | null;
  published: boolean;
  publicPriceMin: number | null;
  publicPriceMax: number | null;
  whatsapp: string | null;
  countryCode: string | null;
  isQuran: boolean;
  subjects: string[];
  stages: string[];
  quranLevels: string[];
  openTrialSlots: number;
  activeStudents: number;
  internal: TutorInternal | null;
}

export interface MatchResult {
  id: string;
  name: string;
  honorific: string;
  avatarUrl: string | null;
  published: boolean;
  whatsapp: string | null;
  countryCode: string | null;
  price: number | null;
  minPrice: number | null;
  strengths: string | null;
  tags: string[];
  availability: WeeklyAvailability;
  rating: number | null;
  openTrialSlots: number;
  activeStudents: number;
  hasInternal: boolean;
  score: number;
  reasons: string[];
}

export interface MatchQuery {
  track?: 'school' | 'quran' | null;
  subjectId?: string;
  stageId?: string;
  quranLevelId?: string;
  budget?: string;
  format?: string;
  tutorGender?: string;
  days?: string[];
  period?: MatchPeriod | string;
}

export interface WaitlistBucket {
  key: string;
  track: 'school' | 'quran';
  subjectId: string | null;
  subjectName: string | null;
  stageId: string | null;
  gradeLabel: string | null;
  quranLevelId: string | null;
  quranLevelName: string | null;
  quranAgeGroupId: string | null;
  quranAgeGroupName: string | null;
  count: number;
  leads: Array<{ id: string; code: string; guardianName: string; phone: string; childAge: number | null;
    budget: string | null; times: string | null; status: string; createdAt: string }>;
}

export interface Subscription {
  id: string;
  leadId: string | null;
  tutorId: string;
  tutorName: string;
  groupId: string | null;
  groupTitle: string | null;
  studentName: string;
  guardianName: string | null;
  phone: string | null;
  format: 'private' | 'group';
  subjectLabel: string | null;
  sessionsPerMonth: number;
  parentPrice: number;
  tutorRate: number;
  currency: string;
  status: 'active' | 'paused' | 'ended';
  startDate: string;
  notes: string | null;
  monthSessions: number;
  monthPaid: number;
  monthDue: number;
}

export interface SessionRow {
  id: string;
  date: string;
  status: 'done' | 'student_absent' | 'tutor_absent' | 'cancelled';
  tutorId?: string;
  tutorName?: string;
  studentName: string;
  subscriptionId?: string;
  confirmed: boolean;
  loggedBy?: string;
  notes: string | null;
  rate: number;
}

export interface PayoutRow {
  tutorId: string;
  tutorName: string;
  payoutMethod: string | null;
  payoutDetails: string | null;
  confirmedSessions: number;
  pendingSessions: number;
  amount: number;
  paid: { amount: number; paidAt: string; method: string | null; reference: string | null } | null;
}

export const SESSION_STATUS_LABELS: Record<string, string> = {
  done: 'اتعملت',
  student_absent: 'الطالب غاب',
  tutor_absent: 'المعلم غاب',
  cancelled: 'اتلغت',
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  instapay: 'إنستاباي',
  vodafone_cash: 'فودافون كاش',
  bank: 'تحويل بنكي',
  cash: 'كاش',
  card: 'كارت',
  other: 'أخرى',
};

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message || 'حصلت مشكلة، جرّب تاني');
  return data as T;
}

export const MatchingService = {
  listLeads: (status?: string | null) => call<MatchingLead[]>('admin_matching_leads', { p_status: status || null, p_limit: 500 }),
  saveLead: (p: Record<string, unknown>) => call<{ success: boolean; id: string }>('admin_save_matching_lead', { p }),
  tutors: () => call<InternalTutorRow[]>('admin_tutor_directory_internal'),
  saveTutorInternal: (tutorId: string, p: Partial<TutorInternal>) =>
    call<{ success: boolean }>('admin_save_tutor_internal', { p_tutor_id: tutorId, p }),
  /** startsLocal = Cairo wall-clock time «YYYY-MM-DDTHH:mm». */
  confirmTrial: (leadId: string, opts: { slotId?: string | null; startsLocal?: string | null; tutorId?: string | null } = {}) =>
    call<{ success: boolean; booking: { id: string; startsAt: string; tutorId: string } }>('admin_confirm_trial_request', {
      p_lead_id: leadId, p_slot_id: opts.slotId || null, p_starts_local: opts.startsLocal || null, p_tutor_id: opts.tutorId || null,
    }),
  setTrialHold: (leadId: string, hours: number) =>
    call<{ success: boolean; heldUntil: string | null }>('admin_set_trial_hold', { p_lead_id: leadId, p_hours: hours }),
  tutorTrialSlots: (tutorId: string, leadId?: string | null) =>
    call<AdminTrialSlot[]>('admin_tutor_trial_slots', { p_tutor_id: tutorId, p_lead_id: leadId || null }),
  match: (q: MatchQuery) => call<MatchResult[]>('admin_match_tutors', { p: q }),
  waitlist: () => call<WaitlistBucket[]>('admin_group_waitlist'),
  openGroup: (p: Record<string, unknown>) => call<{ success: boolean; groupId: string }>('admin_open_group_from_leads', { p }),
  subscriptions: (month?: string) => call<Subscription[]>('admin_list_subscriptions', { p_month: month || null }),
  saveSubscription: (p: Record<string, unknown>) => call<{ success: boolean; id: string }>('admin_save_subscription', { p }),
  recordPayment: (p: Record<string, unknown>) => call<{ success: boolean }>('admin_record_payment', { p }),
  monthSessions: (month?: string) => call<SessionRow[]>('admin_month_sessions', { p_month: month || null }),
  logSession: (subscriptionId: string, date: string, status = 'done', notes?: string) =>
    call<{ success: boolean }>('admin_log_session', { p_subscription_id: subscriptionId, p_date: date, p_status: status, p_notes: notes || null }),
  confirmSessions: (ids: string[], confirm = true) => call<{ updated: number }>('admin_confirm_sessions', { p_ids: ids, p_confirm: confirm }),
  payouts: (month?: string) => call<{ month: string; collected: number; tutors: PayoutRow[] }>('admin_month_payouts', { p_month: month || null }),
  markPayoutPaid: (tutorId: string, month: string, method?: string, reference?: string) =>
    call<{ amount: number; sessions: number }>('admin_mark_payout_paid', {
      p_tutor_id: tutorId, p_month: month, p_method: method || null, p_reference: reference || null,
    }),
};

export const TutorWorkService = {
  myStudents: () =>
    call<{ students: Array<{ id: string; studentName: string; format: string; groupId: string | null; groupTitle: string | null;
      subjectLabel: string | null; sessionsPerMonth: number; rate: number; currency: string; monthDone: number; lastSession: string | null }> }>(
      'tutor_my_students'
    ),
  logSession: (ids: string[], date: string, status = 'done', notes?: string) =>
    call<{ logged: number }>('tutor_log_session', { p_subscription_ids: ids, p_date: date, p_status: status, p_minutes: null, p_notes: notes || null }),
  myMonth: (month?: string) =>
    call<{ month: string; sessions: SessionRow[]; confirmedAmount: number; pendingAmount: number;
      payout: { amount: number; paidAt: string; method: string | null } | null }>('tutor_my_month', { p_month: month || null }),
};
