BEGIN;
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000021'),('00000000-0000-4000-8000-000000000022');
UPDATE public.profiles SET name='Profile owner' WHERE id='00000000-0000-4000-8000-000000000021';
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '00000000-0000-4000-8000-000000000021';
UPDATE public.profiles SET school='ubc', arrived_on='2024-09-01', city='Vancouver', linkedin='https://www.linkedin.com/in/example', contact_email='example@example.com' WHERE id=auth.uid();
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM public.profiles WHERE id=auth.uid() AND school='ubc') THEN RAISE EXCEPTION 'Profile edit failed'; END IF;
END $$;
SET LOCAL request.jwt.claim.sub = '00000000-0000-4000-8000-000000000022';
DO $$ BEGIN
  IF EXISTS (SELECT FROM public.profiles WHERE school='ubc') THEN RAISE EXCEPTION 'Hidden profile leaked'; END IF;
  UPDATE public.profiles SET city='Unauthorized';
  IF EXISTS (SELECT FROM public.profiles WHERE school='ubc') THEN RAISE EXCEPTION 'Hidden profile leaked'; END IF;
END $$;
SET LOCAL request.jwt.claim.sub = '00000000-0000-4000-8000-000000000021';
UPDATE public.profiles SET visible=true WHERE id=auth.uid();
SET LOCAL request.jwt.claim.sub = '00000000-0000-4000-8000-000000000022';
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM public.profiles WHERE school='ubc' AND city='Vancouver') THEN RAISE EXCEPTION 'Visible profile inaccessible or corrupted'; END IF;
  UPDATE public.profiles SET city='Tampered' WHERE school='ubc';
  IF FOUND THEN RAISE EXCEPTION 'Unauthorized profile update'; END IF;
END $$;
ROLLBACK;