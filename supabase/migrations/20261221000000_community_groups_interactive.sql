BEGIN;

-- Community directory: user-created groups keep the seeded groups and public listings.
ALTER TABLE public.community_groups
  ADD COLUMN category text NOT NULL DEFAULT 'hobby'
    CHECK (category IN ('study','sport','hobby','arts','other')),
  ADD COLUMN created_by uuid REFERENCES public.profiles(id) ON DELETE CASCADE
    DEFAULT auth.uid(),
  ADD COLUMN location_name varchar(120),
  ADD COLUMN location_url varchar(500),
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.community_groups
  ALTER COLUMN slug SET DEFAULT ('community-' || substr(gen_random_uuid()::text,1,12)),
  ALTER COLUMN sort_order DROP NOT NULL;
ALTER TABLE public.community_groups
  ADD CONSTRAINT community_groups_name_nonempty CHECK (btrim(name) <> ''),
  ADD CONSTRAINT community_groups_description_nonempty CHECK (btrim(description) <> ''),
  ADD CONSTRAINT community_groups_location_valid CHECK (
    (location_name IS NULL OR btrim(location_name) <> '')
    AND (location_url IS NULL OR location_url LIKE 'https://%')
  );
UPDATE public.community_groups SET category='sport',location_name='Toronto courts'
  WHERE slug IN ('tennis','basketball');
UPDATE public.community_groups SET category='arts' WHERE slug='music';
INSERT INTO public.community_groups(slug,name,description,sort_order,category,location_name)
VALUES ('running','Running Circle','Explore the city together at a welcoming pace. Find running buddies and plan your next route.',5,'sport','Toronto trails')
ON CONFLICT (slug) DO NOTHING;

GRANT INSERT(name,description,category,location_name,location_url),
  UPDATE(name,description,category,location_name,location_url),
  DELETE ON public.community_groups TO authenticated;
CREATE POLICY create_community_group ON public.community_groups
  FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY edit_community_group ON public.community_groups
  FOR UPDATE TO authenticated USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());
CREATE POLICY remove_community_group ON public.community_groups
  FOR DELETE TO authenticated USING (created_by = auth.uid());

-- Founders join automatically so they can host meetups and take part in chat.
CREATE FUNCTION eduvista_private.join_created_community_group() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.created_by IS NOT NULL THEN
    INSERT INTO public.community_group_members(group_id,member,role)
    VALUES (NEW.id,NEW.created_by,'team');
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION eduvista_private.join_created_community_group() FROM public,anon,authenticated;
CREATE TRIGGER join_created_community_group
  AFTER INSERT ON public.community_groups
  FOR EACH ROW EXECUTE FUNCTION eduvista_private.join_created_community_group();

DROP POLICY leave_community_group ON public.community_group_members;
CREATE POLICY leave_community_group ON public.community_group_members
  FOR DELETE TO authenticated USING (
    member = auth.uid() AND NOT EXISTS (
      SELECT 1 FROM public.community_groups g
      WHERE g.id = group_id AND g.created_by = auth.uid()
    )
  );

-- Group chat: only current members can read or send messages.
CREATE TABLE public.community_group_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.community_groups(id) ON DELETE CASCADE,
  author uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name varchar(80) NOT NULL,
  body varchar(1000) NOT NULL CHECK (btrim(body) <> ''),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX community_group_messages_order
  ON public.community_group_messages(group_id,created_at,id);
CREATE TRIGGER community_group_message_author BEFORE INSERT ON public.community_group_messages
  FOR EACH ROW EXECUTE FUNCTION eduvista_private.community_author();
ALTER TABLE public.community_group_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_group_messages FROM public,anon,authenticated;
GRANT SELECT,DELETE ON public.community_group_messages TO authenticated;
GRANT INSERT(group_id,body) ON public.community_group_messages TO authenticated;
CREATE POLICY group_message_read ON public.community_group_messages
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.community_group_members m
      WHERE m.group_id = community_group_messages.group_id AND m.member = auth.uid())
  );
CREATE POLICY group_message_send ON public.community_group_messages
  FOR INSERT TO authenticated WITH CHECK (
    author = auth.uid() AND EXISTS (
      SELECT 1 FROM public.community_group_members m
      WHERE m.group_id = community_group_messages.group_id AND m.member = auth.uid()
    )
  );
CREATE POLICY group_message_remove ON public.community_group_messages
  FOR DELETE TO authenticated USING (
    author = auth.uid() OR EXISTS (
      SELECT 1 FROM public.community_groups g
      WHERE g.id = community_group_messages.group_id AND g.created_by = auth.uid()
    )
  );

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
    AND NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'community_group_messages'
    ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.community_group_messages';
  END IF;
END;
$$;

-- Meetups: members can host; event creators and group founders can edit or cancel.
CREATE TABLE public.community_group_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.community_groups(id) ON DELETE CASCADE,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  title varchar(100) NOT NULL CHECK (btrim(title) <> ''),
  description varchar(500) NOT NULL DEFAULT '',
  location_name varchar(120),
  location_url varchar(500),
  starts_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (location_name IS NULL OR btrim(location_name) <> '')
    AND (location_url IS NULL OR location_url LIKE 'https://%')
  )
);
CREATE INDEX community_group_events_upcoming
  ON public.community_group_events(group_id,starts_at);
ALTER TABLE public.community_group_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_group_events FROM public,anon,authenticated;
GRANT SELECT ON public.community_group_events TO anon,authenticated;
GRANT INSERT(group_id,title,description,location_name,location_url,starts_at),
  UPDATE(title,description,location_name,location_url,starts_at),
  DELETE ON public.community_group_events TO authenticated;
CREATE POLICY group_event_read ON public.community_group_events
  FOR SELECT TO anon,authenticated USING (true);
CREATE POLICY group_event_create ON public.community_group_events
  FOR INSERT TO authenticated WITH CHECK (
    created_by = auth.uid() AND EXISTS (
      SELECT 1 FROM public.community_group_members m
      WHERE m.group_id = community_group_events.group_id AND m.member = auth.uid()
    )
  );
CREATE POLICY group_event_edit ON public.community_group_events
  FOR UPDATE TO authenticated USING (
    created_by = auth.uid() OR EXISTS (
      SELECT 1 FROM public.community_groups g
      WHERE g.id = community_group_events.group_id AND g.created_by = auth.uid()
    )
  ) WITH CHECK (
    created_by = auth.uid() OR EXISTS (
      SELECT 1 FROM public.community_groups g
      WHERE g.id = community_group_events.group_id AND g.created_by = auth.uid()
    )
  );
CREATE POLICY group_event_delete ON public.community_group_events
  FOR DELETE TO authenticated USING (
    created_by = auth.uid() OR EXISTS (
      SELECT 1 FROM public.community_groups g
      WHERE g.id = community_group_events.group_id AND g.created_by = auth.uid()
    )
  );

COMMIT;
