-- Private news preferences. Existing accounts start without a selection.
begin;
create table public.news_preferences (
  user_id uuid primary key references auth.users on delete cascade default auth.uid(),
  school text references public.institutions(slug)
);
alter table public.news_preferences enable row level security;
revoke all on public.news_preferences from public, anon, authenticated;
grant select, insert(user_id, school), update(school,user_id) on public.news_preferences to authenticated;
create policy own_news_preferences on public.news_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create or replace function eduvista_private.on_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id) values (new.id);
  insert into public.news_preferences(user_id,school)
    select new.id, slug from public.institutions
    where slug = (to_jsonb(new)->'raw_user_meta_data'->>'news_school');
  return new;
end;
$$;
commit;
