BEGIN;
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000031'),('00000000-0000-4000-8000-000000000032');
UPDATE public.profiles SET name='Member Example',school='ubc',city='Vancouver',contact_email='private@example.com' WHERE id='00000000-0000-4000-8000-000000000031';
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '00000000-0000-4000-8000-000000000031';
INSERT INTO public.profile_photos(slot,photo_data) VALUES(1,'data:image/jpeg;base64,AAAA');
UPDATE public.profiles SET visible=true,member_joined_at=now() WHERE id=auth.uid();
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
  IF NOT EXISTS(SELECT FROM public.profiles WHERE name='Member Example') THEN RAISE EXCEPTION 'Member not publicly visible'; END IF;
  IF NOT EXISTS(SELECT FROM public.profile_photos WHERE slot=1) THEN RAISE EXCEPTION 'Public photo not visible'; END IF;
  BEGIN
    PERFORM contact_email FROM public.profiles;
    RAISE EXCEPTION 'Guest contact data exposed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '00000000-0000-4000-8000-000000000032';
DO $$ BEGIN
  DELETE FROM public.profile_photos WHERE slot=1;
  IF FOUND THEN RAISE EXCEPTION 'Other member photo deleted'; END IF;
END $$;
SET LOCAL request.jwt.claim.sub = '00000000-0000-4000-8000-000000000031';
UPDATE public.profiles SET visible=false WHERE id=auth.uid();
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
  IF EXISTS(SELECT FROM public.profiles WHERE name='Member Example') OR EXISTS(SELECT FROM public.profile_photos WHERE slot=1) THEN RAISE EXCEPTION 'Hidden member or photo exposed'; END IF;
END $$;
ROLLBACK;