create or replace function public.limit_submissions() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.created_at := now();
  if (select count(*) from submissions where contact = new.contact and created_at > now() - interval '1 hour') >= 3
     or (select count(*) from submissions where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate_limit';
  end if;
  return new;
end $$;
revoke execute on function public.limit_submissions() from public, anon, authenticated;
drop trigger if exists limit_submissions on public.submissions;
create trigger limit_submissions before insert on public.submissions for each row execute function public.limit_submissions();
