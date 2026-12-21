BEGIN;

INSERT INTO auth.users(id) VALUES
  ('00000000-0000-4000-8000-000000000014'),
  ('00000000-0000-4000-8000-000000000015'),
  ('00000000-0000-4000-8000-000000000016');
UPDATE public.profiles SET name='Group founder'
  WHERE id='00000000-0000-4000-8000-000000000014';
UPDATE public.profiles SET name='Group member'
  WHERE id='00000000-0000-4000-8000-000000000015';
UPDATE public.profiles SET name='Outside visitor'
  WHERE id='00000000-0000-4000-8000-000000000016';

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000014';
INSERT INTO public.community_groups(name,description,category,location_name)
VALUES ('New Toronto study group','Study with international students in Toronto.','study','Toronto Public Library');
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.community_groups g
    JOIN public.community_group_members m ON m.group_id=g.id
    WHERE g.name='New Toronto study group'
      AND g.created_by=auth.uid()
      AND g.slug LIKE 'community-%'
      AND m.member=auth.uid() AND m.role='team' AND m.member_name='Group founder'
  ) THEN RAISE EXCEPTION 'Creator must automatically join as team'; END IF;
END;
$$;

SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000015';
INSERT INTO public.community_group_members(group_id,member)
  SELECT id,auth.uid() FROM public.community_groups WHERE name='New Toronto study group';
INSERT INTO public.community_group_messages(group_id,body)
  SELECT id,'See you at the library' FROM public.community_groups WHERE name='New Toronto study group';
INSERT INTO public.community_group_events(group_id,title,description,location_name,starts_at)
  SELECT id,'Study meetup','Bring your notes','Toronto Public Library',now()+interval '7 days'
  FROM public.community_groups WHERE name='New Toronto study group';
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.community_group_messages
    WHERE body='See you at the library' AND author=auth.uid() AND author_name='Group member'
  ) THEN RAISE EXCEPTION 'Member message missing'; END IF;
END;
$$;

SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000016';
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.community_group_messages
    WHERE body='See you at the library'
  ) THEN RAISE EXCEPTION 'Outsider read a group message'; END IF;
  BEGIN
    INSERT INTO public.community_group_messages(group_id,body)
      SELECT id,'Should be blocked' FROM public.community_groups WHERE name='New Toronto study group';
    RAISE EXCEPTION 'Outsider sent a group message';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.community_group_events(group_id,title,starts_at)
      SELECT id,'Should be blocked',now()+interval '1 day'
      FROM public.community_groups WHERE name='New Toronto study group';
    RAISE EXCEPTION 'Outsider created a group event';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    UPDATE public.community_groups SET name='Hijacked group'
    WHERE name='New Toronto study group';
    IF FOUND THEN RAISE EXCEPTION 'Outsider edited a group'; END IF;
  END;
  DELETE FROM public.community_group_messages WHERE body='See you at the library';
  IF FOUND THEN RAISE EXCEPTION 'Outsider deleted a message'; END IF;
  DELETE FROM public.community_group_events WHERE title='Study meetup';
  IF FOUND THEN RAISE EXCEPTION 'Outsider deleted an event'; END IF;
END;
$$;

SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000014';
UPDATE public.community_group_events SET title='Study meetup updated'
  WHERE title='Study meetup';
DELETE FROM public.community_group_members
  WHERE member=auth.uid() AND group_id=(
    SELECT id FROM public.community_groups WHERE name='New Toronto study group'
  );
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.community_group_events WHERE title='Study meetup updated')
  THEN RAISE EXCEPTION 'Group founder could not manage event'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.community_group_members m
    JOIN public.community_groups g ON g.id=m.group_id
    WHERE g.name='New Toronto study group' AND m.member=auth.uid()
  ) THEN RAISE EXCEPTION 'Group founder left their own group'; END IF;
END $$;

SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000015';
DELETE FROM public.community_group_members
  WHERE member=auth.uid() AND group_id=(
    SELECT id FROM public.community_groups WHERE name='New Toronto study group'
  );
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.community_group_messages WHERE body='See you at the library')
  THEN RAISE EXCEPTION 'Former member can still read chat'; END IF;
END $$;

RESET ROLE;
SET LOCAL ROLE anon;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.community_groups WHERE name='New Toronto study group')
  THEN RAISE EXCEPTION 'Public group directory missing'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.community_group_events WHERE title='Study meetup updated')
  THEN RAISE EXCEPTION 'Upcoming event should be visible'; END IF;
  BEGIN
    PERFORM 1 FROM public.community_group_messages;
    RAISE EXCEPTION 'Anonymous visitor read chat';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END;
$$;

ROLLBACK;
