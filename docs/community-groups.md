# Community groups

The Community page lets visitors explore groups and upcoming events. Signed-in members can join, chat and host meetups; anyone with an account and a display name can create a group. The creator joins automatically as the group team member and can edit or delete the group and moderate its events and messages. Group chat is visible only to current members.

## Database setup

Apply the SQL migrations in filename order. If the existing group migration has already been applied, run only `supabase/migrations/20261221000000_community_groups_interactive.sql` in the Supabase SQL Editor. It extends `20261216000000_community_groups.sql`; do not run the old migration again against an existing database. The initial community, profiles, and forum migrations must also already be present.

The migration adds group categories, meeting details, automatic creator membership, a running group, member-only chat messages, and events. It enables row-level security and publishes group message inserts to Supabase Realtime when the `supabase_realtime` publication exists. Existing group photos shown in the UI are illustrative. User-uploaded group media storage is not part of this migration.

For a new database, apply all migrations in `supabase/migrations/` in filename order. The SQL tests in `supabase/tests/` cover group creation, membership, chat privacy, event permissions, and leaving a group. Test those against a disposable database, not the live project.

## Authorization

- Anyone can discover groups, members and events. Joining and creating a group require authentication and a profile display name.
- Only current group members can read or send messages. Members can remove their own messages; group founders can moderate messages.
- Members can create events. Event authors and group founders can edit or delete them.
- Group founders manage group details. They remain a member until they delete their group.
