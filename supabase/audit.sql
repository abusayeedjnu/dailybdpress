alter table public.profiles add column if not exists active boolean not null default true;
create or replace function public.is_staff() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from profiles where id=auth.uid() and active) $$;
create or replace function public.is_editor() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from profiles where id=auth.uid() and active and role in('admin','editor')) $$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from profiles where id=auth.uid() and active and role='admin') $$;

alter policy "Reporters can update own drafts" on public.articles using (author_id=auth.uid() and status='draft' and public.is_staff());
alter policy "Admins can delete articles" on public.articles using (public.is_admin());
alter policy "Admins can remove news images" on storage.objects using (bucket_id='news-images' and public.is_admin());
drop policy if exists "Admins read profiles" on public.profiles;
create policy "Admins read profiles" on public.profiles for select to authenticated using (public.is_admin());

create table if not exists public.activity_log(
 id bigint generated always as identity primary key, at timestamptz not null default now(),
 user_id uuid, user_name text, action text not null, detail text);
alter table public.activity_log enable row level security;
revoke all on public.activity_log from anon, authenticated;
grant select on public.activity_log to authenticated;
create policy "Own log or admin" on public.activity_log for select to authenticated
 using (public.is_admin() or (user_id=auth.uid() and public.is_staff()));

create or replace function public.write_log(a text, d text) returns void language sql security definer set search_path=public as
$$ insert into activity_log(user_id,user_name,action,detail)
   values(auth.uid(), coalesce((select full_name from profiles where id=auth.uid()),'system'), a, d) $$;
revoke execute on function public.write_log(text,text) from public, anon, authenticated;

create or replace function public.log_change() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if tg_table_name='articles' then
  if tg_op='INSERT' then perform write_log(case when new.status='published' then 'publish' else 'create' end, new.title);
  elsif tg_op='DELETE' then perform write_log('delete', old.title);
  else perform write_log(case when old.status<>new.status then case when new.status='published' then 'publish' else 'unpublish' end else 'edit' end, new.title);
  end if;
 else perform write_log('delete_message', old.kind||': '||old.contact);
 end if;
 return null;
end $$;
revoke execute on function public.log_change() from public, anon, authenticated;
create trigger log_articles after insert or update or delete on public.articles for each row execute function public.log_change();
create trigger log_submissions after delete on public.submissions for each row execute function public.log_change();

create or replace function public.log_session(a text) returns void language plpgsql security definer set search_path=public as $$
begin
 if public.is_staff() and a in('login','logout') then perform write_log(a, null); end if;
end $$;

create or replace function public.admin_set_user(p_email text, p_name text, p_role text, p_active boolean) returns void
language plpgsql security definer set search_path=public as $$
declare uid uuid;
begin
 if not public.is_admin() then raise exception 'not_allowed'; end if;
 select id into uid from auth.users where lower(email)=lower(p_email);
 if uid is null then raise exception 'no_such_user'; end if;
 if uid=auth.uid() then raise exception 'cannot_change_self'; end if;
 insert into profiles(id,full_name,role,active) values(uid,p_name,p_role,p_active)
  on conflict(id) do update set full_name=excluded.full_name, role=excluded.role, active=excluded.active;
 perform write_log('user_change', p_email||' → '||p_role||case when p_active then '' else ' (বন্ধ)' end);
end $$;
create or replace function public.admin_users() returns table(email text, full_name text, role text, active boolean)
language sql stable security definer set search_path=public as
$$ select u.email::text, p.full_name, p.role, p.active from profiles p join auth.users u on u.id=p.id where public.is_admin() order by p.full_name $$;
revoke execute on function public.log_session(text), public.admin_set_user(text,text,text,boolean), public.admin_users(), public.is_admin() from public, anon;
grant execute on function public.log_session(text), public.admin_set_user(text,text,text,boolean), public.admin_users(), public.is_admin() to authenticated;
