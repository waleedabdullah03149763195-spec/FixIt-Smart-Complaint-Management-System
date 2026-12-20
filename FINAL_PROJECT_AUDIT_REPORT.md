# FixIt – Final Project Audit Report

Date: 20 December 2026
Auditor: PA (automated code inspection + live API/browser testing on a local PostgreSQL test database)

> Note on the brief: it mentions MongoDB models. This project was migrated off
> MongoDB earlier; the database is **PostgreSQL** (`backend/db/schema.sql`,
> tables: users, complaints, feedback, notifications). No MongoDB/Mongoose
> code or dependency remains.

## 1. Overall architecture — PASS
- Frontend: React 19 + Vite, react-router-dom, role-protected routes
  (`src/App.jsx`, `src/components/ProtectedRoute.jsx`), AuthContext session.
- Backend: Express 4, JWT auth, bcrypt password hashing, parameterized SQL
  via `pg`. Routes: auth, complaints, feedback, notifications, reports,
  tasks, rbac, health.
- Database: PostgreSQL with FK references, unique constraints (email,
  student ID, staff ID), CHECK constraints (role/status/rating enums),
  indexes on role, staff ID, complaint creator/status/assignee, feedback
  user/complaint, notification recipient/read state.
- Structure: no missing imports (lint + build clean); unused Vite template
  assets (`react.svg`, `vite.svg`, `icons.svg`, `src/App.css`) removed in
  this audit after confirming zero references. `src/assets/hero.png` is
  kept (project asset). `.gitignore` correctly excludes `.env`,
  `node_modules`, `dist`.

## 2. Frontend audit — PASS with noted partial items
All 28 routes were opened live in a headless browser with real logged-in
accounts for each role (public 7, user 7, admin 8, technician 4, manager 2):
every route rendered real content, no page errors, no blank pages, no
wrong-role redirects. Mobile (390px) and tablet (768px) widths checked on
public pages; a horizontal-overflow bug from the off-canvas mobile nav was
found and fixed (`overflow-x: clip` on `html` in `src/index.css`).

PARTIALLY IMPLEMENTED / honestly labelled in the UI (no fake success):
- Admin Settings page: DEMO ONLY — system settings have no backend API;
  page shows a "not connected to the server" banner and does not save.
- Manage Departments: departments are derived from user accounts;
  department CRUD is coming soon (labelled).
- Manage Users: directory is real; user edit/deactivate/delete are
  disabled "coming soon" buttons. Approve/reject works for legacy pending
  staff accounts.
- Admin Complaints remarks and Admin Feedback review notes: labelled
  coming soon, not saved.
- Contact page/form: placeholder contact details (support@fixit.demo)
  and the form is not connected to email — labelled as such.
- User Settings language preference is saved to the account, but the
  interface is not fully translated.

## 3. Backend audit — PASS
- Every route file inspected; all endpoints are implemented and match the
  frontend services (`src/services/*`).
- Validation on all inputs, correct status codes (400/401/403/404/409),
  ownership checks (complaint owner reopen, feedback ownership,
  notification recipient), duplicate prevention (email/IDs, one feedback
  per user per complaint).
- Safe responses: password hashes and reset tokens never returned.

## 4. Authentication & role management — PASS
- Public registration always creates `user`; submitting technician/manager/
  admin role is rejected with 400 and creates no account (tested).
- Technician/manager accounts are created only by an admin
  (`POST /api/rbac/users`, admin JWT + RBAC); system allots TECH-/MGR- IDs.
- Admin cannot be self-registered; created only via `npm run seed:admin`.
- Technician/manager tokens open only their own role routes (403 elsewhere,
  tested). Login redirects by real DB role; portal mismatch is rejected.

## 5. Database audit — PASS
Schema tests verify: four tables created, unique email/student/staff IDs,
rating CHECK 1–5, one feedback per user per complaint, FK rejection for
unknown complaint creator, invalid status enum rejection. Passwords stored
only as bcrypt hashes; reset tokens stored as SHA-256 hashes with ~15 min
expiry. Complaint photos stored as JSONB data URLs (max 3, validated
type/size); profile avatar and account settings stored on the user row
with automatic migration for existing databases. No records were deleted
or reset during this audit (tests ran on a separate test database).

