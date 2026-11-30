-- =============================================================================
-- 029 — Admin: how many tutors are published per section (subject / stage /
--        Quran), to know which section is ready for its own ad campaign.
-- Read-only. Safe to run more than once.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_section_readiness()
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  RETURN (
    WITH t AS (
      SELECT tu.id, tu.is_published IS TRUE AS pub,
             EXISTS (SELECT 1 FROM public.tutor_account_links l WHERE l.tutor_id = tu.id AND l.is_active IS TRUE) AS linked
        FROM public.tutors tu
    ), school AS (
      SELECT DISTINCT o.tutor_id, o.stage_id, o.subject_id
        FROM public.v_tutor_school_offerings o
       WHERE o.course_is_active IS TRUE
    )
    SELECT jsonb_build_object(
      'subjects', (
        SELECT COALESCE(jsonb_agg(x ORDER BY (x->>'published')::int DESC, x->>'name'), '[]'::JSONB) FROM (
          SELECT jsonb_build_object('id', s.id, 'name', s.name,
                   'published', count(DISTINCT t.id) FILTER (WHERE t.pub),
                   'pending', count(DISTINCT t.id) FILTER (WHERE NOT t.pub AND t.linked)) AS x
            FROM public.subjects s
            JOIN school sc ON sc.subject_id = s.id
            JOIN t ON t.id = sc.tutor_id
           GROUP BY s.id, s.name) q),
      'stages', (
        SELECT COALESCE(jsonb_agg(x ORDER BY x->>'id'), '[]'::JSONB) FROM (
          SELECT jsonb_build_object('id', st.id, 'name', st.name,
                   'published', count(DISTINCT t.id) FILTER (WHERE t.pub),
                   'pending', count(DISTINCT t.id) FILTER (WHERE NOT t.pub AND t.linked)) AS x
            FROM public.educational_stages st
            JOIN school sc ON sc.stage_id = st.id
            JOIN t ON t.id = sc.tutor_id
           GROUP BY st.id, st.name) q),
      'quran', (
        SELECT jsonb_build_object(
                 'published', count(DISTINCT t.id) FILTER (WHERE t.pub),
                 'pending', count(DISTINCT t.id) FILTER (WHERE NOT t.pub AND t.linked))
          FROM t JOIN public.tutor_quran_offerings q ON q.tutor_id = t.id)
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_section_readiness() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_section_readiness() TO authenticated;

NOTIFY pgrst, 'reload schema';
