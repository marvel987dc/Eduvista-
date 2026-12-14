begin;
create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  author_name varchar(80) not null,
  category text not null check (category in ('experience','review','advice','question')),
  school text references public.institutions(slug),
  title varchar(100) not null check (btrim(title) <> ''),
  body varchar(2000) not null check (btrim(body) <> ''),
  rating smallint check (rating between 1 and 5),
  photo_data text check (photo_data is null or (length(photo_data) <= 350000 and photo_data ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$')),
  created_at timestamptz default now() not null,
  check ((category = 'review' and school is not null and rating is not null) or (category <> 'review' and rating is null))
);
create index community_posts_created on public.community_posts(created_at desc);
create table public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  author uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  author_name varchar(80) not null,
  body varchar(1000) not null check (btrim(body) <> ''),
  created_at timestamptz default now() not null
);
create index community_comments_post on public.community_comments(post_id,created_at);
create function eduvista_private.community_author() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select name into new.author_name from public.profiles where id = new.author;
  if coalesce(btrim(new.author_name),'') = '' then raise exception 'Set a display name before posting'; end if;
  return new;
end;
$$;
revoke all on function eduvista_private.community_author() from public, anon, authenticated;
create trigger community_post_author before insert on public.community_posts for each row execute function eduvista_private.community_author();
create trigger community_comment_author before insert on public.community_comments for each row execute function eduvista_private.community_author();
alter table public.community_posts enable row level security;
alter table public.community_comments enable row level security;
revoke all on public.community_posts, public.community_comments from public, anon, authenticated;
grant select on public.community_posts, public.community_comments to anon, authenticated;
grant insert(category,school,title,body,rating,photo_data), delete on public.community_posts to authenticated;
grant insert(post_id,body), delete on public.community_comments to authenticated;
create policy read_posts on public.community_posts for select to anon,authenticated using (true);
create policy write_posts on public.community_posts for insert to authenticated with check (author = auth.uid());
create policy delete_posts on public.community_posts for delete to authenticated using (author = auth.uid());
create policy read_comments on public.community_comments for select to anon,authenticated using (true);
create policy write_comments on public.community_comments for insert to authenticated with check (author = auth.uid());
create policy delete_comments on public.community_comments for delete to authenticated using (author = auth.uid());
commit;