# FixIt — Smart Maintenance & Complaint Management

FixIt is a full-stack complaint management system. Users submit maintenance
complaints, admins assign them to technicians, technicians update task status,
and managers/admins view reports. Roles: **user**, **admin**, **technician**,
**manager**.

- **Frontend:** React 19 + Vite + React Router (`src/`)
- **Backend:** Express + PostgreSQL via `pg` (`backend/`)
- **Auth:** JWT (Bearer token) + role-based access control

## Quick start

### 1. Requirements

- Node.js 20+ and npm
- PostgreSQL 16+ and pgAdmin (see `POSTGRES_GUIDE.md` for a beginner's guide)

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment

Do this before setting up the database — the setup command reads
`DATABASE_URL` from `.env`.

```bash
cp .env.example .env
```

On Windows PowerShell, use `Copy-Item .env.example .env` instead.

Edit `.env` and set at least:

```ini
DATABASE_URL=postgresql://fixit_user:<YOUR_DB_PASSWORD>@localhost:5432/fixit_db
JWT_SECRET=<a-long-random-string>
```

Email (`EMAIL_USER` / `EMAIL_APP_PASSWORD`) is only needed for the
forgot-password flow. **Never commit `.env`.**

### 4. Set up the database

Create the database (in pgAdmin, or with `psql`):

```sql
CREATE DATABASE fixit_db;
```

Then create the tables:

```bash
npm run db:setup
```

This runs `backend/db/schema.sql` against `DATABASE_URL`. It is safe to run
more than once — re-running it also adds any newer columns (such as
`staff_id`, `is_verified` and `created_by_admin`) to an existing `users`
table.

> **Windows: `'psql' is not recognized`?** PostgreSQL's `psql` is often not
> on the PATH. Either add PostgreSQL's `bin` folder to the PATH, or skip
> the command: in pgAdmin, select `fixit_db`, open **Tools → Query Tool**,
> open `backend/db/schema.sql` and press **Execute (F5)**. Same result.
> See `POSTGRES_GUIDE.md` section 5 for the step-by-step version.

### 5. Run it

Two terminals (or one terminal + background job):

```bash
# Terminal 1 — backend API on http://localhost:5000
npm run server

# Terminal 2 — frontend on http://localhost:5173
npm run dev
```

Open http://localhost:5173, register a normal user account, and log in.

### Admin, technician and manager accounts

Nobody can register as an admin, technician or manager — public
registration only creates Student / User accounts (a Student ID is
required). Staff accounts are created by an admin:

1. **Create the first admin** — put the admin email and password in
   `.env` (see `.env.example`: `ADMIN_EMAIL`, `ADMIN_PASSWORD`,
   `ADMIN_FULL_NAME`), then run:
   ```bash
   npm run seed:admin
   ```
   The script refuses to run without those values and never hardcodes an
   admin password. Use `ADMIN_EMAIL=admin@example.com` and a long random
   password you choose (the seed script needs exactly the values in your
   `.env`). Sign in at the Admin portal with that email/password, and
   change the password later from the admin panel — never share it on
   GitHub or in a zip.
2. **Create technicians and managers** — sign in as that admin and use the
   UI: **Admin Dashboard → Manage Technicians → Add Technician**, or
   **Manage Users → Add Manager**. You only enter name, email, password and
   department — the system allots the staff ID itself (`TECH-1001`,
   `MGR-1001`, …) and shows it after creation so you can pass it to the
   staff member. Staff never have a Student ID; only students enter one,
   at registration.
   The login page has a portal selector (Student / Administrator /
   Technician / Manager). The selected portal is kept in the URL
   (e.g. `/login?portal=technician`), so it survives going to Register and
   back, and it is enforced: signing in through the wrong portal for your
   account's role is rejected. Technician and Manager portals also accept
   the allotted staff ID as an extra check.

### 6. Tests

Backend tests need a Postgres test database (see `backend/tests/README.md`):

```bash
npm test
```

## Project structure

```
src/                  React frontend (Vite)
  main.jsx            Entry point (BrowserRouter + AuthProvider)
  App.jsx             All routes, role-protected
  pages/              One folder per screen (User/Admin/Technician/Manager)
  components/         Shared UI (Navbar, Footer, Hero, ...)
  context/            AuthContext (session restore, role dashboards)
  services/           apiClient + one service per API resource
  assets/             Images / icons
backend/              Express API
  server.js           App factory + server startup
  config/             db.js (pg Pool), mailer.js (Gmail SMTP)
  controllers/        auth, complaint, feedback, notification, report, task, health
  middleware/         authMiddleware (JWT + roles), errorHandler
  models/             Postgres data-access (User, Complaint, Feedback, Notification)
  routes/             One router per resource, mounted under /api/...
  db/schema.sql       All tables, enums, indexes, triggers
  tests/              node:test suites (unit + HTTP integration)
```

## API overview

Base URL: `http://localhost:5000/api` (or `VITE_API_BASE_URL` for the frontend).

| Area | Endpoints |
| --- | --- |
| Health | `GET /api/health` |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PATCH /api/auth/me`, `POST /api/auth/change-password`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` |
| Complaints | `POST /api/complaints`, `GET /api/complaints/my`, `GET /api/complaints`, `GET/PATCH/DELETE /api/complaints/:id`, `PATCH /api/complaints/:id/reopen`, `GET /api/complaints/technicians`, `PATCH/DELETE /api/complaints/:id/assign` |
| Tasks | `GET /api/tasks/my`, `GET /api/tasks/:id`, `PATCH /api/tasks/:id/status` |
| Feedback | `POST /api/feedback`, `GET /api/feedback/my`, `GET /api/feedback`, `GET /api/feedback/:id` |
| Notifications | `GET /api/notifications/my`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`, `DELETE /api/notifications/:id` |
| Reports | `GET /api/reports/overview`, `GET /api/reports/complaints`, `GET /api/reports/technicians` |
| RBAC | `GET /api/rbac/:role` (user, admin, technician, manager), `POST /api/rbac/users` (admin creates technician/manager), `GET /api/rbac/users` (admin lists accounts) |

Full details: `API_DOCUMENTATION.md`.

## Database — PostgreSQL, not MongoDB

This project was migrated from MongoDB/Mongoose to PostgreSQL. There is no
MongoDB code left: collections became tables (`users`, `complaints`,
`feedback`, `notifications`), Mongoose schemas became `backend/db/schema.sql`,
and every query is a parameterized SQL query (`$1`, `$2`, …). IDs are UUIDs.

Migration mapping:

| Mongo collection | Postgres table | Notes |
| --- | --- | --- |
| `users` | `users` | `password` → `password_hash`, `resetPasswordToken` → `reset_password_token` (SHA-256) |
| `complaints` | `complaints` | `createdBy` → `created_by` (FK), `assignedTechnician` → `assigned_technician` (FK) |
| `feedback` | `feedback` | `complaint` → `complaint_id`, `user` → `user_id`, plus new `suggestion` column |
| `notifications` | `notifications` | `recipient` → `recipient_id`, `relatedComplaint` → `related_complaint_id` |
| (none — tasks) | — | Tasks are complaints with `assigned_technician` set; no separate table |

## Notes / known limitations

- All admin/user/technician screens now show real data from the API. A few
  admin actions are not built yet and the UI says so instead of pretending:
  editing/deleting user or technician accounts, department management,
  saving admin settings, admin remarks on complaints, and feedback review
  status / internal notes. Complaints have no file-upload support yet.
- JWT is stored in `localStorage` — fine for a university project; an httpOnly
  cookie is the safer production pattern.
- The backend starts even if Postgres is unreachable (it logs a warning);
  API calls will then fail until the database is up.
- No rate limiting / brute-force protection on login, and JWTs are not
  revoked on logout or password reset — acceptable for a university
  project, not for production. List endpoints have no pagination, and
  `isVerified` is recorded but not enforced anywhere yet.
