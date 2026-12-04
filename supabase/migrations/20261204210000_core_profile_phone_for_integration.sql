-- Keep the contact phone entered during sign-up on the canonical profile.
-- The Core bridge still refuses to dispatch when neither the athlete nor the
-- authenticated profile has a valid Brazilian phone number.
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role text := NEW.raw_app_meta_data ->> 'fitpro_role';
  v_app_role public.app_role := 'user';
  v_profile_role public.user_role := 'student';
BEGIN
  IF v_role IN ('admin','super_admin') THEN
    v_app_role := v_role::public.app_role;
    v_profile_role := 'admin';
  ELSIF v_role IN ('professor','trainer') THEN
    v_app_role := v_role::public.app_role;
    v_profile_role := 'professor';
  END IF;

  INSERT INTO public.profiles AS profile
    (user_id,email,role,full_name,phone,status,is_active,created_at,updated_at)
  VALUES
    (NEW.id,NEW.email,v_profile_role,
     COALESCE(NEW.raw_user_meta_data ->> 'full_name',NEW.raw_user_meta_data ->> 'name',split_part(NEW.email,'@',1)),
     NULLIF(btrim(NEW.raw_user_meta_data ->> 'phone'),''),
     'active',true,now(),now())
  ON CONFLICT (user_id) DO UPDATE SET
    email=EXCLUDED.email,
    phone=COALESCE(NULLIF(btrim(profile.phone),''),EXCLUDED.phone),
    updated_at=now();

  INSERT INTO public.user_roles (user_id,role)
  VALUES (NEW.id,v_app_role)
  ON CONFLICT (user_id,role) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Profile settings are the user-owned source for the contact phone. When it
-- changes, safely retry only events previously blocked for missing identity or
-- phone; never replay marketing or unrelated failed events.
CREATE OR REPLACE FUNCTION private.fn_core_profile_phone_changed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.phone IS DISTINCT FROM OLD.phone THEN
    UPDATE public.core_event_queue AS q
    SET state='pending', attempts=0, available_at=now(), error_code=NULL
    FROM public.athletes AS a
    WHERE a.user_id=NEW.user_id
      AND q.athlete_id=a.id
      AND q.state='blocked'
      AND q.error_code='student_identity_or_phone_required';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.fn_core_profile_phone_changed() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS core_profile_phone_integration_retry ON public.profiles;
CREATE TRIGGER core_profile_phone_integration_retry
AFTER UPDATE OF phone ON public.profiles
FOR EACH ROW EXECUTE FUNCTION private.fn_core_profile_phone_changed();
