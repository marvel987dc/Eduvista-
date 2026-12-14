BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN member_joined_at timestamptz,
  ADD COLUMN favorite_food varchar(200) NOT NULL DEFAULT '';

GRANT UPDATE(member_joined_at,favorite_food) ON public.profiles TO authenticated;

-- Member onboarding is explicit consent to a guest-visible profile.
-- Existing opted-in profiles keep their signed-in-only visibility until joining.
GRANT SELECT(id,name,bio,program,visible,school,city,origin,arrived_on,
  canada_experience,campus_experience,recommendations,favorite_food,
  favorite_restaurants,favorite_activities,member_joined_at)
ON public.profiles TO anon;

CREATE POLICY public_members ON public.profiles FOR SELECT TO anon
USING (visible AND member_joined_at IS NOT NULL);

CREATE TABLE public.profile_photos (
  owner uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 6),
  photo_data text NOT NULL CHECK (length(photo_data) <= 350000 AND
      photo_data ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$'),
  caption varchar(120) NOT NULL DEFAULT '',
  PRIMARY KEY(owner,slot)
);
ALTER TABLE public.profile_photos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.profile_photos FROM public,anon,authenticated;
GRANT SELECT ON public.profile_photos TO anon,authenticated;
GRANT INSERT(slot,photo_data,caption),UPDATE(photo_data,caption),DELETE
ON public.profile_photos TO authenticated;
CREATE POLICY read_public_profile_photos ON public.profile_photos FOR SELECT TO anon
USING (EXISTS (SELECT FROM public.profiles p WHERE p.id=profile_photos.owner AND p.visible));
CREATE POLICY read_profile_photos ON public.profile_photos FOR SELECT TO authenticated
USING (owner=auth.uid() OR EXISTS (
  SELECT FROM public.profiles p WHERE p.id=profile_photos.owner AND p.visible
));
CREATE POLICY insert_profile_photos ON public.profile_photos FOR INSERT TO authenticated WITH CHECK (owner=auth.uid());
CREATE POLICY update_profile_photos ON public.profile_photos FOR UPDATE TO authenticated
USING (owner=auth.uid()) WITH CHECK (owner=auth.uid());
CREATE POLICY delete_profile_photos ON public.profile_photos FOR DELETE TO authenticated USING (owner=auth.uid());

COMMIT;