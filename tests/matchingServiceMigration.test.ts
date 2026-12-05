/** Migration 030 on PGlite: publish without slots, lead desk, matching, groups, sessions & payouts. */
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
CREATE TABLE public.tutor_available_slots (tutor_id TEXT, slot_date DATE, start_time TIME, timezone TEXT DEFAULT 'Africa/Cairo',
  is_available BOOLEAN DEFAULT TRUE, is_booked BOOLEAN DEFAULT FALSE, admin_suspended BOOLEAN DEFAULT FALSE);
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
  const full = (id: string, pub = false) =>
    `('${id}', 'اسم ${id}', 'أ.', 'عنوان', 'https://x/a.png', 'نبذة', NULL, 100, 50, ${pub})`;
  await db.exec(`
    INSERT INTO public.tutors (id, name, honorific, headline, avatar_url, help_child_summary, help_child_quote, hourly_rate_min, session_duration_minutes, is_published)
      VALUES ${full('q1')}, ${full('q2')}, ${full('m1', true)}, ${full('half')};
    UPDATE public.tutors SET avatar_url = NULL WHERE id = 'half';
    INSERT INTO public.tutor_quran_offerings VALUES ('q1','hifz','age_4_7'), ('q2','hifz','age_8_12'), ('half','hifz','age_4_7');
    INSERT INTO public.tutor_school_offerings VALUES ('m1');
    INSERT INTO public.v_tutor_school_offerings VALUES ('m1','elementary','math');
    INSERT INTO public.subjects VALUES ('math','الرياضيات');
    INSERT INTO public.quran_levels VALUES ('hifz','حفظ');
    INSERT INTO public.quran_age_groups VALUES ('age_4_7','صغار'), ('age_8_12','أطفال');
    INSERT INTO public.tutor_private_info (tutor_id, country_code, phone_number) VALUES ('q1','+20','1000000001');
    INSERT INTO public.admin_users VALUES ('${ADMIN}', 'team@x', 'admin');
    INSERT INTO public.tutor_account_links VALUES ('q1', '${TU}', TRUE);
  `);
  await db.exec(read('027_auto_publication.sql'));
  await db.exec(read('028_publish_requires_slots.sql'));
  const m030 = read('030_matching_service.sql');
  await db.exec(m030);
  await db.exec(m030);
  const m031 = read('031_absent_billable.sql');
  await db.exec(m031);
  await db.exec(m031);
  const q = async (s: string, uid = '') => {
    await db.exec(`SELECT set_config('test.uid', '${uid}', false)`);
    return (await db.query<any>(s)).rows;
  };
  const pub = async (id: string) => (await q(`SELECT is_published FROM public.tutors WHERE id = '${id}'`))[0].is_published;

  // A. Accepted + complete → published without any slots; incomplete stays hidden.
  assert.equal(await pub('q1'), true, 'complete tutor without slots is published');
  assert.equal(await pub('q2'), true);
  assert.equal(await pub('m1'), true);
  assert.equal(await pub('half'), false, 'missing photo stays hidden');
  // admin-hidden tutor is never auto-published
  await q(`UPDATE public.tutor_publication_state SET admin_locked = TRUE WHERE tutor_id = 'q2'`);
  await q(`UPDATE public.tutors SET is_published = FALSE WHERE id = 'q2'`);
  await q('SELECT public.run_tutor_auto_publication()');
  assert.equal(await pub('q2'), false);
  await q(`UPDATE public.tutor_publication_state SET admin_locked = FALSE WHERE tutor_id = 'q2'`);
  await q('SELECT public.run_tutor_auto_publication()');

  // B. Public request with details.
  const lead = (await q(`SELECT public.submit_parent_lead('{"guardianName":"أم أحمد","phone":"01011111111","consent":true,
    "track":"quran","quranLevelId":"hifz","quranAgeGroupId":"age_4_7","leadFormat":"group",
    "details":{"budget":"100","period":"evening","tutorGender":"female","evil":"x","notes":"ابني ٦ سنين"}}'::jsonb) r`))[0].r;
  assert.equal(lead.success, true);
  const row = (await q(`SELECT details, lead_format, channel FROM public.parent_leads WHERE reference_code = '${lead.referenceCode}'`))[0];
  assert.equal(row.lead_format, 'group');
  assert.equal(row.channel, 'website');
  assert.equal(row.details.budget, '100');
  assert.equal(row.details.evil, undefined, 'unknown keys are dropped');

  await assert.rejects(q(`SELECT public.admin_matching_leads()`), /ADMIN_FORBIDDEN/);
  const board = (await q(`SELECT public.admin_matching_leads() r`, ADMIN))[0].r;
  assert.equal(board.length, 1);

  // Manual lead from WhatsApp.
  const manual = (await q(`SELECT public.admin_save_matching_lead('{"guardianName":"أبو مريم","phone":"0100 222 3333",
    "channel":"whatsapp","track":"quran","format":"group","quranLevelId":"hifz","quranAgeGroupId":"age_4_7",
    "details":{"budget":"80"}}'::jsonb) r`, ADMIN))[0].r;
  assert.equal(manual.success, true);
  const m = (await q(`SELECT channel, assigned_to, phone FROM public.parent_leads WHERE id = '${manual.id}'`))[0];
  assert.equal(m.channel, 'whatsapp');
  assert.equal(m.assigned_to, 'team@x');
  assert.equal(m.phone, '01002223333');

  // Internal profile + matching.
  await q(`SELECT public.admin_save_tutor_internal('q1', '{"gender":"female","availability":{"sat":["evening"]},
    "privatePrice":150,"groupPrice":90,"minPrice":80,"rating":5,"tags":["أطفال"," "]}'::jsonb)`, ADMIN);
  await q(`SELECT public.admin_save_tutor_internal('q2', '{"gender":"male","groupPrice":60}'::jsonb)`, ADMIN);
  const match = (await q(`SELECT public.admin_match_tutors('{"track":"quran","quranLevelId":"hifz","format":"group",
    "budget":"100","tutorGender":"female","days":["sat"],"period":"evening"}'::jsonb) r`, ADMIN))[0].r;
  assert.equal(match[0].id, 'q1', 'best match first');
  assert.ok(!match.some((x: any) => x.id === 'q2'), 'wrong gender excluded');
  assert.ok(!match.some((x: any) => x.id === 'm1'), 'wrong track excluded');
  assert.ok(match[0].reasons.includes('السعر في حدود الميزانية'));
  const dir = (await q(`SELECT public.admin_tutor_directory_internal() r`, ADMIN))[0].r;
  assert.equal(dir.find((x: any) => x.id === 'q1').internal.tags.length, 1);

  // C. Group waitlist → open group.
  const wl = (await q(`SELECT public.admin_group_waitlist() r`, ADMIN))[0].r;
  assert.equal(wl.length, 1);
  assert.equal(wl[0].count, 2);
  assert.equal(wl[0].quranLevelName, 'حفظ');
  const ids = wl[0].leads.map((l: any) => `"${l.id}"`).join(',');
  const grp = (await q(`SELECT public.admin_open_group_from_leads('{"tutorId":"q1","leadIds":[${ids}],"title":"حفظ صغار",
    "pricePerStudent":90,"tutorRatePerStudent":60,"sessionsPerMonth":8}'::jsonb) r`, ADMIN))[0].r;
  assert.equal(grp.success, true);
  assert.equal((await q(`SELECT count(*)::int c FROM public.tutor_group_enrollments`))[0].c, 2);
  assert.equal((await q(`SELECT public.admin_group_waitlist() r`, ADMIN))[0].r.length, 0, 'waitlist emptied');

  // D. Tutor logs a group session, admin confirms, payout.
  const students = (await q(`SELECT public.tutor_my_students() r`, TU))[0].r.students;
  assert.equal(students.length, 2);
  const subIds = students.map((s: any) => `'${s.id}'`).join(',');
  const lastMonthDay = "(date_trunc('month', CURRENT_DATE) - interval '1 day')::date";
  await assert.rejects(q(`SELECT public.tutor_log_session(ARRAY[${subIds}]::uuid[], CURRENT_DATE + 1)`, TU), /BAD_DATE/);
  await q(`SELECT public.tutor_log_session(ARRAY[${subIds}]::uuid[], CURRENT_DATE)`, TU);
  // older session last month (inserted by admin, already confirmed)
  // student absent → paid; tutor absent → not paid
  await q(`SELECT public.admin_log_session('${students[0].id}', ${lastMonthDay}, 'student_absent')`, ADMIN);
  await q(`SELECT public.admin_log_session('${students[0].id}', ${lastMonthDay} - 1, 'tutor_absent')`, ADMIN);
  const month = (await q(`SELECT public.tutor_my_month() r`, TU))[0].r;
  assert.equal(month.pendingAmount, 120);
  assert.equal(month.confirmedAmount, 0);
  const sess = (await q(`SELECT public.admin_month_sessions() r`, ADMIN))[0].r;
  await q(`SELECT public.admin_confirm_sessions(ARRAY[${sess.map((s: any) => `'${s.id}'`).join(',')}]::uuid[])`, ADMIN);
  assert.equal((await q(`SELECT public.tutor_my_month() r`, TU))[0].r.confirmedAmount, 120);
  await assert.rejects(q(`SELECT public.admin_mark_payout_paid('q1', CURRENT_DATE)`, ADMIN), /MONTH_NOT_FINISHED/);
  const paid = (await q(`SELECT public.admin_mark_payout_paid('q1', ${lastMonthDay}, 'instapay') r`, ADMIN))[0].r;
  assert.equal(paid.amount, 60);
  await assert.rejects(q(`SELECT public.admin_mark_payout_paid('q1', ${lastMonthDay})`, ADMIN), /ALREADY_PAID/);
  // payments
  await q(`SELECT public.admin_record_payment('{"subscriptionId":"${students[0].id}","amount":720,"method":"vodafone_cash"}'::jsonb)`, ADMIN);
  const pay = (await q(`SELECT public.admin_month_payouts() r`, ADMIN))[0].r;
  assert.equal(pay.collected, 720);
  assert.equal(pay.tutors[0].confirmedSessions, 2);
  // tutor cannot log for someone else's student
  await q(`INSERT INTO public.tutor_account_links VALUES ('m1', '${ADMIN}', TRUE)`);
  await assert.rejects(q(`SELECT public.tutor_log_session(ARRAY[${subIds}]::uuid[], CURRENT_DATE)`, ADMIN), /SUBSCRIPTION_FORBIDDEN/);

  console.log('matchingServiceMigration ok');
}
main().catch((e) => { console.error(e); process.exit(1); });
