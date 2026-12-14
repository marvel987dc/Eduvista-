BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN school text REFERENCES public.institutions(slug),
  ADD COLUMN city varchar(80) NOT NULL DEFAULT '',
  ADD COLUMN origin varchar(80) NOT NULL DEFAULT '',
  ADD COLUMN arrived_on date CHECK (arrived_on >= DATE '1900-01-01'),
  ADD COLUMN canada_experience varchar(1500) NOT NULL DEFAULT '',
  ADD COLUMN campus_experience varchar(1500) NOT NULL DEFAULT '',
  ADD COLUMN recommendations varchar(1500) NOT NULL DEFAULT '',
  ADD COLUMN favorite_restaurants varchar(500) NOT NULL DEFAULT '',
  ADD COLUMN favorite_activities varchar(500) NOT NULL DEFAULT '',
  ADD COLUMN contact_email varchar(254) NOT NULL DEFAULT '' CHECK (
    contact_email = '' OR contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  ),
  ADD COLUMN linkedin varchar(300) NOT NULL DEFAULT '' CHECK (
    linkedin = '' OR linkedin ~ '^https://(www[.])?linkedin[.]com/in/[A-Za-z0-9_%.-]+/?$'
  );

-- Existing profile RLS continues to govern the new columns. Contact details
-- are self-entered, never inferred from private authentication data.
GRANT UPDATE(school,city,origin,arrived_on,canada_experience,campus_experience,
  recommendations,favorite_restaurants,favorite_activities,contact_email,linkedin)
ON public.profiles TO authenticated;

COMMIT;