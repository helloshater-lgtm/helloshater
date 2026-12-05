-- =============================================================================
-- 030 — Matching service («نوفّرلك المعلم المناسب»).
--
-- A. Publication: every accepted tutor with a complete profile is published,
--    whether or not they have open slots (slots no longer hide anyone).
-- B. Lead desk: richer parent requests (budget, times, format, gender…),
--    manual leads from WhatsApp/Messenger, assignment, proposed tutors,
--    internal tutor profile (strengths, availability, prices) and ranking.
-- C. Group waitlist: group requests bucketed by section; open a group from
--    selected requests in one step.
-- D. Subscriptions, session log (tutor logs, admin confirms), parent payments
--    and monthly tutor payouts.
-- Safe to run more than once.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- A. Publication without slot requirement
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.internal_tutor_missing_items(p_tutor_id TEXT)
RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(jsonb_agg(code), '[]'::JSONB) FROM (
    SELECT 'avatar' AS code FROM public.tutors t WHERE t.id = p_tutor_id AND NULLIF(BTRIM(t.avatar_url), '') IS NULL
    UNION ALL SELECT 'avatar' FROM public.tutor_quality_reviews q WHERE q.tutor_id = p_tutor_id AND q.avatar_quality_approved IS FALSE
    UNION ALL SELECT 'headline' FROM public.tutors t WHERE t.id = p_tutor_id AND NULLIF(BTRIM(t.headline), '') IS NULL
    UNION ALL SELECT 'bio' FROM public.tutors t WHERE t.id = p_tutor_id
      AND NULLIF(BTRIM(COALESCE(t.help_child_summary, '')), '') IS NULL AND NULLIF(BTRIM(COALESCE(t.help_child_quote, '')), '') IS NULL
    UNION ALL SELECT 'price' FROM public.tutors t WHERE t.id = p_tutor_id AND COALESCE(t.hourly_rate_min, 0) <= 0
    UNION ALL SELECT 'duration' FROM public.tutors t WHERE t.id = p_tutor_id AND COALESCE(t.session_duration_minutes, 0) <= 0
    UNION ALL SELECT 'subject' WHERE NOT EXISTS (SELECT 1 FROM public.tutor_school_offerings o WHERE o.tutor_id = p_tutor_id)
                                   AND NOT EXISTS (SELECT 1 FROM public.tutor_quran_offerings q WHERE q.tutor_id = p_tutor_id)
  ) x;
$$;
REVOKE ALL ON FUNCTION public.internal_tutor_missing_items(TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.run_tutor_auto_publication()
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  r RECORD;
  v_missing JSONB;
  v_hidden INT := 0;
  v_published INT := 0;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  PERFORM set_config('shatir.auto_publication', 'on', true);

  -- Every tutor row comes from an accepted application → counts as approved.
  INSERT INTO public.tutor_publication_state (tutor_id, approved_once)
  SELECT t.id, TRUE FROM public.tutors t
  ON CONFLICT (tutor_id) DO UPDATE SET approved_once = TRUE
   WHERE public.tutor_publication_state.approved_once IS NOT TRUE;

  FOR r IN
    SELECT t.id, t.is_published, s.auto_hidden
      FROM public.tutors t
      JOIN public.tutor_publication_state s ON s.tutor_id = t.id
     WHERE s.admin_locked IS NOT TRUE
     ORDER BY t.id
     FOR UPDATE OF s
  LOOP
    SELECT COALESCE(jsonb_agg(DISTINCT e), '[]'::JSONB) INTO v_missing
      FROM jsonb_array_elements(public.internal_tutor_missing_items(r.id)) e;

    IF r.is_published AND jsonb_array_length(v_missing) > 0 THEN
      UPDATE public.tutors SET is_published = FALSE, updated_at = v_now WHERE id = r.id;
      UPDATE public.tutor_publication_state SET auto_hidden = TRUE, auto_reason = 'missing', missing = v_missing,
        no_slots_since = NULL, warned_at = NULL, last_checked_at = v_now, updated_at = v_now WHERE tutor_id = r.id;
      INSERT INTO public.tutor_notifications (tutor_id, kind, title, body, missing)
      VALUES (r.id, 'unpublished_missing', 'ملفك اتوقف مؤقتًا',
              'ملفك مش ظاهر لأولياء الأمور لأن ناقص: ' || public.internal_missing_labels(v_missing) || '. كمّلهم وهيتنشر تلقائيًا.', v_missing);
      INSERT INTO public.admin_audit_log (actor_email, action, entity_type, entity_id, tutor_id, summary, details)
      VALUES ('النظام', 'update', 'tutors', r.id, r.id, 'إيقاف تلقائي: ناقص ' || public.internal_missing_labels(v_missing),
              jsonb_build_object('changed', '["is_published"]'::JSONB, 'auto', TRUE));
      v_hidden := v_hidden + 1;

    ELSIF NOT r.is_published AND jsonb_array_length(v_missing) = 0 THEN
      BEGIN
        UPDATE public.tutors SET is_published = TRUE, updated_at = v_now WHERE id = r.id;
        UPDATE public.tutor_publication_state SET auto_hidden = FALSE, auto_reason = NULL, missing = '[]'::JSONB,
          no_slots_since = NULL, warned_at = NULL, last_checked_at = v_now, updated_at = v_now WHERE tutor_id = r.id;
        INSERT INTO public.tutor_notifications (tutor_id, kind, title, body)
        VALUES (r.id, 'published', 'ملفك اتنشر 🎉',
                'ملفك بقى ظاهر لأولياء الأمور. فريق شاطر هيرشّحك للطلبات المناسبة، وكل ما تحدّث أوقاتك ومواعيدك كل ما فرصك تزيد.');
        INSERT INTO public.admin_audit_log (actor_email, action, entity_type, entity_id, tutor_id, summary, details)
        VALUES ('النظام', 'update', 'tutors', r.id, r.id, 'نشر تلقائي: الملف مكتمل',
                jsonb_build_object('changed', '["is_published"]'::JSONB, 'auto', TRUE));
        v_published := v_published + 1;
      EXCEPTION WHEN OTHERS THEN
        UPDATE public.tutor_publication_state SET missing = jsonb_build_array('subject'), last_checked_at = v_now WHERE tutor_id = r.id;
      END;

    ELSE
      UPDATE public.tutor_publication_state SET missing = v_missing, no_slots_since = NULL, warned_at = NULL,
        last_checked_at = v_now, updated_at = v_now WHERE tutor_id = r.id;
    END IF;
  END LOOP;

  PERFORM set_config('shatir.auto_publication', 'off', true);
  RETURN jsonb_build_object('hidden', v_hidden, 'published', v_published, 'warned', 0, 'at', v_now);
END;
$$;
REVOKE ALL ON FUNCTION public.run_tutor_auto_publication() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- B. Lead desk
-- ---------------------------------------------------------------------------
ALTER TABLE public.parent_leads ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}'::JSONB;
ALTER TABLE public.parent_leads ADD COLUMN IF NOT EXISTS channel TEXT NOT NULL DEFAULT 'website';
ALTER TABLE public.parent_leads ADD COLUMN IF NOT EXISTS lead_format TEXT NOT NULL DEFAULT 'any';
ALTER TABLE public.parent_leads ADD COLUMN IF NOT EXISTS assigned_to TEXT;
ALTER TABLE public.parent_leads ADD COLUMN IF NOT EXISTS proposed_tutor_ids TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.parent_leads ADD COLUMN IF NOT EXISTS next_follow_up_at TIMESTAMPTZ;
ALTER TABLE public.parent_leads ADD COLUMN IF NOT EXISTS group_id UUID;

ALTER TABLE public.parent_leads DROP CONSTRAINT IF EXISTS parent_leads_status_check;
ALTER TABLE public.parent_leads ADD CONSTRAINT parent_leads_status_check
  CHECK (status IN ('new', 'contacted', 'matched', 'trial', 'subscribed', 'lost'));
ALTER TABLE public.parent_leads DROP CONSTRAINT IF EXISTS parent_leads_channel_check;
ALTER TABLE public.parent_leads ADD CONSTRAINT parent_leads_channel_check
  CHECK (channel IN ('website', 'whatsapp', 'messenger', 'phone', 'booking', 'other'));
