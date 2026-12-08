CREATE TABLE private.referral_links(user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,code text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text,'-',''));
CREATE TABLE private.referrals(referred_user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,inviter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,joined_at timestamptz NOT NULL DEFAULT now(),confirmed_at timestamptz,bonus_awarded boolean NOT NULL DEFAULT false,CHECK(referred_user_id<>inviter_id));
CREATE TABLE private.ron_referral_credits(user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,balance integer NOT NULL DEFAULT 0 CHECK(balance>=0));
ALTER TABLE private.referral_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.ron_referral_credits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.referral_links,private.referrals,private.ron_referral_credits FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.track_confirmed_referral() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE inviter uuid; credited uuid;
BEGIN
 IF TG_OP='INSERT' AND NOT coalesce(NEW.is_anonymous,false) THEN
  SELECT user_id INTO inviter FROM private.referral_links WHERE code=NEW.raw_user_meta_data->>'referral_code';
  IF inviter IS NOT NULL AND inviter<>NEW.id THEN
   INSERT INTO private.referrals(referred_user_id,inviter_id) VALUES(NEW.id,inviter) ON CONFLICT DO NOTHING;
  END IF;
 END IF;
 IF NEW.email_confirmed_at IS NOT NULL AND NOT coalesce(NEW.is_anonymous,false) THEN
  UPDATE private.referrals SET confirmed_at=NEW.email_confirmed_at,bonus_awarded=true
   WHERE referred_user_id=NEW.id AND NOT bonus_awarded RETURNING inviter_id INTO credited;
  IF credited IS NOT NULL THEN
   INSERT INTO private.ron_referral_credits(user_id,balance) VALUES(credited,5)
    ON CONFLICT(user_id) DO UPDATE SET balance=private.ron_referral_credits.balance+5;
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.track_confirmed_referral() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER ninefit_confirmed_referral AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users FOR EACH ROW EXECUTE FUNCTION private.track_confirmed_referral();

CREATE FUNCTION public.fn_my_referrals() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE me uuid:=auth.uid(); result jsonb;
BEGIN
 IF me IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean,false) THEN RAISE EXCEPTION 'authentication_required' USING ERRCODE='42501'; END IF;
 INSERT INTO private.referral_links(user_id) VALUES(me) ON CONFLICT DO NOTHING;
 SELECT jsonb_build_object('code',l.code,'bonus_balance',coalesce(c.balance,0),'bonus_per_friend',5,
  'friends',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.referred_user_id,'name',coalesce(nullif(btrim(u.raw_user_meta_data->>'full_name'),''),'Amigo 9FIT'),'joined_at',r.joined_at,'confirmed_at',r.confirmed_at,'bonus_awarded',r.bonus_awarded) ORDER BY r.joined_at DESC)
   FROM private.referrals r JOIN auth.users u ON u.id=r.referred_user_id WHERE r.inviter_id=me),'[]'::jsonb)) INTO result
 FROM private.referral_links l LEFT JOIN private.ron_referral_credits c ON c.user_id=l.user_id WHERE l.user_id=me;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.fn_my_referrals() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fn_my_referrals() TO authenticated;

CREATE FUNCTION public.fn_fitpro_claim_ron_request(p_user_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE normal jsonb; remaining integer;
BEGIN
 normal:=public.fn_fitpro_claim_api_request(p_user_id,'ai');
 IF (normal->>'allowed')::boolean THEN RETURN normal; END IF;
 UPDATE private.ron_referral_credits SET balance=balance-1 WHERE user_id=p_user_id AND balance>0 RETURNING balance INTO remaining;
 IF remaining IS NOT NULL THEN RETURN jsonb_build_object('allowed',true,'referral_bonus',true,'bonus_remaining',remaining); END IF;
 RETURN normal;
END $$;
REVOKE ALL ON FUNCTION public.fn_fitpro_claim_ron_request(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_fitpro_claim_ron_request(uuid) TO service_role;
