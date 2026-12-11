# FixIt Project — Review (2026-12-11)

Source reviewed: `Fixit_Project.zip` — 146 files, extracted to `workspace/projects/Fixit_Project`
Stack: React 19 + Vite (frontend) + Express + MongoDB / Mongoose (backend), JWT auth
Purpose: Complaint management system with roles user / admin / technician / manager

## Overall verdict

A genuinely well-built student / final-year project in terms of features and backend
discipline — but **as zipped, it does not run**. The zip lost its folder structure and
its `package.json` is incomplete. Fixing those two things is the first step before any
other change. The code itself is much better than the packaging.

## What is good

- **Complete feature set:** Home / About / Contact, Login / Register / Forgot / Reset
  Password, User Dashboard, Submit Complaint, My Complaints, Complaint Details,
  Notifications, Feedback, Profile / Settings, Admin Dashboard, Admin Complaints,
  Manage Users / Technicians / Departments, Admin Reports / Feedback / Settings,
  Technician Dashboard, Assigned / Completed Tasks, Task History / Details,
  Department & Technician Performance.
- **Routing / RBAC (frontend):** `App.jsx` has clean role-based routes with
  `ProtectedRoute` for user, admin, technician and manager. `ROLE_DASHBOARD_MAP`
  in `AuthContext.jsx` sends each role to the right dashboard.
- **AuthContext:** restores the session with `GET /auth/me`, handles 401 via
  `fixit:unauthorized` / `fixit:logout` events, clears the session on expiry.
- **apiClient:** centralised `fetch` wrapper, Bearer token, `ApiError` with status /
  message / validation errors, 401 handling, `VITE_API_BASE_URL` with a
  `localhost:5000/api` fallback.
- **Backend auth:** `authMiddleware.js` — strict Bearer format check, JWT verify,
  `JWT_SECRET` missing returns 500, checks the token payload is a valid ObjectId,
  then fetches the current user from MongoDB on every request so role changes take
  effect immediately. `authorizeRoles()` validates roles against `USER_ROLES`.
- **User model:** bcrypt with salt rounds 12, password `select: false`, min length 8,
  email regex, phone validation (7–15 digits), reset token stored as SHA-256 hash
  with a 15-minute expiry, `toJSON`/`toObject` strip password and reset fields.
- **server.js:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  CORS whitelist from `CLIENT_URL`, `credentials: true`, JSON limit 1 MB,
  `notFound` + `errorHandler` middleware, routes under `/api/health`, `/api/auth`,
  `/api/complaints`, `/api/feedback`, `/api/notifications`, `/api/reports`,
  `/api/tasks`, `/api/rbac`.
- **db.js:** refuses placeholder `MONGO_URI` values, 8s server-selection timeout,
  returns a clear not-connected result instead of crashing.
- **Tests & docs:** 7 backend test files (`api`, `auth` via models, `feedback`,
  `models`, `notifications`, `reports`, `tasks`) using `node:test`. The
  `FINAL_INTEGRATION_REPORT.md` (9 Dec) claims 36/36 backend tests passing.
  `API_DOCUMENTATION.md`, `INTEGRATION_AUDIT_REPORT.md` and
  `INTEGRATION_FIXES_SUMMARY.md` are present and useful.

## Critical blockers — it does not run as zipped

1. **Folder structure is flat / lost.** All 146 files are in the root. There are no
   `src/`, `backend/`, `config/`, `routes/`, `middleware/`, `models/`,
   `components/`, `pages/`, `services/` or `context/` folders, but the code imports
   them everywhere:
   - `main.jsx` → `./context/AuthContext.jsx`
   - `App.jsx` → `./components/ProtectedRoute`, `./pages/Home`, `./pages/AdminDashboard` …
   - `AuthContext.jsx` → `../services/apiClient`, `../services/authService`
   - `server.js` → `./config/db.js`, `./middleware/errorHandler.js`,
     `./routes/authRoutes.js`, `./routes/complaintRoutes.js` …
   The files themselves exist (flat), so the structure can be reconstructed from
   the import paths and the reports, which name the original paths
   (`src/pages/…`, `src/services/…`, `backend/routes/…`, `backend/controllers/…`,
   `backend/models/…`).
2. **`package.json` is incomplete.** It only lists `react` and `react-dom`.
   Missing, by import count:
   - `react-router-dom` — 35 imports, `lucide-react` — 45 imports
   - `express` — 9, `mongoose` — 16, `jsonwebtoken` — 7
   - `bcryptjs`, `cors`, `nodemailer`, `dotenv` — used by the backend
   There is also no backend start script and no test script.
3. **`.env` is in the zip and `.gitignore` does not list `.env`.** The zip
   contains a real `.env` file. It must never be zipped, committed or shared.
   `.gitignore` lists `node_modules`, `dist`, `*.local` etc., but not `.env`.
   The `.env.example` itself is good (placeholders only). Rotate any secret that
   was in the shared `.env` (MongoDB password, JWT secret, Gmail app password).
