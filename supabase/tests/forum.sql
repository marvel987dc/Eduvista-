begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000011'),('00000000-0000-4000-8000-000000000012');
update public.profiles set name='First user' where id='00000000-0000-4000-8000-000000000011';
update public.profiles set name='Second user' where id='00000000-0000-4000-8000-000000000012';
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000011';
insert into public.community_posts(category,school,title,body,rating) values ('review','ubc','Test review','Test public content',4);
do $$ begin
  if not exists (select from public.community_posts where author=auth.uid() and author_name='First user') then raise exception 'Author missing'; end if;
end $$;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000012';
insert into public.community_comments(post_id,body) select id,'Reply' from public.community_posts where title='Test review';
do $$ begin
  delete from public.community_posts where title='Test review';
  if not exists (select from public.community_posts where title='Test review') then raise exception 'Deleted other user post'; end if;
end $$;
reset role;
set local role anon;
do $$ begin
  if not exists (select from public.community_comments where body='Reply') then raise exception 'Public comment missing'; end if;
  begin
    insert into public.community_posts(category,title,body) values ('question','Unauthorized','No');
    raise exception 'Anonymous post succeeded';
  exception when insufficient_privilege then null; end;
end $$;
rollback;