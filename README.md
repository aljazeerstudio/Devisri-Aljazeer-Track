# Aljazeer CRM (Next.js + TypeScript + PostgreSQL)
Needs Node.js 20.9+ and PostgreSQL. Complete project: no other files or updates are needed.

## First-time setup (Windows PowerShell, inside this folder)
1. Create the database and tables (change 19 to your PostgreSQL version):
   `& "C:\Program Files\PostgreSQL\19\bin\createdb.exe" -U postgres aljazeer`
   `& "C:\Program Files\PostgreSQL\19\bin\psql.exe" -U postgres -d aljazeer -f db/schema.sql`
2. Settings file: `copy .env.example .env.local`, then edit `DATABASE_URL` with your PostgreSQL password.
3. `npm.cmd install`
4. Create the first admin: `npm.cmd run create-admin -- EMP001 "Your Name" you@example.com "StrongPass123"`
5. The company logo is included at `public/aljazeer.png`.
6. `npm.cmd run build`, then `npm.cmd run dev`, and open http://localhost:3000

For password reset email, set `RESEND_API_KEY` and `RESEND_FROM` in `.env.local`. `RESEND_FROM` must be an address on a domain verified in Resend.

## Features
Employees (admin), admin-only permanent access removal with retained work history, one-time temporary password popups with forced change, admin-only resets, Teams and Team work (deadlines),
Attendance (location-based check-in/out, admins do not mark), Direct chat, Daily tracker and EOD (admins/management can reassign assignees), Team activity, Directory, Leads and deals, My account, Dashboard, three themes.
Documentation is in `docs/`. `npm run smoke` checks that protected pages require sign-in.
