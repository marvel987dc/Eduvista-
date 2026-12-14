-- One private daily counter per authenticated user. UTC days avoid timezone ambiguity.
create table eduvista_private.chat_usage (
  user_id uuid primary key references auth.users on delete cascade,
  used_on date not null,
  requests integer not null
);
revoke all on eduvista_private.chat_usage from public, anon, authenticated;

create function public.consume_chat_quota() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'UTC')::date;
begin
  if auth.uid() is null then return false; end if;
  insert into eduvista_private.chat_usage as usage (user_id,used_on,requests)
    values (auth.uid(),today,1)
  on conflict (user_id) do update set
    used_on=today, requests=case when usage.used_on=today then usage.requests+1 else 1 end
    where usage.used_on<>today or usage.requests<15;
  return found;
end;
$$;
revoke all on function public.consume_chat_quota() from public, anon, authenticated;
grant execute on function public.consume_chat_quota() to authenticated;
