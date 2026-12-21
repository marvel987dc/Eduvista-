BEGIN;

INSERT INTO auth.users(id) VALUES
  ('00000000-0000-4000-8000-000000000011'),
  ('00000000-0000-4000-8000-000000000012'),
  ('00000000-0000-4000-8000-000000000013');
UPDATE public.profiles SET name='Tennis member'
  WHERE id='00000000-0000-4000-8000-000000000011';
UPDATE public.profiles SET name='Tennis team'
  WHERE id='00000000-0000-4000-8000-000000000012';
UPDATE public.profiles SET name='Not a member'
  WHERE id='00000000-0000-4000-8000-000000000013';

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000011';
INSERT INTO public.community_group_members(group_id,member)
  SELECT id,auth.uid() FROM public.community_groups WHERE slug='tennis';
INSERT INTO public.community_posts(category,group_id,title,body)
  SELECT 'question',id,'Finding a court','Where do you play near campus?'
  FROM public.community_groups WHERE slug='tennis';
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT FROM public.community_group_members
    WHERE member=auth.uid() AND member_name='Tennis member' AND role='member'
  ) THEN RAISE EXCEPTION 'Member name was not populated'; END IF;
  IF NOT EXISTS (
    SELECT FROM public.community_posts
    WHERE author=auth.uid() AND group_id=(SELECT id FROM public.community_groups WHERE slug='tennis')
  ) THEN RAISE EXCEPTION 'Group post was not created'; END IF;
END $$;

RESET ROLE;
INSERT INTO public.community_group_members(group_id,member,role)
  SELECT g.id,'00000000-0000-4000-8000-000000000012','team'
  FROM public.community_groups g WHERE g.slug='tennis';

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000013';
DO $$ BEGIN
  BEGIN
    INSERT INTO public.community_posts(category,group_id,title,body)
      SELECT 'question',id,'Unauthorized post','Join first'
      FROM public.community_groups WHERE slug='tennis';
    RAISE EXCEPTION 'Non-member posted to a group';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM public.community_groups WHERE slug='tennis') THEN
    RAISE EXCEPTION 'Community groups are not public';
  END IF;
  IF NOT EXISTS (
    SELECT FROM public.community_group_members
    WHERE member_name='Tennis team' AND role='team'
  ) THEN RAISE EXCEPTION 'Team roster is not public'; END IF;
  BEGIN
    INSERT INTO public.community_group_members(group_id,member)
      SELECT id,'00000000-0000-4000-8000-000000000013'
      FROM public.community_groups WHERE slug='tennis';
    RAISE EXCEPTION 'Anonymous user joined a group';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

ROLLBACK;
