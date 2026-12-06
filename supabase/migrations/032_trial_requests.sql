-- =============================================================================
-- 032 — Trial request without an account.
--
-- The parent never signs up. On a tutor's page they pick one of the tutor's
-- open times (or tell us the days/period that suit them), write their name,
-- WhatsApp number and the child's info. That creates a request in the team's
-- desk and holds the chosen time for 24 hours. The team talks to the parent on
-- WhatsApp and confirms with one click: only then the trial is booked and the
-- tutor sees it (child's info only — never the parent's phone).
--
-- Safe to run more than once.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Columns
-- ---------------------------------------------------------------------------
ALTER TABLE public.parent_leads ADD COLUMN IF NOT EXISTS slot_id UUID;
ALTER TABLE public.parent_leads ADD COLUMN IF NOT EXISTS slot_starts_at TIMESTAMPTZ;
ALTER TABLE public.parent_leads ADD COLUMN IF NOT EXISTS slot_held_until TIMESTAMPTZ;
ALTER TABLE public.parent_leads ADD COLUMN IF NOT EXISTS trial_booking_id UUID;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'parent_leads_slot_id_fkey') THEN
    ALTER TABLE public.parent_leads ADD CONSTRAINT parent_leads_slot_id_fkey
      FOREIGN KEY (slot_id) REFERENCES public.tutor_available_slots(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS parent_leads_slot_idx ON public.parent_leads (slot_id) WHERE slot_id IS NOT NULL;

-- A booking made by the team for a parent without an account has no auth user.
ALTER TABLE public.direct_trial_bookings ALTER COLUMN guardian_user_id DROP NOT NULL;
ALTER TABLE public.direct_trial_bookings ADD COLUMN IF NOT EXISTS lead_id UUID;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'direct_trial_bookings_lead_id_fkey') THEN
    ALTER TABLE public.direct_trial_bookings ADD CONSTRAINT direct_trial_bookings_lead_id_fkey
      FOREIGN KEY (lead_id) REFERENCES public.parent_leads(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'parent_leads_trial_booking_id_fkey') THEN
    ALTER TABLE public.parent_leads ADD CONSTRAINT parent_leads_trial_booking_id_fkey
      FOREIGN KEY (trial_booking_id) REFERENCES public.direct_trial_bookings(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS direct_trial_lead_once_active
  ON public.direct_trial_bookings (lead_id) WHERE lead_id IS NOT NULL AND status <> 'cancelled';

-- ---------------------------------------------------------------------------
-- 2. Helpers
-- ---------------------------------------------------------------------------
-- The request currently holding a slot (NULL when the slot is free).
CREATE OR REPLACE FUNCTION public.internal_slot_hold_lead(p_slot_id UUID)
RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT l.id FROM public.parent_leads l
   WHERE l.slot_id = p_slot_id AND l.slot_held_until > NOW() AND l.trial_booking_id IS NULL
   ORDER BY l.created_at LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.internal_slot_hold_lead(UUID) FROM PUBLIC, anon, authenticated;

-- +E164 WhatsApp number from a lead's country code and phone.
CREATE OR REPLACE FUNCTION public.internal_lead_whatsapp(p_country TEXT, p_phone TEXT)
RETURNS TEXT
LANGUAGE plpgsql IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cc TEXT := regexp_replace(COALESCE(p_country, '+20'), '[^0-9]', '', 'g');
  v_p TEXT := regexp_replace(translate(COALESCE(p_phone, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[^0-9]', '', 'g');
  v_out TEXT;
BEGIN
  IF v_cc = '' THEN v_cc := '20'; END IF;
  IF left(v_p, 2) = '00' THEN v_p := substr(v_p, 3); END IF;
  IF left(v_p, char_length(v_cc)) = v_cc AND char_length(v_p) >= char_length(v_cc) + 8 THEN
    v_out := '+' || v_p;
  ELSE
    v_out := '+' || v_cc || ltrim(v_p, '0');
  END IF;
  IF v_out ~ '^\+[1-9][0-9]{7,14}$' THEN RETURN v_out; END IF;
  RETURN NULL;
END;
$$;

-- Request details accepted from the public form (short strings only).
CREATE OR REPLACE FUNCTION public.internal_clean_lead_details(p JSONB)
RETURNS JSONB
LANGUAGE sql IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(jsonb_object_agg(k, v), '{}'::JSONB) FROM (
    SELECT k, to_jsonb(left(BTRIM(p->>k), 300)) AS v
      FROM unnest(ARRAY['subjectId', 'subjectLabel', 'stageId', 'gradeLabel', 'quranLevelId', 'quranAgeGroupId',
                        'budget', 'budgetLabel', 'times', 'days', 'period', 'tutorGender', 'notes', 'childName', 'country',
                        'goal', 'level', 'preferredTime']) k
     WHERE jsonb_typeof(p) = 'object' AND NULLIF(BTRIM(p->>k), '') IS NOT NULL
  ) x;
$$;

-- ---------------------------------------------------------------------------
-- 3. Held slots are not offered to other parents
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_public_tutor_slots(p_tutor_id text)
 RETURNS TABLE(id uuid, tutor_id text, slot_date date, start_time time without time zone, end_time time without time zone, timezone text, is_available boolean, created_at timestamp with time zone, updated_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM public.tutors t
        WHERE t.id = p_tutor_id AND t.is_published = TRUE
    ) THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT
        s.id,
        s.tutor_id,
        s.slot_date,
        s.start_time,
        s.end_time,
        s.timezone,
        s.is_available,
        s.created_at,
        s.updated_at
    FROM public.tutor_available_slots s
    WHERE s.tutor_id = p_tutor_id
      AND s.is_available = TRUE
      AND s.admin_suspended = FALSE
      AND s.is_booked = FALSE
      AND (
          (s.slot_date + s.start_time) AT TIME ZONE COALESCE(NULLIF(TRIM(s.timezone), ''), 'Africa/Cairo') > NOW()
      )
      AND NOT EXISTS (
          SELECT 1 FROM public.parent_leads l
           WHERE l.slot_id = s.id AND l.slot_held_until > NOW() AND l.trial_booking_id IS NULL
      )
    ORDER BY s.slot_date ASC, s.start_time ASC;
END;
$function$;

-- Old self-booking path (kept for parents who already have it open): refuses held slots.
CREATE OR REPLACE FUNCTION public.parent_book_trial(p_slot_id uuid, p_guardian_name text, p_whatsapp text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_name TEXT := regexp_replace(BTRIM(COALESCE(p_guardian_name, '')), '[[:space:]]+', ' ', 'g');
  v_phone TEXT := translate(BTRIM(COALESCE(p_whatsapp, '')), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789');
  v_is_guest BOOLEAN := FALSE;
  v_tutor_id TEXT;
  v_slot public.tutor_available_slots%ROWTYPE;
  v_booking public.direct_trial_bookings%ROWTYPE;
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
  v_tz TEXT;
  v_notice INTEGER;
  v_conflict RECORD;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'TRIAL_AUTH_REQUIRED'; END IF;
  SELECT COALESCE(u.is_anonymous, FALSE) INTO v_is_guest FROM auth.users u WHERE u.id = v_uid;
  IF NOT v_is_guest AND NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = v_uid
    AND u.email_confirmed_at IS NOT NULL AND NULLIF(BTRIM(u.email), '') IS NOT NULL) THEN
    RAISE EXCEPTION 'TRIAL_EMAIL_UNVERIFIED';
  END IF;
  PERFORM pg_advisory_xact_lock(219022, hashtext(v_uid::TEXT));
  SELECT * INTO v_booking FROM public.direct_trial_bookings
    WHERE guardian_user_id = v_uid AND slot_id = p_slot_id;
  IF FOUND THEN RETURN public.internal_direct_trial_json(v_booking); END IF;

  v_phone := regexp_replace(v_phone, '[[:space:]().-]', '', 'g');
  IF LEFT(v_phone, 2) = '00' THEN v_phone := '+' || SUBSTRING(v_phone FROM 3); END IF;
  IF v_phone ~ '^[1-9][0-9]{7,14}$' THEN v_phone := '+' || v_phone; END IF;
  IF char_length(v_name) NOT BETWEEN 2 AND 120 OR v_name ~ '[[:cntrl:]]'
    OR char_length(v_phone) > 16 OR v_phone !~ '^\+[1-9][0-9]{7,14}$' THEN
    RAISE EXCEPTION 'TRIAL_INVALID_CONTACT';
  END IF;

  PERFORM pg_advisory_xact_lock(219025, hashtext(v_phone));
  IF v_is_guest AND EXISTS (SELECT 1 FROM public.direct_trial_bookings
      WHERE guardian_user_id = v_uid AND status = 'confirmed' AND ends_at > NOW()) THEN
    RAISE EXCEPTION 'TRIAL_GUEST_LIMIT';
  END IF;
  IF (SELECT count(*) FROM public.direct_trial_bookings
      WHERE guardian_whatsapp = v_phone AND status = 'confirmed' AND ends_at > NOW()) >= 3 THEN
    RAISE EXCEPTION 'TRIAL_GUEST_LIMIT';
  END IF;

  SELECT tutor_id INTO v_tutor_id FROM public.tutor_available_slots WHERE id = p_slot_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'TRIAL_SLOT_UNAVAILABLE'; END IF;
  IF EXISTS (SELECT 1 FROM public.direct_trial_bookings
      WHERE guardian_whatsapp = v_phone AND tutor_id = v_tutor_id AND status <> 'cancelled') THEN
    RAISE EXCEPTION 'TRIAL_REPEAT_TUTOR';
  END IF;
  PERFORM public.acquire_tutor_lock(v_tutor_id);
  SELECT * INTO v_slot FROM public.tutor_available_slots WHERE id = p_slot_id FOR UPDATE;
  IF NOT FOUND OR v_slot.tutor_id IS DISTINCT FROM v_tutor_id
    OR NOT COALESCE(v_slot.is_available, FALSE) OR COALESCE(v_slot.is_booked, TRUE)
    OR COALESCE(v_slot.admin_suspended, TRUE)
    OR public.internal_slot_hold_lead(p_slot_id) IS NOT NULL THEN
    RAISE EXCEPTION 'TRIAL_SLOT_UNAVAILABLE';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tutors t WHERE t.id = v_tutor_id AND t.is_published IS TRUE)
    OR NOT EXISTS (SELECT 1 FROM public.tutor_account_links tal
      JOIN auth.users u ON u.id = tal.user_id
      WHERE tal.tutor_id = v_tutor_id AND tal.is_active IS TRUE) THEN
    RAISE EXCEPTION 'TRIAL_SLOT_UNAVAILABLE';
  END IF;
  IF EXISTS (SELECT 1 FROM public.tutor_account_links
    WHERE tutor_id = v_tutor_id AND user_id = v_uid AND is_active IS TRUE) THEN
    RAISE EXCEPTION 'TRIAL_SELF_BOOKING';
  END IF;

  v_tz := COALESCE(NULLIF(BTRIM(v_slot.timezone), ''), 'Africa/Cairo');
  IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = v_tz)
    OR v_slot.end_time <= v_slot.start_time THEN
    RAISE EXCEPTION 'TRIAL_SLOT_UNAVAILABLE';
  END IF;
  v_start := (v_slot.slot_date + v_slot.start_time) AT TIME ZONE v_tz;
  v_end := (v_slot.slot_date + v_slot.end_time) AT TIME ZONE v_tz;
  IF v_end - v_start <> INTERVAL '20 minutes' THEN RAISE EXCEPTION 'TRIAL_SLOT_UNAVAILABLE'; END IF;
  SELECT minimum_notice_minutes INTO STRICT v_notice FROM public.direct_trial_booking_policy WHERE singleton;
  IF v_start <= clock_timestamp() + make_interval(mins => v_notice) THEN
    RAISE EXCEPTION 'TRIAL_TOO_SOON';
  END IF;
  IF EXISTS (SELECT 1 FROM public.direct_trial_bookings WHERE guardian_user_id = v_uid
    AND tutor_id = v_tutor_id AND status <> 'cancelled') THEN
    RAISE EXCEPTION 'TRIAL_REPEAT_TUTOR';
  END IF;
  IF EXISTS (SELECT 1 FROM public.direct_trial_bookings WHERE guardian_user_id = v_uid
    AND status = 'confirmed' AND tstzrange(starts_at, ends_at, '[)') && tstzrange(v_start, v_end, '[)')) THEN
    RAISE EXCEPTION 'TRIAL_TIME_CONFLICT';
  END IF;
  SELECT * INTO v_conflict FROM public.internal_check_tutor_time_conflict(
    v_tutor_id, v_start, v_end, p_slot_id, NULL, NULL);
  IF v_conflict.has_conflict IS DISTINCT FROM FALSE THEN RAISE EXCEPTION 'TRIAL_TIME_CONFLICT'; END IF;

  INSERT INTO public.direct_trial_bookings(slot_id, tutor_id, guardian_user_id,
    guardian_name, guardian_whatsapp, starts_at, ends_at, timezone)
  VALUES (p_slot_id, v_tutor_id, v_uid, v_name, v_phone, v_start, v_end, v_tz)
  RETURNING * INTO v_booking;
  UPDATE public.tutor_available_slots SET is_booked = TRUE, is_available = FALSE,
    booked_at = NOW(), updated_at = NOW() WHERE id = p_slot_id;
  RETURN public.internal_direct_trial_json(v_booking);
END;
$function$;

-- ---------------------------------------------------------------------------
-- 4. Public: send a trial request (no account)
-- ---------------------------------------------------------------------------
-- Payload = submit_parent_lead payload + tutorId (required) + slotId (optional).
CREATE OR REPLACE FUNCTION public.submit_trial_request(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_tutor TEXT := NULLIF(BTRIM(p_payload->>'tutorId'), '');
  v_slot_text TEXT := NULLIF(BTRIM(p_payload->>'slotId'), '');
  v_slot public.tutor_available_slots%ROWTYPE;
  v_lead public.parent_leads%ROWTYPE;
  v_res JSONB;
  v_tz TEXT;
  v_start TIMESTAMPTZ;
  v_notice INT := 240;
  v_holder UUID;
  v_held_until TIMESTAMPTZ;
BEGIN
  IF v_tutor IS NULL OR NOT EXISTS (SELECT 1 FROM public.tutors WHERE id = v_tutor AND is_published IS TRUE) THEN
    RAISE EXCEPTION 'المعلم ده مش متاح دلوقتي. اختار معلم تاني أو كلّمنا على واتساب.';
  END IF;
  IF v_slot_text IS NOT NULL AND v_slot_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    v_slot_text := NULL;
  END IF;

  -- Name, phone, consent, rate limits and «same request within 24h» are handled here.
  v_res := public.submit_parent_lead(
    p_payload || jsonb_build_object('requestType', 'trial', 'tutorId', v_tutor));
  SELECT * INTO v_lead FROM public.parent_leads WHERE reference_code = v_res->>'referenceCode' FOR UPDATE;

  IF v_lead.trial_booking_id IS NOT NULL AND EXISTS (
       SELECT 1 FROM public.direct_trial_bookings WHERE id = v_lead.trial_booking_id AND status <> 'cancelled') THEN
    -- Already confirmed by the team; nothing to hold.
    RETURN v_res || jsonb_build_object('confirmed', TRUE);
  END IF;

  IF v_slot_text IS NULL THEN
    RETURN v_res || jsonb_build_object('heldUntil', NULL, 'slotStartsAt', NULL);
  END IF;

  PERFORM public.acquire_tutor_lock(v_tutor);
  SELECT * INTO v_slot FROM public.tutor_available_slots WHERE id = v_slot_text::UUID FOR UPDATE;
  v_holder := public.internal_slot_hold_lead(v_slot_text::UUID);
  BEGIN
    SELECT minimum_notice_minutes INTO v_notice FROM public.direct_trial_booking_policy WHERE singleton;
  EXCEPTION WHEN OTHERS THEN v_notice := 240;
  END;
  v_tz := COALESCE(NULLIF(BTRIM(v_slot.timezone), ''), 'Africa/Cairo');
  v_start := (v_slot.slot_date + v_slot.start_time) AT TIME ZONE v_tz;
  IF v_slot.id IS NULL OR v_slot.tutor_id IS DISTINCT FROM v_tutor
     OR v_slot.is_available IS NOT TRUE OR v_slot.is_booked IS TRUE OR v_slot.admin_suspended IS TRUE
     OR (v_holder IS NOT NULL AND v_holder <> v_lead.id)
     OR v_start <= NOW() + make_interval(mins => COALESCE(v_notice, 240)) THEN
    RAISE EXCEPTION 'TRIAL_SLOT_UNAVAILABLE';
  END IF;

  -- One parent (phone) or one device can't freeze many times at once.
  IF v_holder IS NULL AND (
       SELECT count(*) FROM public.parent_leads l
        WHERE l.id <> v_lead.id AND l.slot_held_until > NOW() AND l.trial_booking_id IS NULL
          AND l.country_code = v_lead.country_code AND l.phone = v_lead.phone) >= 2 THEN
    RAISE EXCEPTION 'عندك طلبات تجريبي مفتوحة بالفعل. فريق شاطر هيكلمك على واتساب يأكدها معاك.';
  END IF;
  IF v_holder IS NULL AND v_lead.ip_hash IS NOT NULL AND (
       SELECT count(*) FROM public.parent_leads l
        WHERE l.id <> v_lead.id AND l.slot_held_until > NOW() AND l.trial_booking_id IS NULL
          AND l.ip_hash = v_lead.ip_hash) >= 4 THEN
    RAISE EXCEPTION 'تم إرسال طلبات كثيرة. يرجى المحاولة لاحقًا أو التواصل معنا عبر واتساب.';
  END IF;

  v_held_until := NOW() + INTERVAL '24 hours';
  UPDATE public.parent_leads
     SET slot_id = v_slot.id, slot_starts_at = v_start, slot_held_until = v_held_until,
         request_type = 'trial', updated_at = NOW()
   WHERE id = v_lead.id;

  RETURN v_res || jsonb_build_object('heldUntil', v_held_until, 'slotStartsAt', v_start, 'timezone', v_tz);
END;
$$;
REVOKE ALL ON FUNCTION public.submit_trial_request(JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_trial_request(JSONB) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Team: confirm (one click), hold control, open times of a tutor
-- ---------------------------------------------------------------------------
-- Slot: p_slot_id, else a new 20-min time p_starts_local (Cairo wall-clock time), else the time the parent held.
CREATE OR REPLACE FUNCTION public.admin_confirm_trial_request(
  p_lead_id UUID, p_slot_id UUID DEFAULT NULL, p_starts_local TIMESTAMP DEFAULT NULL, p_tutor_id TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_lead public.parent_leads%ROWTYPE;
  v_tutor TEXT;
  v_slot_id UUID := p_slot_id;
  v_slot public.tutor_available_slots%ROWTYPE;
  v_booking public.direct_trial_bookings%ROWTYPE;
  v_holder UUID;
  v_tz TEXT;
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
  v_local TIMESTAMP;
  v_phone TEXT;
  v_conflict RECORD;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  SELECT * INTO v_lead FROM public.parent_leads WHERE id = p_lead_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'LEAD_NOT_FOUND'; END IF;

  IF v_lead.trial_booking_id IS NOT NULL THEN
    SELECT * INTO v_booking FROM public.direct_trial_bookings WHERE id = v_lead.trial_booking_id;
    IF FOUND AND v_booking.status <> 'cancelled' THEN
      RAISE EXCEPTION 'في حصة تجريبية متأكدة للطلب ده بالفعل. لو عايز تغيّرها الغيها الأول.';
    END IF;
  END IF;

  v_tutor := COALESCE(NULLIF(BTRIM(p_tutor_id), ''), v_lead.tutor_id);
  IF v_tutor IS NULL OR NOT EXISTS (SELECT 1 FROM public.tutors WHERE id = v_tutor) THEN
    RAISE EXCEPTION 'اختار المعلم الأول.';
  END IF;
  IF v_slot_id IS NULL AND p_starts_local IS NULL AND v_lead.tutor_id IS NOT DISTINCT FROM v_tutor THEN
    v_slot_id := v_lead.slot_id;
  END IF;

  PERFORM public.acquire_tutor_lock(v_tutor);

  IF v_slot_id IS NULL THEN
    IF p_starts_local IS NULL THEN RAISE EXCEPTION 'اختار معاد الحصة.'; END IF;
    v_local := date_trunc('minute', p_starts_local);
    SELECT * INTO v_slot FROM public.tutor_available_slots
     WHERE tutor_id = v_tutor AND slot_date = v_local::DATE AND start_time = v_local::TIME FOR UPDATE;
    IF NOT FOUND THEN
      INSERT INTO public.tutor_available_slots (tutor_id, slot_date, start_time, end_time, timezone, is_available, notes)
      VALUES (v_tutor, v_local::DATE, v_local::TIME, (v_local + INTERVAL '20 minutes')::TIME, 'Africa/Cairo', TRUE,
              'اتضاف من فريق شاطر لحصة تجريبية')
      RETURNING * INTO v_slot;
    END IF;
    v_slot_id := v_slot.id;
  ELSE
    SELECT * INTO v_slot FROM public.tutor_available_slots WHERE id = v_slot_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'المعاد ده اتمسح من جدول المعلم. اختار معاد تاني.'; END IF;
  END IF;

  IF v_slot.tutor_id IS DISTINCT FROM v_tutor THEN RAISE EXCEPTION 'المعاد ده مش بتاع المعلم ده.'; END IF;
  IF v_slot.is_booked IS TRUE OR v_slot.admin_suspended IS TRUE THEN
    RAISE EXCEPTION 'المعاد ده اتحجز أو اتوقف. اختار معاد تاني.';
  END IF;
  IF v_slot.is_available IS NOT TRUE THEN
    RAISE EXCEPTION 'المعلم قافل المعاد ده. اختار معاد تاني أو اكتب معاد جديد.';
  END IF;
  v_holder := public.internal_slot_hold_lead(v_slot_id);
  IF v_holder IS NOT NULL AND v_holder <> v_lead.id THEN
    RAISE EXCEPTION 'المعاد ده محجوز مبدئيًا لطلب تاني.';
  END IF;

  v_tz := COALESCE(NULLIF(BTRIM(v_slot.timezone), ''), 'Africa/Cairo');
  v_start := (v_slot.slot_date + v_slot.start_time) AT TIME ZONE v_tz;
  v_end := v_start + INTERVAL '20 minutes';
  IF (v_slot.slot_date + v_slot.end_time) AT TIME ZONE v_tz < v_end THEN
    RAISE EXCEPTION 'المعاد ده أقصر من ٢٠ دقيقة.';
  END IF;
  IF v_start <= NOW() THEN RAISE EXCEPTION 'المعاد ده فات. اختار معاد جاي.'; END IF;

  SELECT * INTO v_conflict FROM public.internal_check_tutor_time_conflict(v_tutor, v_start, v_end, v_slot_id, NULL, NULL);
  IF v_conflict.has_conflict IS DISTINCT FROM FALSE THEN
    RAISE EXCEPTION 'المعلم عنده حصة تانية في نفس الوقت.';
  END IF;

  v_phone := public.internal_lead_whatsapp(v_lead.country_code, v_lead.phone);
  IF v_phone IS NULL THEN RAISE EXCEPTION 'رقم واتساب ولي الأمر مش مظبوط. صحّحه في الطلب الأول.'; END IF;

  INSERT INTO public.direct_trial_bookings (slot_id, tutor_id, guardian_user_id, guardian_name, guardian_whatsapp,
    starts_at, ends_at, timezone, lead_id)
  VALUES (v_slot_id, v_tutor, NULL, left(v_lead.guardian_name, 120), v_phone, v_start, v_end, v_tz, v_lead.id)
  RETURNING * INTO v_booking;

  UPDATE public.tutor_available_slots SET is_booked = TRUE, is_available = FALSE, booked_at = NOW(), updated_at = NOW()
   WHERE id = v_slot_id;

  UPDATE public.parent_leads SET
    trial_booking_id = v_booking.id, tutor_id = v_tutor, slot_id = v_slot_id, slot_starts_at = v_start,
    slot_held_until = NULL, status = 'trial', contacted_at = COALESCE(contacted_at, NOW()),
    assigned_to = COALESCE(assigned_to, public.internal_admin_email()), updated_at = NOW()
  WHERE id = v_lead.id;

  RETURN jsonb_build_object('success', TRUE, 'booking', public.internal_direct_trial_json(v_booking));
END;
$$;
REVOKE ALL ON FUNCTION public.admin_confirm_trial_request(UUID, UUID, TIMESTAMP, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_confirm_trial_request(UUID, UUID, TIMESTAMP, TEXT) TO authenticated;

-- Release (p_hours = 0) or extend the hold (from now, max 72h) of a request.
CREATE OR REPLACE FUNCTION public.admin_set_trial_hold(p_lead_id UUID, p_hours INT DEFAULT 0)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_lead public.parent_leads%ROWTYPE;
  v_slot public.tutor_available_slots%ROWTYPE;
  v_holder UUID;
  v_until TIMESTAMPTZ;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  SELECT * INTO v_lead FROM public.parent_leads WHERE id = p_lead_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'LEAD_NOT_FOUND'; END IF;
  IF COALESCE(p_hours, 0) <= 0 THEN
    UPDATE public.parent_leads SET slot_held_until = NULL, updated_at = NOW() WHERE id = v_lead.id;
    RETURN jsonb_build_object('success', TRUE, 'heldUntil', NULL);
  END IF;
  IF v_lead.slot_id IS NULL OR v_lead.trial_booking_id IS NOT NULL THEN RAISE EXCEPTION 'مفيش معاد محجوز للطلب ده.'; END IF;
  SELECT * INTO v_slot FROM public.tutor_available_slots WHERE id = v_lead.slot_id;
  v_holder := public.internal_slot_hold_lead(v_lead.slot_id);
  IF v_slot.id IS NULL OR v_slot.is_booked IS TRUE OR v_slot.is_available IS NOT TRUE
     OR (v_holder IS NOT NULL AND v_holder <> v_lead.id) THEN
    RAISE EXCEPTION 'المعاد ده مبقاش متاح.';
  END IF;
  v_until := LEAST(NOW() + make_interval(hours => p_hours), NOW() + INTERVAL '72 hours', v_lead.slot_starts_at);
  UPDATE public.parent_leads SET slot_held_until = v_until, updated_at = NOW() WHERE id = v_lead.id;
  RETURN jsonb_build_object('success', TRUE, 'heldUntil', v_until);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_trial_hold(UUID, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_trial_hold(UUID, INT) TO authenticated;

-- Future open times of a tutor for the confirm picker (held ones flagged).
CREATE OR REPLACE FUNCTION public.admin_tutor_trial_slots(p_tutor_id TEXT, p_lead_id UUID DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin_staff() THEN RAISE EXCEPTION 'ADMIN_FORBIDDEN'; END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', s.id,
      'startsAt', (s.slot_date + s.start_time) AT TIME ZONE COALESCE(NULLIF(BTRIM(s.timezone), ''), 'Africa/Cairo'),
      'minutes', (EXTRACT(EPOCH FROM (s.end_time - s.start_time)) / 60)::INT,
      'heldBy', (SELECT l.reference_code FROM public.parent_leads l
                  WHERE l.id = public.internal_slot_hold_lead(s.id) AND l.id IS DISTINCT FROM p_lead_id)
    ) ORDER BY s.slot_date, s.start_time)
      FROM public.tutor_available_slots s
     WHERE s.tutor_id = p_tutor_id AND s.is_available IS TRUE AND s.is_booked IS NOT TRUE AND s.admin_suspended IS NOT TRUE
       AND (s.slot_date + s.start_time) AT TIME ZONE COALESCE(NULLIF(BTRIM(s.timezone), ''), 'Africa/Cairo') > NOW()
       AND s.slot_date <= CURRENT_DATE + 45
  ), '[]'::JSONB);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_tutor_trial_slots(TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_tutor_trial_slots(TEXT, UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- 6. Lead board shows the held time and the confirmed trial
-- ---------------------------------------------------------------------------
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
        'utmCampaign', l.utm_campaign, 'createdAt', l.created_at, 'updatedAt', l.updated_at,
        'slotId', l.slot_id, 'slotStartsAt', l.slot_starts_at, 'slotHeldUntil', l.slot_held_until,
        'holdActive', (l.slot_held_until > NOW() AND l.trial_booking_id IS NULL),
        'trial', (SELECT jsonb_build_object('id', b.id, 'status', b.status, 'startsAt', b.starts_at,
                    'tutorId', b.tutor_id, 'tutorName', bt.name, 'hasLink', COALESCE(BTRIM(b.meeting_url), '') <> '')
                    FROM public.direct_trial_bookings b LEFT JOIN public.tutors bt ON bt.id = b.tutor_id
                   WHERE b.id = l.trial_booking_id)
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

-- ---------------------------------------------------------------------------
-- 7. Tutor sees the child's info (never the parent's phone)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.internal_trial_student_json(p_lead_id UUID)
RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_strip_nulls(jsonb_build_object(
    'childName', l.details->>'childName', 'childAge', l.child_age, 'track', l.track,
    'stageId', l.details->>'stageId', 'subjectId', l.details->>'subjectId', 'gradeLabel', l.details->>'gradeLabel',
    'quranLevelId', COALESCE(l.quran_level_id, l.details->>'quranLevelId'), 'quranAgeGroupId', l.quran_age_group_id,
    'level', l.details->>'level', 'goal', l.details->>'goal', 'notes', l.details->>'notes'))
    FROM public.parent_leads l WHERE l.id = p_lead_id;
$$;
REVOKE ALL ON FUNCTION public.internal_trial_student_json(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.tutor_get_my_direct_trials()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
DECLARE v_tutor_id TEXT := public.get_current_tutor_id();
BEGIN
  IF v_tutor_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.tutor_account_links
    WHERE tutor_id = v_tutor_id AND user_id = auth.uid() AND is_active IS TRUE) THEN
    RAISE EXCEPTION 'TRIAL_FORBIDDEN';
  END IF;
  RETURN (SELECT COALESCE(jsonb_agg(public.internal_direct_trial_json(b)
    || jsonb_build_object('guardianName', b.guardian_name,
                          'student', CASE WHEN b.lead_id IS NOT NULL THEN public.internal_trial_student_json(b.lead_id) END)
    ORDER BY b.starts_at DESC), '[]'::JSONB)
    FROM public.direct_trial_bookings b WHERE b.tutor_id = v_tutor_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_get_direct_trial_bookings()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
BEGIN
  IF NOT COALESCE(public.is_admin(), FALSE) THEN RAISE EXCEPTION 'TRIAL_FORBIDDEN'; END IF;
  RETURN (SELECT COALESCE(jsonb_agg(public.internal_direct_trial_json(b) || jsonb_build_object(
    'guardianName', b.guardian_name, 'guardianWhatsApp', b.guardian_whatsapp,
    'meetingAddedAt', b.meeting_added_at,
    'completedAt', b.completed_at, 'cancelledAt', b.cancelled_at,
    'leadCode', (SELECT l.reference_code FROM public.parent_leads l WHERE l.id = b.lead_id))
    ORDER BY b.created_at DESC), '[]'::JSONB) FROM public.direct_trial_bookings b);
END;
$function$;

NOTIFY pgrst, 'reload schema';