ALTER TABLE public.parent_leads DROP CONSTRAINT IF EXISTS parent_leads_format_check;
ALTER TABLE public.parent_leads ADD CONSTRAINT parent_leads_format_check
  CHECK (lead_format IN ('private', 'group', 'any'));
CREATE INDEX IF NOT EXISTS parent_leads_status_idx ON public.parent_leads (status, created_at DESC);

-- Whitelisted request details (short strings only).
CREATE OR REPLACE FUNCTION public.internal_clean_lead_details(p JSONB)
RETURNS JSONB
LANGUAGE sql IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(jsonb_object_agg(k, v), '{}'::JSONB) FROM (
    SELECT k, to_jsonb(left(BTRIM(p->>k), 300)) AS v
      FROM unnest(ARRAY['subjectId', 'subjectLabel', 'stageId', 'gradeLabel', 'quranLevelId', 'quranAgeGroupId',
                        'budget', 'budgetLabel', 'times', 'days', 'period', 'tutorGender', 'notes', 'childName', 'country']) k
     WHERE jsonb_typeof(p) = 'object' AND NULLIF(BTRIM(p->>k), '') IS NOT NULL
  ) x;
$$;

CREATE OR REPLACE FUNCTION public.submit_parent_lead(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_name text := btrim(coalesce(p_payload->>'guardianName', ''));
  v_country text := coalesce(nullif(btrim(p_payload->>'countryCode'), ''), '+20');
  v_phone text;
  v_age_text text := translate(btrim(coalesce(p_payload->>'childAge', '')), '٠١٢٣٤٥٦٧٨٩', '0123456789');
  v_age smallint;
  v_request text := coalesce(nullif(btrim(p_payload->>'requestType'), ''), 'trial');
  v_track text := nullif(btrim(p_payload->>'track'), '');
  v_tutor text := nullif(btrim(p_payload->>'tutorId'), '');
  v_option_text text := nullif(btrim(p_payload->>'courseOptionId'), '');
  v_format text := coalesce(nullif(btrim(p_payload->>'leadFormat'), ''), 'any');
  v_details jsonb := public.internal_clean_lead_details(coalesce(p_payload->'details', '{}'::jsonb));
  v_option uuid;
  v_headers jsonb;
  v_ip text;
  v_ip_hash text;
  v_existing text;
  v_code text;
  v_try integer := 0;
begin
  if coalesce((p_payload->>'consent')::boolean, false) is not true then
    raise exception 'يرجى الموافقة على استخدام بياناتك للتواصل معك بخصوص طلبك.';
  end if;
  if char_length(v_name) not between 2 and 80 then
    raise exception 'يرجى كتابة اسم ولي الأمر.';
  end if;
  if v_country !~ '^\+[0-9]{1,4}$' then
    raise exception 'كود الدولة غير صحيح.';
  end if;

  v_phone := regexp_replace(
    translate(coalesce(p_payload->>'phone', ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'),
    '[^0-9]', '', 'g'
  );
  if char_length(v_phone) not between 8 and 15 then
    raise exception 'يرجى كتابة رقم موبايل صحيح.';
  end if;

  if v_age_text <> '' then
    if v_age_text !~ '^[0-9]{1,2}$' or v_age_text::integer not between 3 and 25 then
      raise exception 'يرجى كتابة سن الطفل بشكل صحيح.';
    end if;
    v_age := v_age_text::smallint;
  end if;

  if v_request not in ('trial', 'private', 'group', 'recommendation') then
    v_request := 'trial';
  end if;
  if v_format not in ('private', 'group', 'any') then
    v_format := 'any';
  end if;
  if v_track is not null and v_track not in ('school', 'quran') then
    v_track := null;
  end if;
  if v_tutor is not null and not exists (
    select 1 from public.tutors where id = v_tutor and is_published = true
  ) then
    v_tutor := null;
  end if;
  if v_option_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select id into v_option from public.school_course_options where id = v_option_text::uuid;
  end if;

  begin
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    v_headers := null;
  end;
  v_ip := nullif(btrim(coalesce(
    v_headers->>'cf-connecting-ip',
    split_part(coalesce(v_headers->>'x-forwarded-for', ''), ',', 1)
  )), '');
  if v_ip is not null then
    v_ip_hash := encode(sha256(convert_to(v_ip || '|' || current_date::text, 'UTF8')), 'hex');
  end if;

  perform pg_advisory_xact_lock(hashtext('parent_lead_' || v_country || v_phone));

  if v_ip_hash is not null and (
    select count(*) from public.parent_leads
    where ip_hash = v_ip_hash and created_at > now() - interval '1 hour'
  ) >= 15 then
    raise exception 'تم إرسال طلبات كثيرة. يرجى المحاولة لاحقًا أو التواصل معنا عبر واتساب.';
  end if;

  select reference_code into v_existing
    from public.parent_leads
   where country_code = v_country
     and phone = v_phone
     and tutor_id is not distinct from v_tutor
     and track is not distinct from v_track
     and status <> 'lost'
     and created_at > now() - interval '24 hours'
   order by created_at desc
   limit 1;
  if v_existing is not null then
    update public.parent_leads
       set details = details || v_details,
           lead_format = case when v_format <> 'any' then v_format else lead_format end,
           updated_at = now()
     where reference_code = v_existing;
    return jsonb_build_object('success', true, 'referenceCode', v_existing, 'alreadyExists', true);
  end if;

  if (
    select count(*) from public.parent_leads
    where country_code = v_country and phone = v_phone
      and created_at > now() - interval '24 hours'
  ) >= 5 then
    raise exception 'تم إرسال طلبات كثيرة بهذا الرقم. سنتواصل معك قريبًا.';
  end if;

  loop
    v_try := v_try + 1;
    v_code := 'P-' || upper(substr(md5(gen_random_uuid()::text), 1, 7));
    begin
      insert into public.parent_leads (
        reference_code, guardian_name, country_code, phone, child_age,
        request_type, track, tutor_id, course_option_id,
        quran_age_group_id, quran_level_id,
        utm_source, utm_medium, utm_campaign, utm_content, utm_term,
        gclid, fbclid, landing_page, referrer, consent_at, ip_hash,
        details, lead_format, channel
      ) values (
        v_code, v_name, v_country, v_phone, v_age,
        v_request, v_track, v_tutor, v_option,
        left(nullif(btrim(p_payload->>'quranAgeGroupId'), ''), 60),
        left(nullif(btrim(p_payload->>'quranLevelId'), ''), 60),
        left(nullif(btrim(p_payload->>'utmSource'), ''), 120),
        left(nullif(btrim(p_payload->>'utmMedium'), ''), 120),
        left(nullif(btrim(p_payload->>'utmCampaign'), ''), 160),
        left(nullif(btrim(p_payload->>'utmContent'), ''), 160),
        left(nullif(btrim(p_payload->>'utmTerm'), ''), 160),
        left(nullif(btrim(p_payload->>'gclid'), ''), 200),
        left(nullif(btrim(p_payload->>'fbclid'), ''), 200),
        left(nullif(btrim(p_payload->>'landingPage'), ''), 300),
        left(nullif(btrim(p_payload->>'referrer'), ''), 300),
        now(), v_ip_hash,
        v_details, v_format, 'website'
      );
      exit;
    exception when unique_violation then
      if v_try >= 5 then
        raise exception 'تعذر تسجيل الطلب حاليًا. يرجى إعادة المحاولة.';
      end if;
    end;
  end loop;

  return jsonb_build_object('success', true, 'referenceCode', v_code, 'alreadyExists', false);
end;
$function$;
GRANT EXECUTE ON FUNCTION public.submit_parent_lead(jsonb) TO anon, authenticated;

-- Old status editor also accepts «matched».
CREATE OR REPLACE FUNCTION public.admin_update_parent_lead(p_lead_id uuid, p_status text DEFAULT NULL::text, p_admin_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_status text := nullif(btrim(p_status), '');
begin
  if not public.is_admin() then
    raise exception 'غير مصرح: هذا الإجراء مخصص لمديري منصة شاطر فقط.';
  end if;
  if v_status is not null and v_status not in ('new', 'contacted', 'matched', 'trial', 'subscribed', 'lost') then
    raise exception 'حالة الطلب غير صحيحة.';
  end if;
  update public.parent_leads
     set status = coalesce(v_status, status),
         admin_notes = case when p_admin_notes is null then admin_notes
                            else nullif(btrim(left(p_admin_notes, 2000)), '') end,
         contacted_at = case when v_status is not null and v_status <> 'new'
                             then coalesce(contacted_at, now()) else contacted_at end,
         updated_at = now()
   where id = p_lead_id;
  if not found then
    raise exception 'الطلب غير موجود.';
  end if;
  return jsonb_build_object('success', true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.internal_admin_email()
RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$ SELECT email FROM public.admin_users WHERE user_id = auth.uid() LIMIT 1 $$;
REVOKE ALL ON FUNCTION public.internal_admin_email() FROM PUBLIC, anon, authenticated;

-- Lead board for the matching desk.
CREATE OR REPLACE FUNCTION public.admin_matching_leads(p_status TEXT DEFAULT NULL, p_limit INT DEFAULT 300)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin_staff() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(x ORDER BY x->>'createdAt' DESC) FROM (
      SELECT jsonb_build_object(
        'id', l.id, 'code', l.reference_code, 'status', l.status, 'guardianName', l.guardian_name,
        'countryCode', l.country_code, 'phone', l.phone, 'childAge', l.child_age, 'track', l.track,
        'requestType', l.request_type, 'format', l.lead_format, 'channel', l.channel, 'details', l.details,
        'tutorId', l.tutor_id, 'tutorName', t.name, 'assignedTo', l.assigned_to,
        'proposed', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', pt.id, 'name', pt.name)), '[]'::JSONB)
                       FROM public.tutors pt WHERE pt.id = ANY(l.proposed_tutor_ids)),
        'nextFollowUpAt', l.next_follow_up_at, 'groupId', l.group_id, 'notes', l.admin_notes,
        'quranLevelId', l.quran_level_id, 'quranAgeGroupId', l.quran_age_group_id,
        'utmCampaign', l.utm_campaign, 'createdAt', l.created_at, 'updatedAt', l.updated_at
      ) AS x
        FROM public.parent_leads l
        LEFT JOIN public.tutors t ON t.id = l.tutor_id
       WHERE p_status IS NULL OR l.status = p_status
       ORDER BY l.created_at DESC
       LIMIT LEAST(GREATEST(COALESCE(p_limit, 300), 1), 1000)
    ) s
  ), '[]'::JSONB);
END;
$$;

-- Create (manual lead from WhatsApp / Messenger / phone) or update a lead.
CREATE OR REPLACE FUNCTION public.admin_save_matching_lead(p JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_id UUID := NULLIF(p->>'id', '')::UUID;
  v_status TEXT := NULLIF(BTRIM(p->>'status'), '');
  v_track TEXT := NULLIF(BTRIM(p->>'track'), '');
  v_format TEXT := COALESCE(NULLIF(BTRIM(p->>'format'), ''), 'any');
  v_channel TEXT := COALESCE(NULLIF(BTRIM(p->>'channel'), ''), 'whatsapp');
  v_phone TEXT := regexp_replace(translate(COALESCE(p->>'phone', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '[^0-9]', '', 'g');
  v_name TEXT := BTRIM(COALESCE(p->>'guardianName', ''));
  v_age SMALLINT := NULLIF(regexp_replace(translate(COALESCE(p->>'childAge', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '[^0-9]', '', 'g'), '')::SMALLINT;
  v_proposed TEXT[];
  v_code TEXT;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  IF v_status IS NOT NULL AND v_status NOT IN ('new', 'contacted', 'matched', 'trial', 'subscribed', 'lost') THEN RAISE EXCEPTION 'BAD_STATUS'; END IF;
  IF v_track IS NOT NULL AND v_track NOT IN ('school', 'quran') THEN v_track := NULL; END IF;
  IF v_format NOT IN ('private', 'group', 'any') THEN v_format := 'any'; END IF;
  IF v_channel NOT IN ('website', 'whatsapp', 'messenger', 'phone', 'booking', 'other') THEN v_channel := 'other'; END IF;
  IF v_age IS NOT NULL AND (v_age < 3 OR v_age > 25) THEN v_age := NULL; END IF;
  IF p ? 'proposedTutorIds' THEN
    SELECT COALESCE(array_agg(t.id), '{}') INTO v_proposed FROM public.tutors t
     WHERE t.id IN (SELECT jsonb_array_elements_text(p->'proposedTutorIds'));
  END IF;

  IF v_id IS NULL THEN
    IF char_length(v_name) < 2 THEN RAISE EXCEPTION 'اكتب اسم ولي الأمر'; END IF;
    IF char_length(v_phone) NOT BETWEEN 8 AND 15 THEN RAISE EXCEPTION 'اكتب رقم موبايل صحيح'; END IF;
    v_code := 'P-' || upper(substr(md5(gen_random_uuid()::TEXT), 1, 7));
    INSERT INTO public.parent_leads (reference_code, status, guardian_name, country_code, phone, child_age, request_type,
      track, quran_level_id, quran_age_group_id, details, lead_format, channel, assigned_to, proposed_tutor_ids,
      next_follow_up_at, admin_notes, consent_at)
    VALUES (v_code, COALESCE(v_status, 'new'), left(v_name, 80), COALESCE(NULLIF(BTRIM(p->>'countryCode'), ''), '+20'), v_phone, v_age,
      'recommendation', v_track, NULLIF(p->>'quranLevelId', ''), NULLIF(p->>'quranAgeGroupId', ''),
      public.internal_clean_lead_details(COALESCE(p->'details', '{}'::JSONB)), v_format, v_channel,
      COALESCE(NULLIF(BTRIM(p->>'assignedTo'), ''), public.internal_admin_email()), COALESCE(v_proposed, '{}'),
      NULLIF(p->>'nextFollowUpAt', '')::TIMESTAMPTZ, NULLIF(BTRIM(left(p->>'notes', 2000)), ''), NOW())
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.parent_leads SET
      status = COALESCE(v_status, status),
      guardian_name = CASE WHEN char_length(v_name) >= 2 THEN left(v_name, 80) ELSE guardian_name END,
      phone = CASE WHEN char_length(v_phone) BETWEEN 8 AND 15 THEN v_phone ELSE phone END,
      child_age = CASE WHEN p ? 'childAge' THEN v_age ELSE child_age END,
      track = CASE WHEN p ? 'track' THEN v_track ELSE track END,
      lead_format = CASE WHEN p ? 'format' THEN v_format ELSE lead_format END,
      quran_level_id = CASE WHEN p ? 'quranLevelId' THEN NULLIF(p->>'quranLevelId', '') ELSE quran_level_id END,
      quran_age_group_id = CASE WHEN p ? 'quranAgeGroupId' THEN NULLIF(p->>'quranAgeGroupId', '') ELSE quran_age_group_id END,
      details = CASE WHEN p ? 'details' THEN public.internal_clean_lead_details(p->'details') ELSE details END,
      assigned_to = CASE WHEN p ? 'assignedTo' THEN NULLIF(BTRIM(p->>'assignedTo'), '') ELSE assigned_to END,
      proposed_tutor_ids = COALESCE(v_proposed, proposed_tutor_ids),
      next_follow_up_at = CASE WHEN p ? 'nextFollowUpAt' THEN NULLIF(p->>'nextFollowUpAt', '')::TIMESTAMPTZ ELSE next_follow_up_at END,
      admin_notes = CASE WHEN p ? 'notes' THEN NULLIF(BTRIM(left(p->>'notes', 2000)), '') ELSE admin_notes END,
      contacted_at = CASE WHEN COALESCE(v_status, 'new') <> 'new' THEN COALESCE(contacted_at, NOW()) ELSE contacted_at END,
      updated_at = NOW()
    WHERE id = v_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'LEAD_NOT_FOUND'; END IF;
  END IF;
  RETURN jsonb_build_object('success', TRUE, 'id', v_id);
END;
$$;

-- Internal tutor profile (team-only).
CREATE TABLE IF NOT EXISTS public.tutor_internal_profiles (
  tutor_id TEXT PRIMARY KEY REFERENCES public.tutors(id) ON DELETE CASCADE,
  gender TEXT CHECK (gender IS NULL OR gender IN ('male', 'female')),
  strengths TEXT,
  tags TEXT[] NOT NULL DEFAULT '{}',
  availability JSONB NOT NULL DEFAULT '{}'::JSONB,   -- {"sat":["morning","evening"], ...}
  private_price INT CHECK (private_price IS NULL OR private_price >= 0),
  group_price INT CHECK (group_price IS NULL OR group_price >= 0),
  min_price INT CHECK (min_price IS NULL OR min_price >= 0),
  accepts_groups BOOLEAN NOT NULL DEFAULT TRUE,
  accepts_starter_price BOOLEAN NOT NULL DEFAULT FALSE,
  internal_rating SMALLINT CHECK (internal_rating IS NULL OR internal_rating BETWEEN 1 AND 5),
  notes TEXT,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.tutor_internal_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tutor_internal_profiles FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_tutor_directory_internal()
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin_staff() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', t.id, 'name', t.name, 'honorific', t.honorific, 'avatarUrl', t.avatar_url, 'published', t.is_published,
      'publicPriceMin', t.hourly_rate_min, 'publicPriceMax', t.hourly_rate_max,
      'whatsapp', COALESCE(NULLIF(pi.whatsapp_number, ''), pi.phone_number), 'countryCode', pi.country_code,
      'isQuran', EXISTS (SELECT 1 FROM public.tutor_quran_offerings q WHERE q.tutor_id = t.id),
      'subjects', (SELECT COALESCE(jsonb_agg(DISTINCT s.name), '[]'::JSONB) FROM public.v_tutor_school_offerings o
                     JOIN public.subjects s ON s.id = o.subject_id WHERE o.tutor_id = t.id),
      'stages', (SELECT COALESCE(jsonb_agg(DISTINCT o.stage_id), '[]'::JSONB) FROM public.v_tutor_school_offerings o WHERE o.tutor_id = t.id),
      'quranLevels', (SELECT COALESCE(jsonb_agg(DISTINCT q.level_id), '[]'::JSONB) FROM public.tutor_quran_offerings q WHERE q.tutor_id = t.id),
      'openTrialSlots', (SELECT count(*) FROM public.tutor_available_slots s WHERE s.tutor_id = t.id AND s.is_available
                           AND s.is_booked IS NOT TRUE AND s.admin_suspended IS NOT TRUE AND s.slot_date >= CURRENT_DATE),
      'activeStudents', (SELECT count(*) FROM public.student_subscriptions ss WHERE ss.tutor_id = t.id AND ss.status = 'active'),
      'internal', CASE WHEN ip.tutor_id IS NULL THEN NULL ELSE jsonb_build_object(
        'gender', ip.gender, 'strengths', ip.strengths, 'tags', to_jsonb(ip.tags), 'availability', ip.availability,
        'privatePrice', ip.private_price, 'groupPrice', ip.group_price, 'minPrice', ip.min_price,
        'acceptsGroups', ip.accepts_groups, 'acceptsStarterPrice', ip.accepts_starter_price,
        'rating', ip.internal_rating, 'notes', ip.notes, 'updatedBy', ip.updated_by, 'updatedAt', ip.updated_at) END
    ) ORDER BY t.is_published DESC, t.name)
      FROM public.tutors t
      LEFT JOIN public.tutor_private_info pi ON pi.tutor_id = t.id
      LEFT JOIN public.tutor_internal_profiles ip ON ip.tutor_id = t.id
  ), '[]'::JSONB);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_tutor_internal(p_tutor_id TEXT, p JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE v_tags TEXT[];
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tutors WHERE id = p_tutor_id) THEN RAISE EXCEPTION 'TUTOR_NOT_FOUND'; END IF;
  SELECT COALESCE(array_agg(DISTINCT left(BTRIM(v), 40)) FILTER (WHERE BTRIM(v) <> ''), '{}') INTO v_tags
    FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(p->'tags') = 'array' THEN p->'tags' ELSE '[]'::JSONB END) v;
  INSERT INTO public.tutor_internal_profiles AS ip (tutor_id, gender, strengths, tags, availability, private_price, group_price,
    min_price, accepts_groups, accepts_starter_price, internal_rating, notes, updated_by, updated_at)
  VALUES (p_tutor_id,
    CASE WHEN p->>'gender' IN ('male', 'female') THEN p->>'gender' END,
    NULLIF(BTRIM(left(p->>'strengths', 1000)), ''), v_tags,
    CASE WHEN jsonb_typeof(p->'availability') = 'object' THEN p->'availability' ELSE '{}'::JSONB END,
    NULLIF(p->>'privatePrice', '')::INT, NULLIF(p->>'groupPrice', '')::INT, NULLIF(p->>'minPrice', '')::INT,
    COALESCE((p->>'acceptsGroups')::BOOLEAN, TRUE), COALESCE((p->>'acceptsStarterPrice')::BOOLEAN, FALSE),
    NULLIF(p->>'rating', '')::SMALLINT, NULLIF(BTRIM(left(p->>'notes', 2000)), ''), public.internal_admin_email(), NOW())
  ON CONFLICT (tutor_id) DO UPDATE SET
    gender = EXCLUDED.gender, strengths = EXCLUDED.strengths, tags = EXCLUDED.tags, availability = EXCLUDED.availability,
    private_price = EXCLUDED.private_price, group_price = EXCLUDED.group_price, min_price = EXCLUDED.min_price,
    accepts_groups = EXCLUDED.accepts_groups, accepts_starter_price = EXCLUDED.accepts_starter_price,
    internal_rating = EXCLUDED.internal_rating, notes = EXCLUDED.notes, updated_by = EXCLUDED.updated_by, updated_at = NOW();
  RETURN jsonb_build_object('success', TRUE);
END;
$$;

-- Ranked tutor suggestions for a request.
-- p: {track, subjectId, stageId, quranLevelId, budget, format, tutorGender, days:[...], period}
CREATE OR REPLACE FUNCTION public.admin_match_tutors(p JSONB)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_track TEXT := NULLIF(p->>'track', '');
  v_subject TEXT := NULLIF(p->>'subjectId', '');
  v_stage TEXT := NULLIF(p->>'stageId', '');
  v_level TEXT := NULLIF(p->>'quranLevelId', '');
  v_budget INT := NULLIF(regexp_replace(COALESCE(p->>'budget', ''), '[^0-9]', '', 'g'), '')::INT;
  v_group BOOLEAN := p->>'format' = 'group';
  v_gender TEXT := NULLIF(p->>'tutorGender', '');
  v_period TEXT := NULLIF(p->>'period', '');
  v_days TEXT[] := ARRAY(SELECT jsonb_array_elements_text(CASE WHEN jsonb_typeof(p->'days') = 'array' THEN p->'days' ELSE '[]'::JSONB END));
BEGIN
  IF NOT public.is_admin_staff() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(r ORDER BY (r->>'score')::INT DESC, r->>'name') FROM (
      SELECT jsonb_build_object(
        'id', c.id, 'name', c.name, 'honorific', c.honorific, 'avatarUrl', c.avatar_url, 'published', c.is_published,
        'whatsapp', c.whatsapp, 'countryCode', c.country_code, 'price', c.price, 'minPrice', c.min_price,
        'strengths', c.strengths, 'tags', to_jsonb(c.tags), 'availability', c.availability, 'rating', c.internal_rating,
        'openTrialSlots', c.open_slots, 'activeStudents', c.active_students, 'hasInternal', c.has_internal,
        'score', c.score, 'reasons', to_jsonb(c.reasons)) AS r
      FROM (
        SELECT b.*,
          (CASE WHEN v_budget IS NULL OR b.price IS NULL THEN 0
                WHEN b.price <= v_budget THEN 25
                WHEN COALESCE(b.min_price, b.price) <= v_budget THEN 15 ELSE -20 END)
          + (CASE WHEN v_gender IS NULL OR b.gender IS NULL THEN 0 WHEN b.gender = v_gender THEN 15 ELSE -100 END)
          + (CASE WHEN b.day_hits > 0 AND b.period_hit THEN 20 WHEN b.day_hits > 0 OR b.period_hit THEN 10 ELSE 0 END)
          + COALESCE(b.internal_rating, 3) * 4
          + (CASE WHEN b.open_slots > 0 THEN 5 ELSE 0 END)
          + (CASE WHEN b.is_published THEN 5 ELSE 0 END)
          + (CASE WHEN b.accepts_starter_price THEN 5 ELSE 0 END)
          - LEAST(b.active_students, 10) AS score,
          array_remove(ARRAY[
            CASE WHEN v_budget IS NOT NULL AND b.price IS NOT NULL AND b.price <= v_budget THEN 'السعر في حدود الميزانية'
                 WHEN v_budget IS NOT NULL AND COALESCE(b.min_price, b.price) <= v_budget THEN 'يقبل التفاوض للميزانية'
                 WHEN v_budget IS NOT NULL AND b.price IS NOT NULL THEN 'أغلى من الميزانية' END,
            CASE WHEN v_gender IS NOT NULL AND b.gender = v_gender THEN CASE v_gender WHEN 'female' THEN 'معلمة' ELSE 'معلم' END END,
            CASE WHEN b.day_hits > 0 AND b.period_hit THEN 'متاح في الأيام والفترة المطلوبة'
                 WHEN b.day_hits > 0 THEN 'متاح في بعض الأيام المطلوبة'
                 WHEN b.period_hit THEN 'متاح في الفترة المطلوبة' END,
            CASE WHEN b.open_slots > 0 THEN 'عنده مواعيد تجربة مفتوحة' END,
            CASE WHEN NOT b.has_internal THEN 'ملفه الداخلي لسه مش متكمّل' END
          ], NULL) AS reasons
        FROM (
          SELECT t.id, t.name, t.honorific, t.avatar_url, t.is_published,
            COALESCE(NULLIF(pi.whatsapp_number, ''), pi.phone_number) AS whatsapp, pi.country_code,
            CASE WHEN v_group THEN COALESCE(ip.group_price, ip.private_price, t.hourly_rate_min)
                 ELSE COALESCE(ip.private_price, t.hourly_rate_min) END AS price,
            ip.min_price, ip.gender, ip.strengths, COALESCE(ip.tags, '{}') AS tags, COALESCE(ip.availability, '{}'::JSONB) AS availability,
            ip.internal_rating, COALESCE(ip.accepts_starter_price, FALSE) AS accepts_starter_price, ip.tutor_id IS NOT NULL AS has_internal,
            (SELECT count(*) FROM unnest(v_days) d WHERE jsonb_typeof(ip.availability->d) = 'array'
               AND jsonb_array_length(ip.availability->d) > 0) AS day_hits,
            (v_period IS NOT NULL AND EXISTS (SELECT 1 FROM jsonb_each(COALESCE(ip.availability, '{}'::JSONB)) e
               WHERE jsonb_typeof(e.value) = 'array' AND e.value ? v_period
                 AND (cardinality(v_days) = 0 OR e.key = ANY(v_days)))) AS period_hit,
            (SELECT count(*) FROM public.tutor_available_slots s WHERE s.tutor_id = t.id AND s.is_available
               AND s.is_booked IS NOT TRUE AND s.admin_suspended IS NOT TRUE AND s.slot_date >= CURRENT_DATE) AS open_slots,
            (SELECT count(*) FROM public.student_subscriptions ss WHERE ss.tutor_id = t.id AND ss.status = 'active') AS active_students
          FROM public.tutors t
          LEFT JOIN public.tutor_private_info pi ON pi.tutor_id = t.id
          LEFT JOIN public.tutor_internal_profiles ip ON ip.tutor_id = t.id
          LEFT JOIN public.tutor_publication_state ps ON ps.tutor_id = t.id
          WHERE ps.admin_locked IS NOT TRUE
            AND (NOT v_group OR COALESCE(ip.accepts_groups, TRUE))
            AND (
              (v_track = 'quran' AND EXISTS (SELECT 1 FROM public.tutor_quran_offerings q WHERE q.tutor_id = t.id
                                               AND (v_level IS NULL OR q.level_id = v_level)))
              OR (v_track = 'school' AND EXISTS (SELECT 1 FROM public.v_tutor_school_offerings o WHERE o.tutor_id = t.id
                                               AND (v_subject IS NULL OR o.subject_id = v_subject)
                                               AND (v_stage IS NULL OR o.stage_id = v_stage)))
              OR v_track IS NULL
            )
        ) b
      ) c
      WHERE c.score > -50
      ORDER BY c.score DESC
      LIMIT 30
    ) s
  ), '[]'::JSONB);
END;
$$;

-- ---------------------------------------------------------------------------
-- D (tables first, used by C). Subscriptions, sessions, payments, payouts
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID REFERENCES public.parent_leads(id) ON DELETE SET NULL,
  tutor_id TEXT NOT NULL REFERENCES public.tutors(id) ON DELETE RESTRICT,
  group_id UUID REFERENCES public.tutor_groups(id) ON DELETE SET NULL,
  student_name TEXT NOT NULL,
  guardian_name TEXT,
  phone TEXT,
  format TEXT NOT NULL DEFAULT 'private' CHECK (format IN ('private', 'group')),
  subject_label TEXT,
  sessions_per_month INT NOT NULL DEFAULT 8 CHECK (sessions_per_month BETWEEN 1 AND 60),
  parent_price_per_session INT NOT NULL DEFAULT 0 CHECK (parent_price_per_session >= 0),
  tutor_rate_per_session INT NOT NULL DEFAULT 0 CHECK (tutor_rate_per_session >= 0),
  currency TEXT NOT NULL DEFAULT 'ج.م',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'ended')),
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS student_subscriptions_tutor_idx ON public.student_subscriptions (tutor_id, status);
ALTER TABLE public.student_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_subscriptions FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.tutor_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL REFERENCES public.student_subscriptions(id) ON DELETE CASCADE,
  tutor_id TEXT NOT NULL REFERENCES public.tutors(id) ON DELETE RESTRICT,
  session_date DATE NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 50 CHECK (duration_minutes BETWEEN 10 AND 240),
  status TEXT NOT NULL DEFAULT 'done' CHECK (status IN ('done', 'student_absent', 'tutor_absent', 'cancelled')),
  logged_by TEXT NOT NULL DEFAULT 'tutor' CHECK (logged_by IN ('tutor', 'admin')),
  confirmed_at TIMESTAMPTZ,
  confirmed_by TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (subscription_id, session_date)
);
CREATE INDEX IF NOT EXISTS tutor_sessions_tutor_idx ON public.tutor_sessions (tutor_id, session_date);
ALTER TABLE public.tutor_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tutor_sessions FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.subscription_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL REFERENCES public.student_subscriptions(id) ON DELETE CASCADE,
  amount INT NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL DEFAULT 'instapay' CHECK (method IN ('instapay', 'vodafone_cash', 'bank', 'cash', 'card', 'other')),
  period_month DATE NOT NULL,
  reference TEXT,
  notes TEXT,
  recorded_by TEXT,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS subscription_payments_month_idx ON public.subscription_payments (period_month);
ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.subscription_payments FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.tutor_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tutor_id TEXT NOT NULL REFERENCES public.tutors(id) ON DELETE RESTRICT,
  period_month DATE NOT NULL,
  sessions_count INT NOT NULL DEFAULT 0,
  amount INT NOT NULL DEFAULT 0,
  method TEXT,
  reference TEXT,
  paid_by TEXT,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tutor_id, period_month)
);
ALTER TABLE public.tutor_payouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tutor_payouts FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.internal_month_start(p DATE)
RETURNS DATE LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp
AS $$ SELECT date_trunc('month', COALESCE(p, CURRENT_DATE))::DATE $$;

