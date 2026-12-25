CREATE OR REPLACE FUNCTION public.fn_grant_class_credits(p_athlete uuid, p_amount integer, p_note text DEFAULT NULL::text, p_expires_at date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_uid uuid := auth.uid(); v_total int; v_used int;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication_required' USING ERRCODE = '42501'; END IF;
  IF coalesce((auth.jwt()->>'is_anonymous')::boolean,false) OR private.fitpro_can_manage_athlete(p_athlete) IS NOT TRUE THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;
  IF p_amount IS NULL OR p_amount = 0 OR p_amount NOT BETWEEN -500 AND 500 THEN RAISE EXCEPTION 'invalid_amount'; END IF;
  IF p_amount > 0 THEN
    INSERT INTO public.student_credits (student_id, total_credits, used_credits, expires_at)
    VALUES (p_athlete, p_amount, 0, p_expires_at)
    ON CONFLICT (student_id) DO UPDATE
      SET total_credits = public.student_credits.total_credits + p_amount,
          expires_at = COALESCE(p_expires_at, public.student_credits.expires_at), updated_at = now()
    RETURNING total_credits, used_credits INTO v_total, v_used;
  ELSE
    UPDATE public.student_credits SET total_credits = total_credits + p_amount, updated_at = now()
     WHERE student_id = p_athlete AND total_credits + p_amount >= used_credits
    RETURNING total_credits, used_credits INTO v_total, v_used;
    IF NOT FOUND THEN RAISE EXCEPTION 'cannot_reduce_below_used' USING ERRCODE = 'P0001'; END IF;
  END IF;
  INSERT INTO public.credit_transactions (athlete_id, amount, reason, metadata)
  VALUES (p_athlete, p_amount, CASE WHEN p_amount > 0 THEN 'Créditos adicionados pelo professor' ELSE 'Ajuste de créditos' END,
          jsonb_build_object('domain','class_credit','kind', CASE WHEN p_amount > 0 THEN 'grant' ELSE 'adjust' END, 'note', p_note, 'actor', v_uid));
  RETURN jsonb_build_object('ok', true, 'total', v_total, 'used', v_used, 'remaining', v_total - v_used);
END $function$
;
