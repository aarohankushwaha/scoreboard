# Team scoreboard

1. Create a project at supabase.com.
2. SQL Editor: paste and run `schema.sql`.
3. Authentication: turn OFF new user sign-ups (otherwise anyone could register and edit scores),
   then add one user (your scorekeeper) with email and password, marked as confirmed.
4. Copy `.env.example` to `.env` and fill in your project URL and anon/publishable key.
   Never put the secret or service_role key here.
5. Install Node.js (current LTS), then run `npm install` and `npm run dev`.

Projector view: add `?view=present` to the address.
To put it online: `npm run build`, then upload `dist/` to a static host with the same two variables set at build time.
