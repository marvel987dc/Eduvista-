# EduVista — Study in Canada

A fresh Astro website for international students exploring Canadian education. Includes program discovery and a browser-local shortlist, student profiles and example reviews, study guides, news preferences, messaging, institutional verification and floating assistance.

## Run locally

Use Node 22 LTS or a compatible newer version.

```powershell
git clone https://github.com/marvel987dc/Eduvista-.git
cd Eduvista-
npm install
npm run dev
```

If a separate Windows npm launcher selects older Node, use the active executable directly with `node ./node_modules/astro/astro.js dev` (Astro 5).

## Supabase

Discovery, examples, saved programs and the local assistant work immediately. To enable accounts and messages, initialize a fresh Supabase project by applying the SQL files in supabase/migrations in date order through the SQL Editor. If using the existing EduVista database with these migrations already applied, reuse it without reapplying them.

Copy .env.example to .env. Set PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_PUBLISHABLE_KEY to the project URL and publishable key. Enable Email authentication and configure http://localhost:4321/account/ as the development redirect / site URL. Rebuild after configuration changes. No secret keys in frontend environment files.

To grant institutional staff access, verify their relationship independently, and insert their own auth UUID and institution slug in public.staff using the SQL editor. Staff can verify student ambassadors for their assigned institution only.

Students can register, opt into discovery, save real profiles and send participant-only messages. Demo student photos and stories are illustrative and cannot receive messages. News is a curated snapshot and shows campus posts only for the selected school.

Optional Gemini setup: see [docs/assistant.md](docs/assistant.md). The default assistant uses sources bundled with the application.

## Checks

`npm test` and `npm run build`. CI runs responsive browser checks and migration authorization tests in a disposable PostgreSQL database. A separate live Supabase project is needed to verify email confirmation and messages end to end.

## Community forum

Run supabase/migrations/20261215020000_student_forum.sql once on a previously configured project. New projects apply all migration files in order. Signed-in accounts with a display name can publish, comment and delete their own material. Posts and names are public; each post supports one optional photo, resized in the browser to a bounded JPEG before upload. Photos are stored with posts for the MVP; move to object storage before scaling to high volumes. Example stories are fictional and appear when the live feed is empty. User profile visibility and private messages keep their existing policies.

## Detailed student profiles

Apply `supabase/migrations/20261215030000_student_profiles.sql` after the forum migration to add student stories, institution, arrival date, interests and optional contact fields. Existing account information remains intact. Students edit these fields in Account, and the directory links to an individual profile at /student/?id=... . University ratings and photos come from their community posts. Contact email and LinkedIn are entered voluntarily; private sign-in email is never copied into the profile.

## Student membership

Apply `supabase/migrations/20261215040000_member_onboarding.sql` after the detailed profile migration. In Authentication → URL Configuration, add http://localhost:4321/join/ to the allowed redirects. A registered student can complete the three-step onboarding at /join/ and explicitly publish the profile, including up to six compressed photos. The first photo is their avatar. A member can use /member/ to view incoming messages, community posts, news and edit their profile. Public membership allows signed-out visitors to view public profile details and photos; optional contact information is available only to authorized signed-in viewers. Google Maps links are plain search links.

## Interactive communities

The Community page helps students find people through shared interests. Visitors can browse group descriptions, public member rosters, photos shared in group posts, and upcoming meetups. Signed-in students can join, chat with current members, and create activities. A student with a display name can create a group and becomes its organizer. The initial gallery and meetup ideas are labeled examples until members contribute real content.

Apply `supabase/migrations/20261221000000_community_groups_interactive.sql` after `20261216000000_community_groups.sql` to enable group creation, chat, and events. For existing databases, apply only the new migration. See [docs/community-groups.md](docs/community-groups.md) for setup and authorization details.

No deployment configured.
