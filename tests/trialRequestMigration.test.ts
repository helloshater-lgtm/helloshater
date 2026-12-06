/** Migration 032 on PGlite: trial request without an account, 24h hold, team confirm, tutor view. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const STUB = `
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $$;
CREATE TABLE public.tutors (id TEXT PRIMARY KEY, name TEXT, honorific TEXT DEFAULT 'أ.', headline TEXT, avatar_url TEXT,
  help_child_summary TEXT, help_child_quote TEXT, hourly_rate_min INT, hourly_rate_max INT, session_duration_minutes INT,
  is_published BOOLEAN DEFAULT FALSE, updated_at TIMESTAMPTZ);
CREATE TABLE public.tutor_quality_reviews (tutor_id TEXT, avatar_quality_approved BOOLEAN);
CREATE TABLE public.tutor_school_offerings (tutor_id TEXT);
CREATE TABLE public.tutor_quran_offerings (tutor_id TEXT, level_id TEXT, age_group_id TEXT);
CREATE TABLE public.v_tutor_school_offerings (tutor_id TEXT, stage_id TEXT, subject_id TEXT, course_is_active BOOLEAN DEFAULT TRUE);
CREATE TABLE public.subjects (id TEXT PRIMARY KEY, name TEXT);
CREATE TABLE public.quran_levels (id TEXT PRIMARY KEY, name TEXT);
CREATE TABLE public.quran_age_groups (id TEXT PRIMARY KEY, name TEXT);
CREATE TABLE public.school_course_options (id UUID PRIMARY KEY);
CREATE TABLE public.tutor_private_info (tutor_id TEXT, country_code TEXT, phone_number TEXT, whatsapp_number TEXT,
  payout_method TEXT, payout_details TEXT);
CREATE TABLE public.tutor_available_slots (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tutor_id TEXT, slot_date DATE,
  start_time TIME, end_time TIME, timezone TEXT DEFAULT 'Africa/Cairo', is_available BOOLEAN DEFAULT TRUE, notes TEXT,
  is_booked BOOLEAN DEFAULT FALSE, booked_at TIMESTAMPTZ, admin_suspended BOOLEAN DEFAULT FALSE, created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ,
  UNIQUE (tutor_id, slot_date, start_time));
CREATE TABLE auth.users (id UUID PRIMARY KEY, email TEXT, is_anonymous BOOLEAN, email_confirmed_at TIMESTAMPTZ);
CREATE TABLE public.direct_trial_bookings (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), slot_id UUID REFERENCES public.tutor_available_slots(id),
  tutor_id TEXT NOT NULL, guardian_user_id UUID NOT NULL, guardian_name TEXT NOT NULL, guardian_whatsapp TEXT NOT NULL
  CHECK (guardian_whatsapp ~ '^\\+[1-9][0-9]{7,14}$'), starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL,
  timezone TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'confirmed', meeting_url TEXT, meeting_added_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ, cancelled_at TIMESTAMPTZ, cancelled_by UUID, created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(), child_id UUID, CHECK (ends_at = starts_at + interval '20 minutes'));
CREATE UNIQUE INDEX direct_trial_slot_once_active ON public.direct_trial_bookings (slot_id) WHERE status <> 'cancelled' AND slot_id IS NOT NULL;
CREATE TABLE public.direct_trial_booking_policy (singleton BOOLEAN PRIMARY KEY DEFAULT TRUE, minimum_notice_minutes INT);
INSERT INTO public.direct_trial_booking_policy VALUES (TRUE, 240);
CREATE FUNCTION public.acquire_tutor_lock(p_tutor_id TEXT) RETURNS VOID LANGUAGE sql AS $$ SELECT $$;
CREATE FUNCTION public.internal_check_tutor_time_conflict(p_tutor_id TEXT, p_start_at TIMESTAMPTZ, p_end_at TIMESTAMPTZ,
  p_exclude_trial_id UUID, p_exclude_private_id UUID, p_exclude_group_session_id UUID)
  RETURNS TABLE(has_conflict BOOLEAN, conflict_type TEXT, conflict_details TEXT) LANGUAGE sql AS $$
  SELECT EXISTS (SELECT 1 FROM public.direct_trial_bookings b WHERE b.tutor_id = p_tutor_id AND b.status = 'confirmed'
    AND tstzrange(b.starts_at, b.ends_at) && tstzrange(p_start_at, p_end_at)), NULL::TEXT, NULL::TEXT $$;
CREATE FUNCTION public.internal_direct_trial_json(p_booking public.direct_trial_bookings) RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_build_object('id', p_booking.id, 'slotId', p_booking.slot_id, 'tutorId', p_booking.tutor_id,
    'startsAt', p_booking.starts_at, 'status', p_booking.status) $$;
CREATE TABLE public.tutor_private_slots (tutor_id TEXT, slot_date DATE, start_time TIME, timezone TEXT DEFAULT 'Africa/Cairo',
  is_available BOOLEAN DEFAULT TRUE, is_booked BOOLEAN DEFAULT FALSE, admin_suspended BOOLEAN DEFAULT FALSE);
CREATE TABLE public.tutor_account_links (tutor_id TEXT, user_id UUID, is_active BOOLEAN);
CREATE TABLE public.admin_audit_log (id SERIAL, actor_email TEXT, action TEXT, entity_type TEXT, entity_id TEXT, tutor_id TEXT, summary TEXT, details JSONB);
CREATE TABLE public.admin_users (user_id UUID, email TEXT, role TEXT, is_active BOOLEAN DEFAULT TRUE);
CREATE FUNCTION public.is_admin() RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid() AND role IN ('admin','super_admin')) $$;
CREATE FUNCTION public.is_admin_staff() RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()) $$;
CREATE FUNCTION public.get_current_tutor_id() RETURNS TEXT LANGUAGE sql STABLE AS $$
  SELECT tutor_id FROM public.tutor_account_links WHERE user_id = auth.uid() AND is_active LIMIT 1 $$;
CREATE TABLE public.parent_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), reference_code TEXT UNIQUE, status TEXT DEFAULT 'new'
    CONSTRAINT parent_leads_status_check CHECK (status IN ('new','contacted','trial','subscribed','lost')),
  guardian_name TEXT, country_code TEXT DEFAULT '+20', phone TEXT, child_age SMALLINT, request_type TEXT DEFAULT 'trial',
  track TEXT, tutor_id TEXT, course_option_id UUID, quran_age_group_id TEXT, quran_level_id TEXT,
  utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, utm_content TEXT, utm_term TEXT, gclid TEXT, fbclid TEXT,
  landing_page TEXT, referrer TEXT, consent_at TIMESTAMPTZ, whatsapp_opened_at TIMESTAMPTZ, admin_notes TEXT, ip_hash TEXT,
  contacted_at TIMESTAMPTZ, created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW());
CREATE TABLE public.tutor_groups (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tutor_id TEXT, title TEXT, description TEXT,
  quran_age_group_id TEXT, quran_level_id TEXT, specialization_label TEXT, max_students INT, price_per_student INT, price_type TEXT,
  sessions_count INT, session_duration_minutes INT, start_date DATE, weekly_schedule_summary TEXT, review_status TEXT,
  status TEXT, is_published BOOLEAN, notes TEXT);
CREATE TABLE public.tutor_group_enrollments (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), group_id UUID, tutor_id TEXT,
  student_name TEXT, guardian_name TEXT, phone_number TEXT, agreed_price INT, price_type TEXT, status TEXT, notes TEXT,
  confirmed_at TIMESTAMPTZ);
`;

const ADMIN = '00000000-0000-0000-0000-0000000000ad';
const TU = '00000000-0000-0000-0000-0000000000a1';

async function main() {
  const db = new PGlite();
  await db.exec(STUB);
  const read = (f: string) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8')
    .replace(/CREATE EXTENSION[^;]*;/, '').replace(/NOTIFY pgrst[^;]*;/, '');
  await db.exec(`
    INSERT INTO public.tutors (id, name, honorific, headline, avatar_url, help_child_summary, hourly_rate_min, session_duration_minutes, is_published)
      VALUES ('q1', 'منى', 'أ.', 'عنوان', 'https://x/a.png', 'نبذة', 100, 50, TRUE),
             ('q2', 'سارة', 'أ.', 'عنوان', 'https://x/b.png', 'نبذة', 100, 50, TRUE);
    INSERT INTO public.tutor_quran_offerings VALUES ('q1','hifz','age_4_7'), ('q2','hifz','age_8_12');
    INSERT INTO public.quran_levels VALUES ('hifz','حفظ');
    INSERT INTO public.quran_age_groups VALUES ('age_4_7','صغار'), ('age_8_12','أطفال');
    INSERT INTO public.admin_users VALUES ('${ADMIN}', 'team@x', 'admin');
    INSERT INTO public.tutor_account_links VALUES ('q1', '${TU}', TRUE);
  `);
  await db.exec(read('027_auto_publication.sql'));
  await db.exec(read('028_publish_requires_slots.sql'));
  await db.exec(read('030_matching_service.sql'));
  const m032 = read('032_trial_requests.sql');
  await db.exec(m032);
  await db.exec(m032);
  const q = async (s: string, uid = '') => {
    await db.exec(`SELECT set_config('test.uid', '${uid}', false)`);
    return (await db.query<any>(s)).rows;
  };
  await q(`UPDATE public.tutors SET is_published = TRUE`);
  // Open trial times: in 2 days, 3 days, and one too soon (1 hour).
  const slot = async (tutor: string, when: string) =>
    (await q(`INSERT INTO public.tutor_available_slots (tutor_id, slot_date, start_time, end_time)
      SELECT '${tutor}', (t AT TIME ZONE 'Africa/Cairo')::date, (t AT TIME ZONE 'Africa/Cairo')::time,
             ((t + interval '20 minutes') AT TIME ZONE 'Africa/Cairo')::time
        FROM (SELECT date_trunc('hour', NOW() + interval '${when}') AS t) x RETURNING id`))[0].id;
  const s1 = await slot('q1', '2 days');
  const s2 = await slot('q1', '3 days');
  const soon = await slot('q1', '1 hour');
  const other = await slot('q2', '2 days');
  const publicSlots = async (t = 'q1') => (await q(`SELECT id FROM public.get_public_tutor_slots('${t}')`)).map((r: any) => r.id);
  assert.equal((await publicSlots()).length, 3);

  const payload = (extra: Record<string, unknown>) => `'${JSON.stringify({
    guardianName: 'أم يوسف', phone: '01012345678', countryCode: '+20', consent: true, track: 'quran', tutorId: 'q1',
    quranLevelId: 'hifz', childAge: '7',
    details: { childName: 'يوسف', goal: 'حفظ جزء عم', notes: 'خجول شوية', evil: 'x' }, ...extra,
  })}'::jsonb`;

  // 1. Request with a time → lead + 24h hold, slot disappears for other parents.
  await assert.rejects(q(`SELECT public.submit_trial_request(${payload({ slotId: soon })})`), /TRIAL_SLOT_UNAVAILABLE/, 'too soon');
  assert.equal((await q(`SELECT count(*)::int n FROM public.parent_leads`))[0].n, 0, 'failed request leaves nothing behind');
  const r1 = (await q(`SELECT public.submit_trial_request(${payload({ slotId: s1 })}) r`))[0].r;
  assert.equal(r1.success, true);
  assert.ok(r1.heldUntil);
  assert.ok(!(await publicSlots()).includes(s1), 'held slot hidden');
  const lead = (await q(`SELECT * FROM public.parent_leads WHERE reference_code = '${r1.referenceCode}'`))[0];
  assert.equal(lead.tutor_id, 'q1');
  assert.equal(lead.request_type, 'trial');
  assert.equal(lead.details.childName, 'يوسف');
  assert.equal(lead.details.goal, 'حفظ جزء عم');
  assert.equal(lead.details.evil, undefined);

  // Another parent can't take the held time.
  await assert.rejects(q(`SELECT public.submit_trial_request(${payload({ phone: '01099999999', slotId: s1 })})`), /TRIAL_SLOT_UNAVAILABLE/);
  // Same parent changing their mind moves the hold (same request, no duplicate).
  const r2 = (await q(`SELECT public.submit_trial_request(${payload({ slotId: s2 })}) r`))[0].r;
  assert.equal(r2.referenceCode, r1.referenceCode);
  assert.equal(r2.alreadyExists, true);
  assert.ok((await publicSlots()).includes(s1), 'old time released');
  assert.ok(!(await publicSlots()).includes(s2));
  // Slot of another tutor is refused.
  await assert.rejects(q(`SELECT public.submit_trial_request(${payload({ phone: '01088888888', slotId: other })})`), /TRIAL_SLOT_UNAVAILABLE/);
  // No time chosen → request with preferred days only.
  const r3 = (await q(`SELECT public.submit_trial_request(${payload({ phone: '01077777777', tutorId: 'q2',
    details: { days: 'sat,mon', period: 'evening', childName: 'ملك' } })}) r`))[0].r;
  assert.equal(r3.heldUntil, null);
  await assert.rejects(q(`SELECT public.submit_trial_request(${payload({ tutorId: 'nope' })})`), /مش متاح/);

  // 2. Board shows the hold.
  const board = (await q(`SELECT public.admin_matching_leads() r`, ADMIN))[0].r;
  const row = board.find((x: any) => x.code === r1.referenceCode);
  assert.equal(row.holdActive, true);
  assert.equal(row.slotId, s2);
  assert.equal(row.trial, null);

  // Tutor sees nothing before the team confirms.
  assert.equal((await q(`SELECT public.tutor_get_my_direct_trials() r`, TU))[0].r.length, 0);

  // 3. Admin confirms with one click.
  await assert.rejects(q(`SELECT public.admin_confirm_trial_request('${lead.id}')`), /ADMIN_FORBIDDEN/);
  const ok = (await q(`SELECT public.admin_confirm_trial_request('${lead.id}') r`, ADMIN))[0].r;
  assert.equal(ok.success, true);
  const b = (await q(`SELECT * FROM public.direct_trial_bookings WHERE id = '${ok.booking.id}'`))[0];
  assert.equal(b.guardian_user_id, null);
  assert.equal(b.guardian_whatsapp, '+201012345678');
  assert.equal(b.slot_id, s2);
  const after = (await q(`SELECT status, slot_held_until, trial_booking_id FROM public.parent_leads WHERE id = '${lead.id}'`))[0];
  assert.equal(after.status, 'trial');
  assert.equal(after.slot_held_until, null);
  assert.equal((await q(`SELECT is_booked FROM public.tutor_available_slots WHERE id = '${s2}'`))[0].is_booked, true);
  await assert.rejects(q(`SELECT public.admin_confirm_trial_request('${lead.id}')`, ADMIN), /متأكدة/);

  // Tutor now sees the trial with the child's info and no phone.
  const mine = (await q(`SELECT public.tutor_get_my_direct_trials() r`, TU))[0].r;
  assert.equal(mine.length, 1);
  assert.equal(mine[0].student.childName, 'يوسف');
  assert.equal(mine[0].student.goal, 'حفظ جزء عم');
  assert.equal(mine[0].student.childAge, 7);
  assert.ok(!JSON.stringify(mine).includes('1012345678'), 'tutor never gets the parent phone');

  // 4. Request without a time: team picks a new time for another tutor.
  const lead3 = (await q(`SELECT id FROM public.parent_leads WHERE reference_code = '${r3.referenceCode}'`))[0].id;
  await assert.rejects(q(`SELECT public.admin_confirm_trial_request('${lead3}')`, ADMIN), /اختار معاد/);
  const when = `(date_trunc('hour', NOW() + interval '5 days') AT TIME ZONE 'Africa/Cairo')`;
  const ok3 = (await q(`SELECT public.admin_confirm_trial_request('${lead3}', NULL, ${when}) r`, ADMIN))[0].r;
  assert.equal(ok3.booking.tutorId, 'q2');
  // Same time again for q2 → conflict / taken.
  const lead4 = (await q(`SELECT (public.submit_trial_request(${payload({ phone: '01066666666', tutorId: 'q2' })}))->>'referenceCode' c`))[0].c;
  const lead4id = (await q(`SELECT id FROM public.parent_leads WHERE reference_code = '${lead4}'`))[0].id;
  await assert.rejects(q(`SELECT public.admin_confirm_trial_request('${lead4id}', NULL, ${when}) r`, ADMIN), /اتحجز/);

  // 5. Hold release / extend and the open-times picker.
  const r5 = (await q(`SELECT public.submit_trial_request(${payload({ phone: '01055555555', slotId: s1 })}) r`))[0].r;
  const lead5 = (await q(`SELECT id FROM public.parent_leads WHERE reference_code = '${r5.referenceCode}'`))[0].id;
  const picker = (await q(`SELECT public.admin_tutor_trial_slots('q1') r`, ADMIN))[0].r;
  assert.equal(picker.find((x: any) => x.id === s1).heldBy, r5.referenceCode);
  assert.equal((await q(`SELECT public.admin_tutor_trial_slots('q1', '${lead5}') r`, ADMIN))[0].r.find((x: any) => x.id === s1).heldBy, null);
  await q(`SELECT public.admin_set_trial_hold('${lead5}', 0)`, ADMIN);
  assert.ok((await publicSlots()).includes(s1), 'released');
  await q(`SELECT public.admin_set_trial_hold('${lead5}', 48)`, ADMIN);
  assert.ok(!(await publicSlots()).includes(s1), 'held again');
  // Expired hold frees the time by itself.
  await q(`UPDATE public.parent_leads SET slot_held_until = NOW() - interval '1 minute' WHERE id = '${lead5}'`);
  assert.ok((await publicSlots()).includes(s1), 'expired hold frees the slot');

  // Phone helper
  const wa = async (cc: string, p: string) => (await q(`SELECT public.internal_lead_whatsapp('${cc}', '${p}') r`))[0].r;
  assert.equal(await wa('+20', '01012345678'), '+201012345678');
  assert.equal(await wa('+20', '201012345678'), '+201012345678');
  assert.equal(await wa('+966', '0501234567'), '+966501234567');
  assert.equal(await wa('+20', '12'), null);

  console.log('trialRequestMigration ok');
}
main().catch((e) => { console.error(e); process.exit(1); });