-- Subscriptions (admin) ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_list_subscriptions(p_month DATE DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE v_m DATE := public.internal_month_start(p_month);
BEGIN
  IF NOT public.is_admin_staff() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', s.id, 'leadId', s.lead_id, 'tutorId', s.tutor_id, 'tutorName', t.name, 'groupId', s.group_id, 'groupTitle', g.title,
      'studentName', s.student_name, 'guardianName', s.guardian_name, 'phone', s.phone, 'format', s.format,
      'subjectLabel', s.subject_label, 'sessionsPerMonth', s.sessions_per_month,
      'parentPrice', s.parent_price_per_session, 'tutorRate', s.tutor_rate_per_session, 'currency', s.currency,
      'status', s.status, 'startDate', s.start_date, 'notes', s.notes,
      'monthSessions', (SELECT count(*) FROM public.tutor_sessions x WHERE x.subscription_id = s.id AND x.status = 'done'
                          AND x.session_date >= v_m AND x.session_date < v_m + INTERVAL '1 month'),
      'monthPaid', (SELECT COALESCE(sum(amount), 0) FROM public.subscription_payments pmt WHERE pmt.subscription_id = s.id AND pmt.period_month = v_m),
      'monthDue', s.sessions_per_month * s.parent_price_per_session
    ) ORDER BY s.status, s.created_at DESC)
      FROM public.student_subscriptions s
      JOIN public.tutors t ON t.id = s.tutor_id
      LEFT JOIN public.tutor_groups g ON g.id = s.group_id
  ), '[]'::JSONB);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_subscription(p JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_id UUID := NULLIF(p->>'id', '')::UUID;
  v_lead UUID := NULLIF(p->>'leadId', '')::UUID;
  v_tutor TEXT := NULLIF(p->>'tutorId', '');
  v_format TEXT := COALESCE(NULLIF(p->>'format', ''), 'private');
  v_status TEXT := COALESCE(NULLIF(p->>'status', ''), 'active');
  l public.parent_leads%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  IF v_format NOT IN ('private', 'group') OR v_status NOT IN ('active', 'paused', 'ended') THEN RAISE EXCEPTION 'BAD_INPUT'; END IF;
  IF v_lead IS NOT NULL THEN SELECT * INTO l FROM public.parent_leads WHERE id = v_lead; END IF;
  IF v_id IS NULL THEN
    IF v_tutor IS NULL OR NOT EXISTS (SELECT 1 FROM public.tutors WHERE id = v_tutor) THEN RAISE EXCEPTION 'اختار المعلم'; END IF;
    INSERT INTO public.student_subscriptions (lead_id, tutor_id, group_id, student_name, guardian_name, phone, format, subject_label,
      sessions_per_month, parent_price_per_session, tutor_rate_per_session, status, start_date, notes, created_by)
    VALUES (v_lead, v_tutor, NULLIF(p->>'groupId', '')::UUID,
      COALESCE(NULLIF(BTRIM(p->>'studentName'), ''), l.details->>'childName', l.guardian_name, 'طالب'),
      COALESCE(NULLIF(BTRIM(p->>'guardianName'), ''), l.guardian_name),
      COALESCE(NULLIF(BTRIM(p->>'phone'), ''), CASE WHEN l.id IS NOT NULL THEN l.country_code || l.phone END),
      v_format, NULLIF(BTRIM(p->>'subjectLabel'), ''),
      COALESCE(NULLIF(p->>'sessionsPerMonth', '')::INT, 8), COALESCE(NULLIF(p->>'parentPrice', '')::INT, 0),
      COALESCE(NULLIF(p->>'tutorRate', '')::INT, 0), v_status, COALESCE(NULLIF(p->>'startDate', '')::DATE, CURRENT_DATE),
      NULLIF(BTRIM(p->>'notes'), ''), public.internal_admin_email())
    RETURNING id INTO v_id;
    IF v_lead IS NOT NULL THEN
      UPDATE public.parent_leads SET status = 'subscribed', updated_at = NOW() WHERE id = v_lead;
    END IF;
  ELSE
    UPDATE public.student_subscriptions SET
      tutor_id = COALESCE(v_tutor, tutor_id),
      student_name = COALESCE(NULLIF(BTRIM(p->>'studentName'), ''), student_name),
      guardian_name = COALESCE(NULLIF(BTRIM(p->>'guardianName'), ''), guardian_name),
      phone = COALESCE(NULLIF(BTRIM(p->>'phone'), ''), phone),
      format = v_format, subject_label = COALESCE(NULLIF(BTRIM(p->>'subjectLabel'), ''), subject_label),
      sessions_per_month = COALESCE(NULLIF(p->>'sessionsPerMonth', '')::INT, sessions_per_month),
      parent_price_per_session = COALESCE(NULLIF(p->>'parentPrice', '')::INT, parent_price_per_session),
      tutor_rate_per_session = COALESCE(NULLIF(p->>'tutorRate', '')::INT, tutor_rate_per_session),
      status = v_status, notes = CASE WHEN p ? 'notes' THEN NULLIF(BTRIM(p->>'notes'), '') ELSE notes END,
      updated_at = NOW()
    WHERE id = v_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  END IF;
  RETURN jsonb_build_object('success', TRUE, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_record_payment(p JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE v_id UUID; v_method TEXT := COALESCE(NULLIF(p->>'method', ''), 'instapay');
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  IF v_method NOT IN ('instapay', 'vodafone_cash', 'bank', 'cash', 'card', 'other') THEN v_method := 'other'; END IF;
  INSERT INTO public.subscription_payments (subscription_id, amount, method, period_month, reference, notes, recorded_by)
  VALUES ((p->>'subscriptionId')::UUID, (p->>'amount')::INT, v_method,
          public.internal_month_start(NULLIF(p->>'month', '')::DATE), NULLIF(BTRIM(p->>'reference'), ''),
          NULLIF(BTRIM(p->>'notes'), ''), public.internal_admin_email())
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('success', TRUE, 'id', v_id);
END;
$$;

-- Sessions ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.internal_log_session(p_sub UUID, p_date DATE, p_status TEXT, p_minutes INT, p_notes TEXT, p_by TEXT)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_id UUID; s public.student_subscriptions%ROWTYPE;
BEGIN
  SELECT * INTO s FROM public.student_subscriptions WHERE id = p_sub;
  IF NOT FOUND THEN RAISE EXCEPTION 'SUBSCRIPTION_NOT_FOUND'; END IF;
  IF p_status NOT IN ('done', 'student_absent', 'tutor_absent', 'cancelled') THEN RAISE EXCEPTION 'BAD_STATUS'; END IF;
  INSERT INTO public.tutor_sessions (subscription_id, tutor_id, session_date, duration_minutes, status, logged_by, notes,
                                     confirmed_at, confirmed_by)
  VALUES (p_sub, s.tutor_id, p_date, COALESCE(p_minutes, 50), p_status, p_by, NULLIF(BTRIM(left(p_notes, 500)), ''),
          CASE WHEN p_by = 'admin' THEN NOW() END, CASE WHEN p_by = 'admin' THEN public.internal_admin_email() END)
  ON CONFLICT (subscription_id, session_date) DO UPDATE SET
    status = EXCLUDED.status, duration_minutes = EXCLUDED.duration_minutes, notes = EXCLUDED.notes,
    confirmed_at = CASE WHEN p_by = 'admin' THEN NOW() ELSE NULL END,
    confirmed_by = CASE WHEN p_by = 'admin' THEN EXCLUDED.confirmed_by ELSE NULL END
  WHERE tutor_sessions.confirmed_at IS NULL OR p_by = 'admin'
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN RAISE EXCEPTION 'SESSION_ALREADY_CONFIRMED'; END IF;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.internal_log_session(UUID, DATE, TEXT, INT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.tutor_my_students()
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE v_tutor TEXT := public.get_current_tutor_id(); v_m DATE := public.internal_month_start(CURRENT_DATE);
BEGIN
  IF v_tutor IS NULL THEN RAISE EXCEPTION 'TUTOR_FORBIDDEN'; END IF;
  RETURN jsonb_build_object(
    'students', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', s.id, 'studentName', s.student_name, 'format', s.format, 'groupId', s.group_id, 'groupTitle', g.title,
        'subjectLabel', s.subject_label, 'sessionsPerMonth', s.sessions_per_month, 'rate', s.tutor_rate_per_session,
        'currency', s.currency,
        'monthDone', (SELECT count(*) FROM public.tutor_sessions x WHERE x.subscription_id = s.id AND x.status = 'done'
                        AND x.session_date >= v_m),
        'lastSession', (SELECT max(session_date) FROM public.tutor_sessions x WHERE x.subscription_id = s.id)
      ) ORDER BY s.student_name)
      FROM public.student_subscriptions s LEFT JOIN public.tutor_groups g ON g.id = s.group_id
      WHERE s.tutor_id = v_tutor AND s.status = 'active'), '[]'::JSONB)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tutor_log_session(p_subscription_ids UUID[], p_date DATE, p_status TEXT DEFAULT 'done',
                                                    p_minutes INT DEFAULT NULL, p_notes TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE v_tutor TEXT := public.get_current_tutor_id(); v_sub UUID; v_n INT := 0;
BEGIN
  IF v_tutor IS NULL THEN RAISE EXCEPTION 'TUTOR_FORBIDDEN'; END IF;
  IF p_date IS NULL OR p_date > CURRENT_DATE OR p_date < CURRENT_DATE - 40 THEN RAISE EXCEPTION 'BAD_DATE'; END IF;
  FOREACH v_sub IN ARRAY COALESCE(p_subscription_ids, '{}') LOOP
    IF NOT EXISTS (SELECT 1 FROM public.student_subscriptions WHERE id = v_sub AND tutor_id = v_tutor AND status = 'active') THEN
      RAISE EXCEPTION 'SUBSCRIPTION_FORBIDDEN';
    END IF;
    PERFORM public.internal_log_session(v_sub, p_date, p_status, p_minutes, p_notes, 'tutor');
    v_n := v_n + 1;
  END LOOP;
  RETURN jsonb_build_object('success', TRUE, 'logged', v_n);
END;
$$;

CREATE OR REPLACE FUNCTION public.tutor_my_month(p_month DATE DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE v_tutor TEXT := public.get_current_tutor_id(); v_m DATE := public.internal_month_start(p_month);
BEGIN
  IF v_tutor IS NULL THEN RAISE EXCEPTION 'TUTOR_FORBIDDEN'; END IF;
  RETURN jsonb_build_object(
    'month', v_m,
    'sessions', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'date', x.session_date, 'status', x.status,
        'studentName', s.student_name, 'confirmed', x.confirmed_at IS NOT NULL, 'rate', s.tutor_rate_per_session,
        'notes', x.notes) ORDER BY x.session_date DESC)
      FROM public.tutor_sessions x JOIN public.student_subscriptions s ON s.id = x.subscription_id
      WHERE x.tutor_id = v_tutor AND x.session_date >= v_m AND x.session_date < v_m + INTERVAL '1 month'), '[]'::JSONB),
    'confirmedAmount', (SELECT COALESCE(sum(s.tutor_rate_per_session), 0) FROM public.tutor_sessions x
      JOIN public.student_subscriptions s ON s.id = x.subscription_id
      WHERE x.tutor_id = v_tutor AND x.status = 'done' AND x.confirmed_at IS NOT NULL
        AND x.session_date >= v_m AND x.session_date < v_m + INTERVAL '1 month'),
    'pendingAmount', (SELECT COALESCE(sum(s.tutor_rate_per_session), 0) FROM public.tutor_sessions x
      JOIN public.student_subscriptions s ON s.id = x.subscription_id
      WHERE x.tutor_id = v_tutor AND x.status = 'done' AND x.confirmed_at IS NULL
        AND x.session_date >= v_m AND x.session_date < v_m + INTERVAL '1 month'),
    'payout', (SELECT jsonb_build_object('amount', amount, 'paidAt', paid_at, 'method', method)
                 FROM public.tutor_payouts WHERE tutor_id = v_tutor AND period_month = v_m)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_month_sessions(p_month DATE DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE v_m DATE := public.internal_month_start(p_month);
BEGIN
  IF NOT public.is_admin_staff() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'date', x.session_date, 'status', x.status,
      'tutorId', x.tutor_id, 'tutorName', t.name, 'studentName', s.student_name, 'subscriptionId', s.id,
      'confirmed', x.confirmed_at IS NOT NULL, 'loggedBy', x.logged_by, 'notes', x.notes, 'rate', s.tutor_rate_per_session)
      ORDER BY x.confirmed_at IS NOT NULL, x.session_date DESC)
    FROM public.tutor_sessions x
    JOIN public.student_subscriptions s ON s.id = x.subscription_id
    JOIN public.tutors t ON t.id = x.tutor_id
    WHERE x.session_date >= v_m AND x.session_date < v_m + INTERVAL '1 month'), '[]'::JSONB);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_log_session(p_subscription_id UUID, p_date DATE, p_status TEXT DEFAULT 'done', p_notes TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  RETURN jsonb_build_object('success', TRUE, 'id', public.internal_log_session(p_subscription_id, p_date, p_status, NULL, p_notes, 'admin'));
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_confirm_sessions(p_ids UUID[], p_confirm BOOLEAN DEFAULT TRUE)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE v_n INT;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  UPDATE public.tutor_sessions SET
    confirmed_at = CASE WHEN p_confirm THEN NOW() END,
    confirmed_by = CASE WHEN p_confirm THEN public.internal_admin_email() END
  WHERE id = ANY(p_ids)
    AND NOT EXISTS (SELECT 1 FROM public.tutor_payouts po WHERE po.tutor_id = tutor_sessions.tutor_id
                      AND po.period_month = public.internal_month_start(tutor_sessions.session_date));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN jsonb_build_object('success', TRUE, 'updated', v_n);
END;
$$;

-- Payouts ------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_month_payouts(p_month DATE DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE v_m DATE := public.internal_month_start(p_month);
BEGIN
  IF NOT public.is_admin_staff() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  RETURN jsonb_build_object(
    'month', v_m,
    'collected', (SELECT COALESCE(sum(amount), 0) FROM public.subscription_payments WHERE period_month = v_m),
    'tutors', COALESCE((SELECT jsonb_agg(r ORDER BY r->>'tutorName') FROM (
      SELECT jsonb_build_object(
        'tutorId', t.id, 'tutorName', t.name,
        'payoutMethod', pi.payout_method, 'payoutDetails', pi.payout_details,
        'confirmedSessions', count(*) FILTER (WHERE x.status = 'done' AND x.confirmed_at IS NOT NULL),
        'pendingSessions', count(*) FILTER (WHERE x.status = 'done' AND x.confirmed_at IS NULL),
        'amount', COALESCE(sum(s.tutor_rate_per_session) FILTER (WHERE x.status = 'done' AND x.confirmed_at IS NOT NULL), 0),
        'paid', (SELECT jsonb_build_object('amount', po.amount, 'paidAt', po.paid_at, 'method', po.method, 'reference', po.reference)
                   FROM public.tutor_payouts po WHERE po.tutor_id = t.id AND po.period_month = v_m)
      ) AS r
      FROM public.tutor_sessions x
      JOIN public.student_subscriptions s ON s.id = x.subscription_id
      JOIN public.tutors t ON t.id = x.tutor_id
      LEFT JOIN public.tutor_private_info pi ON pi.tutor_id = t.id
      WHERE x.session_date >= v_m AND x.session_date < v_m + INTERVAL '1 month'
      GROUP BY t.id, t.name, pi.payout_method, pi.payout_details
    ) q), '[]'::JSONB)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_mark_payout_paid(p_tutor_id TEXT, p_month DATE, p_method TEXT DEFAULT NULL, p_reference TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE v_m DATE := public.internal_month_start(p_month); v_n INT; v_amount INT;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  IF v_m >= public.internal_month_start(CURRENT_DATE) THEN RAISE EXCEPTION 'MONTH_NOT_FINISHED'; END IF;
  SELECT count(*), COALESCE(sum(s.tutor_rate_per_session), 0) INTO v_n, v_amount
    FROM public.tutor_sessions x JOIN public.student_subscriptions s ON s.id = x.subscription_id
   WHERE x.tutor_id = p_tutor_id AND x.status = 'done' AND x.confirmed_at IS NOT NULL
     AND x.session_date >= v_m AND x.session_date < v_m + INTERVAL '1 month';
  INSERT INTO public.tutor_payouts (tutor_id, period_month, sessions_count, amount, method, reference, paid_by)
  VALUES (p_tutor_id, v_m, v_n, v_amount, NULLIF(BTRIM(p_method), ''), NULLIF(BTRIM(p_reference), ''), public.internal_admin_email())
  ON CONFLICT (tutor_id, period_month) DO NOTHING;
  IF NOT FOUND THEN RAISE EXCEPTION 'ALREADY_PAID'; END IF;
  RETURN jsonb_build_object('success', TRUE, 'amount', v_amount, 'sessions', v_n);
END;
$$;

-- ---------------------------------------------------------------------------
-- C. Group waitlist
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_group_waitlist()
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin_staff() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(b ORDER BY (b->>'count')::INT DESC) FROM (
      SELECT jsonb_build_object(
        'key', k.key, 'track', k.track, 'subjectId', k.subject_id, 'subjectName', sub.name,
        'stageId', k.stage_id, 'gradeLabel', k.grade_label, 'quranLevelId', k.level_id, 'quranLevelName', ql.name,
        'quranAgeGroupId', k.age_id, 'quranAgeGroupName', qa.name,
        'count', count(*),
        'leads', jsonb_agg(jsonb_build_object('id', k.id, 'code', k.reference_code, 'guardianName', k.guardian_name,
                   'phone', k.country_code || k.phone, 'childAge', k.child_age, 'budget', k.details->>'budget',
                   'times', COALESCE(k.details->>'times', k.details->>'period'), 'status', k.status, 'createdAt', k.created_at)
                   ORDER BY k.created_at)
      ) AS b
      FROM (
        SELECT l.id, l.reference_code, l.guardian_name, l.country_code, l.phone, l.child_age, l.details, l.status, l.created_at,
          COALESCE(l.track, 'school') || '|' || COALESCE(l.details->>'subjectId', '') || '|' || COALESCE(l.details->>'stageId', '')
            || '|' || COALESCE(l.details->>'gradeLabel', '') || '|' || COALESCE(l.quran_level_id, l.details->>'quranLevelId', '')
            || '|' || COALESCE(l.quran_age_group_id, l.details->>'quranAgeGroupId', '') AS key,
          COALESCE(l.track, 'school') AS track, l.details->>'subjectId' AS subject_id, l.details->>'stageId' AS stage_id,
          l.details->>'gradeLabel' AS grade_label, COALESCE(l.quran_level_id, l.details->>'quranLevelId') AS level_id,
          COALESCE(l.quran_age_group_id, l.details->>'quranAgeGroupId') AS age_id
        FROM public.parent_leads l
        WHERE l.lead_format = 'group' AND l.group_id IS NULL AND l.status IN ('new', 'contacted', 'matched')
      ) k
      LEFT JOIN public.subjects sub ON sub.id = k.subject_id
      LEFT JOIN public.quran_levels ql ON ql.id = k.level_id
      LEFT JOIN public.quran_age_groups qa ON qa.id = k.age_id
      GROUP BY k.key, k.track, k.subject_id, sub.name, k.stage_id, k.grade_label, k.level_id, ql.name, k.age_id, qa.name
    ) s
  ), '[]'::JSONB);
END;
$$;

-- Open a group from selected requests: creates the group, enrolls each child,
-- links the requests and opens a subscription per child for the tutor.
CREATE OR REPLACE FUNCTION public.admin_open_group_from_leads(p JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_tutor TEXT := NULLIF(p->>'tutorId', '');
  v_leads UUID[] := ARRAY(SELECT (jsonb_array_elements_text(p->'leadIds'))::UUID);
  v_price INT := COALESCE(NULLIF(p->>'pricePerStudent', '')::INT, 0);
  v_rate INT := COALESCE(NULLIF(p->>'tutorRatePerStudent', '')::INT, 0);
  v_sessions INT := COALESCE(NULLIF(p->>'sessionsPerMonth', '')::INT, 8);
  v_group UUID;
  l public.parent_leads%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  IF v_tutor IS NULL OR NOT EXISTS (SELECT 1 FROM public.tutors WHERE id = v_tutor) THEN RAISE EXCEPTION 'اختار المعلم'; END IF;
  IF cardinality(v_leads) < 2 THEN RAISE EXCEPTION 'اختار طالبين على الأقل'; END IF;
  IF cardinality(v_leads) > 20 THEN RAISE EXCEPTION 'أقصى عدد ٢٠ طالب'; END IF;

  INSERT INTO public.tutor_groups (tutor_id, title, description, quran_age_group_id, quran_level_id, specialization_label,
    max_students, price_per_student, price_type, sessions_count, session_duration_minutes, start_date, weekly_schedule_summary,
    review_status, status, is_published, notes)
  VALUES (v_tutor, COALESCE(NULLIF(BTRIM(p->>'title'), ''), 'مجموعة شاطر'), NULLIF(BTRIM(p->>'description'), ''),
    NULLIF(p->>'quranAgeGroupId', ''), NULLIF(p->>'quranLevelId', ''), NULLIF(BTRIM(p->>'subjectLabel'), ''),
    GREATEST(cardinality(v_leads), COALESCE(NULLIF(p->>'maxStudents', '')::INT, 7)), v_price, 'per_session', v_sessions,
    GREATEST(COALESCE(NULLIF(p->>'durationMinutes', '')::INT, 60), 30), NULLIF(p->>'startDate', '')::DATE,
    NULLIF(BTRIM(p->>'schedule'), ''), 'approved', 'open', FALSE, 'اتفتحت من قايمة انتظار المجموعات')
  RETURNING id INTO v_group;

  FOR l IN SELECT * FROM public.parent_leads WHERE id = ANY(v_leads) LOOP
    INSERT INTO public.tutor_group_enrollments (group_id, tutor_id, student_name, guardian_name, phone_number, agreed_price,
      price_type, status, notes, confirmed_at)
    VALUES (v_group, v_tutor, COALESCE(l.details->>'childName', l.guardian_name), l.guardian_name, l.country_code || l.phone,
      v_price, 'per_session', 'confirmed', 'طلب ' || l.reference_code, NOW());
    INSERT INTO public.student_subscriptions (lead_id, tutor_id, group_id, student_name, guardian_name, phone, format,
      subject_label, sessions_per_month, parent_price_per_session, tutor_rate_per_session, created_by)
    VALUES (l.id, v_tutor, v_group, COALESCE(l.details->>'childName', l.guardian_name), l.guardian_name, l.country_code || l.phone,
      'group', NULLIF(BTRIM(p->>'subjectLabel'), ''), v_sessions, v_price, v_rate, public.internal_admin_email());
    UPDATE public.parent_leads SET group_id = v_group, status = 'subscribed', updated_at = NOW() WHERE id = l.id;
  END LOOP;
  RETURN jsonb_build_object('success', TRUE, 'groupId', v_group);
END;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
DO $$
DECLARE f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'admin_matching_leads(TEXT, INT)', 'admin_save_matching_lead(JSONB)', 'admin_tutor_directory_internal()',
    'admin_save_tutor_internal(TEXT, JSONB)', 'admin_match_tutors(JSONB)', 'admin_list_subscriptions(DATE)',
    'admin_save_subscription(JSONB)', 'admin_record_payment(JSONB)', 'admin_month_sessions(DATE)',
    'admin_log_session(UUID, DATE, TEXT, TEXT)', 'admin_confirm_sessions(UUID[], BOOLEAN)', 'admin_month_payouts(DATE)',
    'admin_mark_payout_paid(TEXT, DATE, TEXT, TEXT)', 'admin_group_waitlist()', 'admin_open_group_from_leads(JSONB)',
    'tutor_my_students()', 'tutor_log_session(UUID[], DATE, TEXT, INT, TEXT)', 'tutor_my_month(DATE)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', f);
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.internal_clean_lead_details(JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.internal_month_start(DATE) FROM PUBLIC, anon, authenticated;

-- Publish every complete accepted tutor right away.
SELECT public.run_tutor_auto_publication();

NOTIFY pgrst, 'reload schema';
