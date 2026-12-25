-- Change the email and name, then run in the SQL Editor.
insert into public.profiles (id, full_name, role)
select id, 'Abu Sayeed', 'admin'
from auth.users
where email = 'YOUR_EMAIL@example.com'
on conflict (id) do update set full_name = excluded.full_name, role = excluded.role
returning full_name, role;
