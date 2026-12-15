CREATE TABLE private.google_referral_intents (
 token uuid PRIMARY KEY DEFAULT gen_random_uuid(), inviter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL DEFAULT(now()+interval '24 hours'),used_by uuid REFERENCES auth.users(id) ON DELETE CASCADE
);
CREATE INDEX google_referral_intents_inviter ON private.google_referral_intents(inviter_id,created_at);
ALTER TABLE private.google_referral_intents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.google_referral_intents FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.fn_prepare_google_referral(p_code text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE inviter uuid; item private.google_referral_intents;
BEGIN
 IF p_code IS NULL OR p_code!~'^[a-f0-9]{32}$' THEN RAISE EXCEPTION 'invalid_invite';END IF;
 SELECT user_id INTO inviter FROM private.referral_links WHERE code=p_code;
 IF inviter IS NULL THEN RAISE EXCEPTION 'invalid_invite';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('google-referral:'||inviter::text,0));
 DELETE FROM private.google_referral_intents WHERE inviter_id=inviter AND expires_at<now() AND used_by IS NULL;
 IF (SELECT count(*) FROM private.google_referral_intents WHERE inviter_id=inviter AND created_at>now()-interval '1 minute')>=20
 OR (SELECT count(*) FROM private.google_referral_intents WHERE inviter_id=inviter AND used_by IS NULL AND expires_at>now())>=200 THEN RAISE EXCEPTION 'invite_try_later';END IF;
 INSERT INTO private.google_referral_intents(inviter_id)VALUES(inviter)RETURNING * INTO item;
 RETURN jsonb_build_object('token',item.token,'expires_at',item.expires_at);
END $$;
REVOKE ALL ON FUNCTION public.fn_prepare_google_referral(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_prepare_google_referral(text) TO anon,authenticated;

CREATE FUNCTION public.fn_complete_google_referral(p_token uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); item private.google_referral_intents; joined timestamptz; confirmed timestamptz; anonymous boolean; existing_inviter uuid; credited uuid;
BEGIN
 IF actor IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean,false) THEN RAISE EXCEPTION 'authentication_required' USING ERRCODE='42501';END IF;
 SELECT * INTO item FROM private.google_referral_intents WHERE token=p_token FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('applied',false,'reason','invalid_invite');END IF;
 IF item.used_by IS NOT NULL THEN RETURN jsonb_build_object('applied',item.used_by=actor,'reason',CASE WHEN item.used_by=actor THEN 'already_applied' ELSE 'used_invite' END);END IF;
 IF item.expires_at<now() THEN RETURN jsonb_build_object('applied',false,'reason','expired_invite');END IF;
 SELECT created_at,email_confirmed_at,is_anonymous INTO joined,confirmed,anonymous FROM auth.users WHERE id=actor;
 IF joined IS NULL OR joined<item.created_at OR anonymous IS TRUE OR actor=item.inviter_id THEN RETURN jsonb_build_object('applied',false,'reason','existing_account');END IF;
 IF confirmed IS NULL THEN RETURN jsonb_build_object('applied',false,'reason','confirmation_pending');END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.identities WHERE user_id=actor AND provider='google') THEN RETURN jsonb_build_object('applied',false,'reason','provider_mismatch');END IF;
 INSERT INTO private.referrals(referred_user_id,inviter_id,joined_at)VALUES(actor,item.inviter_id,joined)ON CONFLICT DO NOTHING;
 SELECT inviter_id INTO existing_inviter FROM private.referrals WHERE referred_user_id=actor;
 IF existing_inviter<>item.inviter_id THEN RETURN jsonb_build_object('applied',false,'reason','already_attributed');END IF;
 UPDATE private.referrals SET confirmed_at=confirmed,bonus_awarded=true WHERE referred_user_id=actor AND NOT bonus_awarded RETURNING inviter_id INTO credited;
 IF credited IS NOT NULL THEN INSERT INTO private.ron_referral_credits(user_id,balance)VALUES(credited,5)ON CONFLICT(user_id)DO UPDATE SET balance=private.ron_referral_credits.balance+5;END IF;
 UPDATE private.google_referral_intents SET used_by=actor WHERE token=p_token;
 RETURN jsonb_build_object('applied',true,'reason','confirmed');
END $$;
REVOKE ALL ON FUNCTION public.fn_complete_google_referral(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fn_complete_google_referral(uuid) TO authenticated;
