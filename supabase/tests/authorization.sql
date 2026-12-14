-- Run as postgres on a disposable Supabase project. Assertions raise on failure.
begin;
insert into auth.users(id) values
 ('00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002'),
 ('00000000-0000-4000-8000-000000000003');
insert into public.staff values ('00000000-0000-4000-8000-000000000001','ubc');
update public.profiles set name='Test', visible=true
 where id in ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$
declare
  a uuid := auth.uid();
  b uuid := '00000000-0000-4000-8000-000000000002';
  c uuid := '00000000-0000-4000-8000-000000000003';
begin
  if exists (select from public.profiles where id=c) then raise exception 'Hidden profile exposed'; end if;
  update public.profiles set bio='tamper' where id=b;
  if found then raise exception 'Edited peer'; end if;
  begin
    insert into public.staff values (a,'mcgill');
    raise exception 'Self-promotion';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.ambassadors values (a,'ubc');
    raise exception 'Self-verification';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.ambassadors values (b,'mcgill');
    raise exception 'Wrong school';
  exception when insufficient_privilege then null; end;
  insert into public.ambassadors values (b,'ubc');
  insert into public.favorites values (a,b);
  begin
    insert into public.messages(sender,recipient,body) values (b,a,'spoof');
    raise exception 'Forged sender';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.messages(sender,recipient,body) values (a,c,'cold contact');
    raise exception 'Contacted hidden user';
  exception when insufficient_privilege then null; end;
  insert into public.messages(sender,recipient,body) values (a,b,'hello');
  update public.profiles set visible=false where id=a;
  perform set_config('request.jwt.claim.sub',b::text,true);
  if not exists (select from public.messages where sender=a) then raise exception 'Missing inbox'; end if;
  insert into public.messages(sender,recipient,body) values (b,a,'reply');
  perform set_config('request.jwt.claim.sub',c::text,true);
  if exists (select from public.messages where sender in (a,b))
    or exists (select from public.favorites where owner=a)
    or exists (select from public.staff where user_id=a)
  then raise exception 'Third-party disclosure'; end if;
  delete from public.ambassadors where user_id=b;
  if found then raise exception 'Unauthorized revocation'; end if;
end;
$$;
rollback;
