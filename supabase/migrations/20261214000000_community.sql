create table public.institutions (
  slug text primary key,
  name text not null unique
);
insert into public.institutions values
  ('centennial','Centennial College'),
  ('ubc','University of British Columbia'),
  ('waterloo','University of Waterloo'),
  ('mcgill','McGill University');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name varchar(80) not null default '',
  bio varchar(500) not null default '',
  program varchar(120) not null default '',
  visible boolean not null default false,
  check (not visible or name ~ '[^[:space:]]')
);
create table public.staff (
  user_id uuid references public.profiles on delete cascade,
  school text references public.institutions,
  primary key (user_id,school)
);
create table public.ambassadors (
  user_id uuid references public.profiles on delete cascade,
  school text references public.institutions,
  primary key (user_id,school)
);
create index ambassadors_school on public.ambassadors (school);
create table public.favorites (
  owner uuid references public.profiles on delete cascade,
  student uuid references public.profiles on delete cascade,
  primary key (owner,student),
  check (owner <> student)
);
create table public.messages (
  id bigint generated always as identity primary key,
  sender uuid not null references public.profiles on delete cascade,
  recipient uuid not null references public.profiles on delete cascade,
  body varchar(2000) not null check (body ~ '[^[:space:]]'),
  created_at timestamptz not null default now(),
  check (sender <> recipient)
);
create index messages_sent on public.messages (sender,recipient,id desc);
create index messages_received on public.messages (recipient,id desc);

create schema eduvista_private;
revoke all on schema eduvista_private from public, anon, authenticated;
create function eduvista_private.on_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id) values (new.id);
  return new;
end;
$$;
revoke all on function eduvista_private.on_signup() from public, anon, authenticated;
create trigger eduvista_signup after insert on auth.users
for each row execute function eduvista_private.on_signup();
insert into public.profiles(id) select id from auth.users on conflict do nothing;

-- Bind one endpoint to the caller. Avoid recursive message/profile policies.
create function eduvista_private.correspondent(peer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.messages
    where (sender = auth.uid() and recipient = peer)
       or (recipient = auth.uid() and sender = peer)
  );
$$;
revoke all on function eduvista_private.correspondent(uuid) from public, anon, authenticated;
grant usage on schema eduvista_private to authenticated;
grant execute on function eduvista_private.correspondent(uuid) to authenticated;

alter table public.institutions enable row level security;
alter table public.profiles enable row level security;
alter table public.staff enable row level security;
alter table public.ambassadors enable row level security;
alter table public.favorites enable row level security;
alter table public.messages enable row level security;
revoke all on public.institutions, public.profiles, public.staff, public.ambassadors,
  public.favorites, public.messages from public, anon, authenticated;
grant select on public.institutions to anon, authenticated;
grant select on public.profiles, public.staff to authenticated;
grant update(name,bio,program,visible) on public.profiles to authenticated;
grant select,insert,delete on public.ambassadors, public.favorites to authenticated;
grant select,insert(sender,recipient,body) on public.messages to authenticated;

create policy catalogue on public.institutions for select to anon, authenticated using (true);
create policy directory on public.profiles for select to authenticated
  using (visible or id = auth.uid() or eduvista_private.correspondent(id));
create policy edit_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy my_roles on public.staff for select to authenticated using (user_id = auth.uid());
create policy badges on public.ambassadors for select to authenticated using (
  exists (select from public.profiles p where p.id = ambassadors.user_id)
  or exists (select from public.staff s where s.school = ambassadors.school and s.user_id = auth.uid())
);
create policy verify on public.ambassadors for insert to authenticated with check (
  user_id <> auth.uid()
  and exists (select from public.staff s where s.school = ambassadors.school and s.user_id = auth.uid())
  and exists (select from public.profiles p where p.id = ambassadors.user_id and p.visible)
);
create policy revoke_badge on public.ambassadors for delete to authenticated using (
  exists (select from public.staff s where s.school = ambassadors.school and s.user_id = auth.uid())
);
create policy saved on public.favorites for select to authenticated using (owner = auth.uid());
create policy unsave on public.favorites for delete to authenticated using (owner = auth.uid());
create policy save_student on public.favorites for insert to authenticated with check (
  owner = auth.uid() and exists (select from public.profiles p where p.id = favorites.student and p.visible)
);
create policy participants on public.messages for select to authenticated
  using (auth.uid() in (sender,recipient));
create policy send on public.messages for insert to authenticated with check (
  sender = auth.uid() and exists (select from public.profiles p where p.id = messages.recipient)
);
