-- =============================================================================
-- 031 — A session where the student was absent is paid to the tutor.
-- Billable session = status IN ('done', 'student_absent'). Tutor absence and
-- cancelled sessions are not paid. Also counts toward the student's monthly
-- package. Safe to run more than once.
-- =============================================================================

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
      'monthSessions', (SELECT count(*) FROM public.tutor_sessions x WHERE x.subscription_id = s.id AND x.status IN ('done', 'student_absent')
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
        'monthDone', (SELECT count(*) FROM public.tutor_sessions x WHERE x.subscription_id = s.id AND x.status IN ('done', 'student_absent')
                        AND x.session_date >= v_m),
        'lastSession', (SELECT max(session_date) FROM public.tutor_sessions x WHERE x.subscription_id = s.id)
      ) ORDER BY s.student_name)
      FROM public.student_subscriptions s LEFT JOIN public.tutor_groups g ON g.id = s.group_id
      WHERE s.tutor_id = v_tutor AND s.status = 'active'), '[]'::JSONB)
  );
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
      WHERE x.tutor_id = v_tutor AND x.status IN ('done', 'student_absent') AND x.confirmed_at IS NOT NULL
        AND x.session_date >= v_m AND x.session_date < v_m + INTERVAL '1 month'),
    'pendingAmount', (SELECT COALESCE(sum(s.tutor_rate_per_session), 0) FROM public.tutor_sessions x
      JOIN public.student_subscriptions s ON s.id = x.subscription_id
      WHERE x.tutor_id = v_tutor AND x.status IN ('done', 'student_absent') AND x.confirmed_at IS NULL
        AND x.session_date >= v_m AND x.session_date < v_m + INTERVAL '1 month'),
    'payout', (SELECT jsonb_build_object('amount', amount, 'paidAt', paid_at, 'method', method)
                 FROM public.tutor_payouts WHERE tutor_id = v_tutor AND period_month = v_m)
  );
END;
$$;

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
        'confirmedSessions', count(*) FILTER (WHERE x.status IN ('done', 'student_absent') AND x.confirmed_at IS NOT NULL),
        'pendingSessions', count(*) FILTER (WHERE x.status IN ('done', 'student_absent') AND x.confirmed_at IS NULL),
        'amount', COALESCE(sum(s.tutor_rate_per_session) FILTER (WHERE x.status IN ('done', 'student_absent') AND x.confirmed_at IS NOT NULL), 0),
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
   WHERE x.tutor_id = p_tutor_id AND x.status IN ('done', 'student_absent') AND x.confirmed_at IS NOT NULL
     AND x.session_date >= v_m AND x.session_date < v_m + INTERVAL '1 month';
  INSERT INTO public.tutor_payouts (tutor_id, period_month, sessions_count, amount, method, reference, paid_by)
  VALUES (p_tutor_id, v_m, v_n, v_amount, NULLIF(BTRIM(p_method), ''), NULLIF(BTRIM(p_reference), ''), public.internal_admin_email())
  ON CONFLICT (tutor_id, period_month) DO NOTHING;
  IF NOT FOUND THEN RAISE EXCEPTION 'ALREADY_PAID'; END IF;
  RETURN jsonb_build_object('success', TRUE, 'amount', v_amount, 'sessions', v_n);
END;
$$;


NOTIFY pgrst, 'reload schema';
