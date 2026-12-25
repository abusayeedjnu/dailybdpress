-- New sign-ups must not become staff automatically.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  return new;
end;
$$;

drop policy if exists "Users can create own reporter profile" on public.profiles;

drop policy if exists "Editors can insert articles" on public.articles;
create policy "Editors can insert articles"
on public.articles for insert
to authenticated
with check (
  public.is_editor()
  or (public.is_staff() and author_id = auth.uid() and status = 'draft')
);
