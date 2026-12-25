grant usage on schema public to anon, authenticated;
grant select, insert on table public.profiles to authenticated;
grant select, insert, update, delete on table public.articles to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    'reporter'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

insert into public.profiles (id, full_name, role)
select
  users.id,
  coalesce(users.raw_user_meta_data->>'full_name', users.email, ''),
  'reporter'
from auth.users users
on conflict (id) do nothing;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
on public.profiles for select
to authenticated
using (id = auth.uid());

drop policy if exists "Users can create own reporter profile" on public.profiles;
create policy "Users can create own reporter profile"
on public.profiles for insert
to authenticated
with check (
  id = auth.uid()
  and role = 'reporter'
);
