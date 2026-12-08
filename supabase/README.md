# Supabase setup for Ruma

1. In the Supabase project `pgrwmnvbhznvohwcpcrx`, open **SQL Editor** and run [schema.sql](schema.sql).
2. Under **Authentication → URL Configuration**, set the Site URL to `https://indah-homes.vercel.app` and add that exact URL to Redirect URLs. Add the Vercel preview origin pattern there too if you want to test magic links on preview deployments.
3. Deploy this branch. The app uses the project URL and publishable key in `supabase.js`. The publishable key is intended for browser clients; access is restricted by the table's RLS policies.
4. Open the app, enter an email, and use the one-time magic link. Supabase Auth must have email sign-in enabled.
5. If Supabase has no assets yet, the app asks before importing the assets visible on that device. Declining leaves the cloud list empty. Existing records in Supabase load after sign-in.

The table is private per Supabase user. Each signed-in user can read, add, update, and delete only rows whose `owner_id` is their own Auth user ID. This setup does not implement family sharing across different logins.

No Supabase service-role/secret key is used by the browser app.
