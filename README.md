# Social Desk (Phase 1)

Next.js + TypeScript + Tailwind + Supabase. Includes login and roles, dashboard, clients, tasks (list, Kanban, calendar, comments, attachments) and team.

## Setup
1. Create a project at supabase.com.
2. In Authentication settings, turn off public sign-ups.
3. In the SQL Editor run `supabase/migrations/001_core.sql`, then `002_storage.sql`. Never run `supabase/tests/*` on Supabase.
4. Authentication > Users > Add user (yourself, with a password, auto-confirmed).
5. Make yourself administrator, in the SQL Editor:
   `update profiles set role = 'admin', active = true where email = 'you@example.com';`
6. Copy `.env.example` to `.env.local` and add the Project URL and anon (publishable) key from Project Settings. Never put the service_role key in this app.
7. With Node 20 or newer: `npm install`, then `npm run dev`, and open http://localhost:3000

## Adding team members
Add them under Authentication > Users, then approve them and choose a role on the Team page.

## Who can do what
- Administrator: everything, including roles and deleting clients.
- Senior SMM Executive: manage clients, tasks and assignments.
- Other roles: see assigned clients and tasks, change status on their own tasks, comment and upload.
- Viewer: read only, on assigned clients.

## Status
The database migration and permission rules were tested on plain PostgreSQL 16 (`supabase/tests`).
The web app has NOT been installed, built or run yet, and the storage rules in 002 are untested.

## Next phases
Content calendar, backlog monitor, approvals, resource library, reports, notifications, then the Expo mobile app.