4. **Default Vite identity remains.** `package.json` name is `lab11-profiles`
   and `index.html` title is `lab11-profiles`, not FixIt. `README.md` is still
   the default Vite template — there are no FixIt setup / run instructions.

## Major issues

- **Backend starts without a database.** `startServer()` logs a warning if
  MongoDB is not connected, but still listens on the port. API calls will then
  fail at request time instead of at startup.
- **JWT in localStorage.** `apiClient.js` stores `fixit_auth_token` and the user
  in `localStorage`. That works and is common for a university project, but any
  XSS vulnerability can read the token. An httpOnly cookie is the safer
  production pattern.
- **Built files in the source zip.** `index-9ljop-8U.js` (~882 KB) and
  `index-CMhk3HWe.css` (~234 KB) are build output and should not be in a source
  zip, even though `.gitignore` does list `dist`.
- **Partial / demo-only features** (from the project's own final report):
  complaint reopening is demo-only (no backend API), print is client-side only,
  Task History / Completed Tasks still show demo-data patterns, and there are
  unused mock-data references such as `INITIAL_COMPLAINTS_DATA` in
  `AdminComplaints.jsx`.

## Minor issues

- **Lint: 32 warnings** in `lint_warnings_before.txt`, almost all unused imports
  / variables — e.g. `Lock`, `TrendingUp`, `Users` in `DepartmentPerformance.jsx`,
  unused `selectedDept` / `setSelectedDept`, unused `setUserProfile` in
  `UserProfile.jsx`. No lint errors, but it needs a cleanup pass.
- **API base URL is hardcoded to localhost** (`http://localhost:5000/api`) unless
  `VITE_API_BASE_URL` is set — fine for local dev, not for deployment.
- **No frontend tests.** All tests found are backend tests.
- **No seed / demo data script** found, so a fresh database has no admin user
  to log in with (check whether one exists in Kiro / in the reports).

## What to do next (in order)

1. Re-zip from Kiro **with folders**, or let PA reconstruct the folders here
   from the import paths.
2. Fix `package.json`: add the missing dependencies above, add a backend
   script (e.g. `server` / `start`) and a test script, rename the project to
   `fixit`, fix the `index.html` title, replace `README.md` with real setup
   instructions.
3. Add `.env` to `.gitignore`, delete `.env` from any shared copy, rotate the
   secrets that were in it.
4. Run `npm install`, `npm run build` / `vite build`, then the backend tests,
   then `npm run lint` and clean the 32 warnings.
5. Decide the demo-only gaps (reopen complaint, print, task history) — either
   implement them or remove the UI for them before submission / demo.

## Files checked

`README.md`, `package.json`, `vite.config.js`, `index.html`, `main.jsx`,
`App.jsx`, `AuthContext.jsx`, `apiClient.js`, `authService.js`, `server.js`,
`authMiddleware.js`, `db.js`, `User.js`, `.env.example` (keys only),
`.gitignore`, `API_DOCUMENTATION.md`, `FINAL_INTEGRATION_REPORT.md`,
`INTEGRATION_AUDIT_REPORT.md`, `INTEGRATION_FIXES_SUMMARY.md`,
`lint_warnings_before.txt`, import counts across all `*.js` / `*.jsx` files.
The real `.env` was **not** opened and its values are not in this review.

---

## Update — migration completed (2026-12-11)

Everything in this review's "Critical blockers" section is now fixed, and
the database was migrated from MongoDB/Mongoose to PostgreSQL:

- Folder structure reconstructed (`src/pages`, `src/components`,
  `src/context`, `src/services`, `backend/config`, `backend/controllers`,
  `backend/middleware`, `backend/models`, `backend/routes`, `backend/db`,
  `backend/tests`).
- `package.json` renamed to `fixit`, all missing dependencies added,
  `mongoose` removed, scripts for `dev` / `build` / `server` / `test` added.
- Postgres schema in `backend/db/schema.sql`; all models, middleware and
  controllers rewritten to parameterized SQL. No Mongoose code remains.
- `.env` added to `.gitignore`; `.env.example` is Postgres-only.
- Three real runtime bugs fixed: missing `isLoading`/`error` state in
  `TechnicianDashboard`, missing `activeDateRangeLabel` in `AdminReports`,
  and an unclosed function that swallowed the whole render in
  `ManageTechnicians`.
- Verified here: `npm run build` passes, all 18 tests pass
  (`npm test` against a Postgres test database), backend `/api/health`
  returns `database.state: "connected"`, and a full register → login →
  complaint → assign → resolve → feedback flow works end to end.
- Beginner's Postgres guide: `POSTGRES_GUIDE.md` (Roman Urdu).
- Still open: 55 cosmetic lint errors (unused imports/variables), the
  demo-only admin screens (ManageUsers etc. have no backend endpoints),
  and JWT-in-localStorage (acceptable for a university project).
- Security reminder: the `.env` that was inside the original shared zip
  should be treated as compromised — rotate its MongoDB password,
  JWT secret and Gmail app password.
