/** Migration 029 on PGlite: per-section published tutor counts for ads. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const ADMIN = '00000000-0000-0000-0000-0000000000ad';
const STUB = `
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $$;
CREATE TABLE public.admins (uid UUID);
CREATE FUNCTION public.is_admin() RETURNS BOOLEAN LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM public.admins WHERE uid = auth.uid()) $$;
CREATE TABLE public.tutors (id TEXT PRIMARY KEY, is_published BOOLEAN);
CREATE TABLE public.tutor_account_links (tutor_id TEXT, user_id UUID, is_active BOOLEAN);
CREATE TABLE public.subjects (id TEXT PRIMARY KEY, name TEXT);
CREATE TABLE public.educational_stages (id TEXT PRIMARY KEY, name TEXT);
CREATE TABLE public.v_tutor_school_offerings (tutor_id TEXT, stage_id TEXT, subject_id TEXT, course_is_active BOOLEAN);
CREATE TABLE public.tutor_quran_offerings (tutor_id TEXT);
`;

async function main() {
  const db = new PGlite();
  await db.exec(STUB);
  const sql = readFileSync(new URL('../supabase/migrations/029_section_readiness.sql', import.meta.url), 'utf8').replace(/NOTIFY pgrst[^;]*;/, '');
  await db.exec(sql);
  await db.exec(sql);
  await db.exec(`
    INSERT INTO public.admins VALUES ('${ADMIN}');
    INSERT INTO public.subjects VALUES ('en', 'الإنجليزي'), ('math', 'الرياضيات');
    INSERT INTO public.educational_stages VALUES ('elementary', 'ابتدائي');
    INSERT INTO public.tutors VALUES ('a', TRUE), ('b', TRUE), ('c', FALSE), ('d', FALSE), ('q', TRUE);
    INSERT INTO public.tutor_account_links VALUES ('c', '${ADMIN}', TRUE);
    INSERT INTO public.v_tutor_school_offerings VALUES
      ('a','elementary','en',TRUE), ('a','elementary','math',TRUE), ('b','elementary','en',TRUE),
      ('c','elementary','en',TRUE), ('d','elementary','en',TRUE), ('b','elementary','math',FALSE);
    INSERT INTO public.tutor_quran_offerings VALUES ('q'), ('c');
  `);
  await assert.rejects(db.query('SELECT public.admin_section_readiness() r'), /ADMIN_FORBIDDEN/);
  await db.exec(`SET test.uid = '${ADMIN}'`);
  const r = (await db.query<{ r: any }>('SELECT public.admin_section_readiness() r')).rows[0].r;
  assert.deepEqual(r.subjects[0], { id: 'en', name: 'الإنجليزي', published: 2, pending: 1 });
  assert.deepEqual(r.subjects[1], { id: 'math', name: 'الرياضيات', published: 1, pending: 0 });
  assert.deepEqual(r.stages, [{ id: 'elementary', name: 'ابتدائي', published: 2, pending: 1 }]);
  assert.deepEqual(r.quran, { published: 1, pending: 1 });
  console.log('sectionReadinessMigration ok');
}
main().catch((e) => { console.error(e); process.exit(1); });