## 6. Workflow testing (live API + browser) — PASS
Verified with actual calls/browser, not code inspection alone:
1. User registration + login — PASS
2. Role-based dashboard redirection (user/admin/technician/manager) — PASS
3. Complaint submission (incl. photo attachment) — PASS
4. Complaint listing/tracking — PASS
5. Complaint details (photo visible, 1 File) — PASS
6. Admin complaint management (assign/remove/update/delete) — PASS (tests)
7. Technician account creation by admin — PASS (browser E2E, TECH ID shown)
8. Manager account creation by admin — PASS (tests)
9. Technician assignment and removal — PASS (tests)
10. Technician task management — PASS
11. Task status updates with enforced transitions — PASS (tests)
12. User feedback submission — PASS (tests)
13. Admin feedback listing — PASS (route + API); review notes PARTIALLY IMPLEMENTED
14. Notifications read/unread — PASS (API + page)
15. Admin reports — PASS (API tests + page + real CSV export)
16. Manager performance reports — PASS (pages render real report data)
17. User profile (edit + photo save/clear) — PASS
18. Logout and session restoration — PASS (AuthContext restores via /api/auth/me)
19. Forgot/reset password — PARTIALLY IMPLEMENTED: token flow implemented
    and unit-tested; actual email delivery depends on SMTP configuration
    in `.env` (not configured in the test environment, so no live email
    was sent — NOT TESTED end-to-end with a real inbox).

## 7. Security audit — PASS with recommendations
- Protected endpoints reject unauthenticated (401) and wrong-role (403)
  requests; no privilege escalation path found; role cannot be changed
  via profile update.
- CORS restricted to configured `CLIENT_URL` origins; `x-powered-by`
  disabled; `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`.
- No secrets in code or report; `.env` gitignored; `.env.example` contains
  placeholders only.
- Recommendations (not implemented, would need new dependencies/config):
  rate limiting on auth endpoints, helmet headers, httpOnly-cookie JWT
  instead of localStorage, production HTTPS + real SMTP + real contact
  details before any public deployment.

## 8. Frontend–backend integration — PASS
API base URL configurable via `VITE_API_BASE_URL` (default
`http://localhost:5000/api`); methods/paths/payloads match backend;
JWT attached by the API client; 401 clears the session; error messages
from the backend are surfaced in the UI. Features without backend support
are listed in section 2 and are labelled in the UI — no mock-data
fallbacks pretending to be real.

## 9. Bugs found and fixes applied in this audit
- Mobile/tablet horizontal overflow from off-canvas nav — fixed.
- Removed confirmed-unused template assets (react/vite/icons SVG, App.css).
- Corrected stale "mock data" comments in TechnicianDashboard/UserSettings
  (both use real backend data).
- Earlier same-day fixes included in this codebase state: complaint photo
  attachments, profile photo persistence, account-saved settings with real
  dark/light/system theme, header-avatar CSS collision, public
  registration role-escalation rejection.

## 10. Remaining limitations
- Admin Settings, department CRUD, user edit/deactivate/delete, complaint
  remarks, feedback review notes: not implemented (labelled in UI).
- Contact details are placeholders; contact form not connected to email.
- Full Urdu UI translation not implemented (language preference is saved).
- Forgot-password email needs SMTP configuration to deliver.
- No rate limiting / helmet; JWT in localStorage.
- Activate/deactivate account toggle does not exist.

## 11–13. Command results
- `npm run lint` — PASS (0 errors)
- `npm run build` — PASS (only a chunk-size warning)
- `npm test` — PASS (38/38 tests, real PostgreSQL test database)

## 14. Overall completion
Approximately **90%** of the intended university/portfolio scope is
implemented and verified; the remaining ~10% is the labelled partial items
in section 10, none of which block the core complaint workflow.

## 15. Final readiness
READY for university demonstration and portfolio use on a local/LAN setup
with PostgreSQL, after `git pull` and restarting backend + frontend.
NOT ready for public internet deployment until SMTP, real contact details,
rate limiting, and HTTPS are configured. No deployment or GitHub push was
performed during this audit.
