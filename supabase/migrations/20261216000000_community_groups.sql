BEGIN;

CREATE TABLE public.community_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug varchar(40) NOT NULL UNIQUE,
  name varchar(80) NOT NULL,
  description varchar(300) NOT NULL,
  sort_order smallint NOT NULL UNIQUE
);

INSERT INTO public.community_groups(slug,name,description,sort_order) VALUES
  ('tennis','Tennis & Racquet Sports','Find a hitting partner, share court tips and talk about racquet sports on and off campus.',1),
  ('basketball','Basketball','Meet fellow players and fans, find a pickup game and share your love of basketball.',2),
  ('reading','Reading Circle','Swap book recommendations, find your next read and make space for thoughtful conversations.',3),
  ('music','Music','Discover new sounds, share playlists and connect with students who love making or listening to music.',4);

CREATE TABLE public.community_group_members (
  group_id uuid NOT NULL REFERENCES public.community_groups(id) ON DELETE CASCADE,
  member uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  member_name varchar(80) NOT NULL,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('member','team')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id,member)
);
CREATE INDEX community_group_members_member ON public.community_group_members(member,group_id);

CREATE FUNCTION eduvista_private.community_group_member_name() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  SELECT NULLIF(btrim(p.name),'') INTO NEW.member_name
  FROM public.profiles p WHERE p.id = NEW.member;
  IF NEW.member_name IS NULL THEN
    RAISE EXCEPTION 'Set a display name before joining a community';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION eduvista_private.community_group_member_name() FROM public, anon, authenticated;
CREATE TRIGGER community_group_member_name
  BEFORE INSERT ON public.community_group_members
  FOR EACH ROW EXECUTE FUNCTION eduvista_private.community_group_member_name();

ALTER TABLE public.community_posts
  ADD COLUMN group_id uuid REFERENCES public.community_groups(id) ON DELETE SET NULL;
CREATE INDEX community_posts_group_created ON public.community_posts(group_id,created_at DESC);

ALTER TABLE public.community_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_group_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_groups,public.community_group_members FROM public,anon,authenticated;
GRANT SELECT ON public.community_groups TO anon,authenticated;
GRANT SELECT ON public.community_group_members TO anon,authenticated;
GRANT DELETE ON public.community_group_members TO authenticated;
GRANT INSERT(group_id,member) ON public.community_group_members TO authenticated;
GRANT INSERT(category,school,title,body,rating,photo_data,group_id) ON public.community_posts TO authenticated;

CREATE POLICY list_community_groups ON public.community_groups
  FOR SELECT TO anon,authenticated USING (true);
CREATE POLICY list_community_group_members ON public.community_group_members
  FOR SELECT TO anon,authenticated USING (true);
CREATE POLICY join_community_group ON public.community_group_members
  FOR INSERT TO authenticated WITH CHECK (member = auth.uid() AND role = 'member');
CREATE POLICY leave_community_group ON public.community_group_members
  FOR DELETE TO authenticated USING (member = auth.uid());

DROP POLICY write_posts ON public.community_posts;
CREATE POLICY write_posts ON public.community_posts FOR INSERT TO authenticated WITH CHECK (
  author = auth.uid() AND (
    group_id IS NULL OR EXISTS (
      SELECT FROM public.community_group_members m
      WHERE m.group_id = community_posts.group_id AND m.member = auth.uid()
    )
  )
);

COMMIT;
