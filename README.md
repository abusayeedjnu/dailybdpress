# Daily BDPress

Daily BDPress is a complete static news homepage plus a Supabase-backed admin newsroom.

## Features

- Original responsive homepage design
- Supabase authentication for staff
- Admin/editor/reporter roles
- News create, edit, publish and delete
- Supabase image storage
- Public article pages
- Search, dark mode and text-size controls

## Preview locally

Open `index.html` directly in a browser or run a local server:

```bash
python -m http.server 8080
```

Then visit `http://localhost:8080`.

## Supabase setup

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the Supabase SQL Editor.
3. In **Authentication > URL Configuration**, add your local and GitHub Pages URLs.
4. Add each staff member in **Authentication > Users**.
5. Set their role in `public.profiles`:

```sql
update public.profiles
set full_name = 'Editor Name', role = 'admin'
where id = 'STAFF_AUTH_USER_UUID';
```

6. Copy the project URL and anonymous key into `js/supabase-config.js`.
7. Open `admin/` and sign in.

## Publish with GitHub Pages

1. Push this repository to the `main` branch.
2. Open **Settings > Pages**.
3. Select **Deploy from a branch**, choose `main`, and use `/ (root)`.
4. Save and wait for GitHub Pages to publish the site.