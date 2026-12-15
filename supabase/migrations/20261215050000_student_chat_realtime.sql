BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'messages'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.messages';
  END IF;
END;
$$;

CREATE FUNCTION eduvista_private.can_access_chat_presence()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND realtime.topic() ~ '^student-chat:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND auth.uid()::text IN (
      split_part(realtime.topic(), ':', 2),
      split_part(realtime.topic(), ':', 3)
    )
    AND EXISTS (
      SELECT 1
      FROM public.profiles peer
      WHERE peer.id::text = CASE
        WHEN auth.uid()::text = split_part(realtime.topic(), ':', 2)
          THEN split_part(realtime.topic(), ':', 3)
        ELSE split_part(realtime.topic(), ':', 2)
      END
      AND (
        peer.visible
        OR eduvista_private.correspondent(peer.id)
      )
    );
$$;

REVOKE ALL ON FUNCTION eduvista_private.can_access_chat_presence() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION eduvista_private.can_access_chat_presence() TO authenticated;

CREATE POLICY student_chat_presence_read
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  extension = 'presence'
  AND eduvista_private.can_access_chat_presence()
);

CREATE POLICY student_chat_presence_write
ON realtime.messages
FOR INSERT
TO authenticated
WITH CHECK (
  extension = 'presence'
  AND eduvista_private.can_access_chat_presence()
);

COMMIT;
