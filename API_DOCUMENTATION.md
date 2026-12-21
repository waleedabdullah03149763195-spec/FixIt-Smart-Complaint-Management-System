# FixIt Backend API Documentation

Base URL (local development): `http://localhost:5000`

---

## Environment Variables (`backend/.env`)

Define these variable **names** in `backend/.env` (never commit `.env` to version control; see `backend/.env.example` for placeholders):

- `PORT` — Express server port (default `5000`)
- `NODE_ENV` — Runtime environment (`development`, `test`, `production`)
- `CLIENT_URL` — Allowed frontend origin(s) for CORS and password-reset links (comma-separated, e.g. `http://localhost:5173`)
- `DATABASE_URL` — PostgreSQL connection string (e.g. `postgresql://fixit_user:<password>@localhost:5432/fixit_db`). Alternatively set `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`.
- `JWT_SECRET` — Secret key used to sign and verify JWTs
- `JWT_EXPIRES_IN` — JWT expiration window (e.g. `7d`)
- `EMAIL_USER` — Gmail address used by Nodemailer SMTP
- `EMAIL_APP_PASSWORD` — Gmail App Password used by Nodemailer SMTP

---

## Standard Headers

- **JSON Requests:** `Content-Type: application/json`
- **Authenticated Endpoints:** `Authorization: Bearer <JWT_TOKEN>`

---

## Standard Error Format & Status Codes

All errors return a consistent JSON structure:

```json
{
  "success": false,
  "message": "Human-readable error message",
  "errors": {
    "fieldName": "Optional field-level validation message"
  }
}
```

| Status Code | Meaning |
| :--- | :--- |
| `400` | Validation error, malformed JSON, invalid UUID, invalid query/date filter, or disallowed mass-assignment fields |
| `401` | Missing, malformed, invalid, or expired Bearer JWT, invalid login credentials, or deleted account |
| `403` | Authenticated user lacks required role or ownership (IDOR protection / CORS origin blocked) |
| `404` | Requested resource or route does not exist |
| `409` | Duplicate unique value (`email`, `studentStaffId`, or duplicate feedback on same complaint) |
| `500` | Unexpected server or unconfigured service error (internal details masked in `production`) |

---

## Pagination & Common Query Parameters

Paginated endpoints (`GET /api/feedback/my`, `GET /api/feedback`, `GET /api/notifications/my`) accept:
- `page` — Positive integer (default: `1`)
- `limit` — Integer between `1` and `100` (default: `20`)

Paginated responses include:
- `count` — Number of items in the current page
- `total` — Total matching documents
- `page` — Current page number
- `totalPages` — Total available pages (`>= 1`)

---

## 1. Health Check (`/api/health`)

### `GET /api/health`
- **Access:** Public
- **Response (`200`):**
  ```json
  {
    "success": true,
    "message": "FixIt backend server is running",
    "environment": "development",
    "database": {
      "state": "connected",
      "readyState": 1,
      "name": "fixit_db"
    },
    "timestamp": "2026-12-07T11:30:00.000Z"
  }
  ```

---

## 2. Authentication & Password Recovery (`/api/auth`)

### `POST /api/auth/register`
- **Access:** Public (always assigns `role: "user"`). Sending `role: "technician"`, `"manager"` or `"admin"` is rejected with `400` — privileged accounts can never be self-registered. Technician/manager accounts are created by an admin (see Admin Account Management below); the admin account itself is created only with the `npm run seed:admin` script.
- **Body:**
  ```json
  {
    "fullName": "Ali Ahmed",
    "email": "ali@example.com",
    "password": "Password123!",
    "studentStaffId": "STU-2026-1001",
    "department": "Computer Science & Engineering",
    "phone": "+1 555 019 2834"
  }
  ```
- **Response (`201`):**
  ```json
  {
    "success": true,
    "message": "User registered successfully.",
    "user": {
      "_id": "6751a0000000000000000001",
      "fullName": "Ali Ahmed",
      "email": "ali@example.com",
      "role": "user",
      "studentStaffId": "STU-2026-1001",
      "department": "Computer Science & Engineering",
      "phone": "+1 555 019 2834",
      "createdAt": "2026-12-07T11:30:00.000Z",
      "updatedAt": "2026-12-07T11:30:00.000Z"
    }
  }
  ```

## 2b. Admin Account Management (`/api/rbac`, admin only)

### `POST /api/rbac/users`
- **Access:** Admin only (JWT + RBAC; non-admins get `403`)
- Creates a **technician** or **manager** account. Creating `admin` or `user` here is rejected with `400`.
- **Body:** `fullName`, `email`, `password` (initial password, bcrypt-hashed), `role` (`"technician"` | `"manager"`), `department` (required — for a technician their specialization/area, for a manager the department they manage), optional `phone`, optional `staffId`.
- The Staff ID is **allotted by the system** when omitted (`TECH-1001`, `TECH-1002`, … / `MGR-1001`, …) and returned in the response so the admin can share the login credentials securely. A supplied `staffId` must be unique. Staff accounts never have a Student ID.
- **Response (`201`):** `{ "success": true, "message": "Technician account created successfully. Allotted Technician ID: TECH-1001.", "user": { ... } }` — never includes the password hash.

### `GET /api/rbac/users`
- **Access:** Admin only. Lists all accounts (safe fields only); optional `?role=technician|manager|user|admin` filter.

### `PATCH /api/rbac/users/:id/approve` and `DELETE /api/rbac/users/:id`
- **Access:** Admin only. Approve/reject a legacy pending (unverified) technician/manager account; approval allots the Staff ID. New staff accounts created above are verified immediately.

### Role check routes
- `GET /api/rbac/user|admin|technician|manager` — returns `200` only when the JWT role matches, otherwise `403`.

### `POST /api/auth/login`
- **Access:** Public
- **Body:**
  ```json
  {
    "email": "ali@example.com",
    "password": "Password123!"
  }
  ```
- **Response (`200`):**
  ```json
  {
    "success": true,
    "message": "Login successful.",
    "token": "<JWT_TOKEN>",
    "user": {
      "_id": "6751a0000000000000000001",
      "fullName": "Ali Ahmed",
      "email": "ali@example.com",
      "role": "user",
      "department": "Computer Science & Engineering"
    }
  }
  ```

### `POST /api/auth/google`
- **Access:** Public
- **Body:** `{ "credential": "<Google ID token>", "portal": "user" }` (`portal` optional)
- The ID token is verified server-side with Google's `tokeninfo` endpoint (audience must equal `GOOGLE_CLIENT_ID`, issuer/expiry/verified-email checked).
- Existing email → signed in with that account's real role. New email → a student/user account is created (role `user` only — never technician/manager/admin). If `portal` is sent, the account role must match it (`403` otherwise; a new Google account on a staff/admin portal is refused, not created).
- **Response (`200`):** same shape as login — `{ "success": true, "message": "Login successful.", "token": "<JWT_TOKEN>", "user": { ...safeUser }, "isNewUser": false }`
- **Errors:** `400` missing credential, `401` token could not be verified, `403` portal mismatch / deactivated account, `503` when `GOOGLE_CLIENT_ID` is not configured.

### `GET /api/auth/me`
- **Access:** Authenticated (`user`, `admin`, `technician`, `manager`)
- **Headers:** `Authorization: Bearer <JWT_TOKEN>`
- **Response (`200`):** `{ "success": true, "user": { ...safeUser } }`

### `PATCH /api/auth/me`
- **Access:** Authenticated (`user`, `admin`, `technician`, `manager`)
- **Headers:** `Authorization: Bearer <JWT_TOKEN>`
- **Body (any subset):** `{ "fullName": "Ali Ahmed", "phone": "03001234567", "department": "Computer Science & IT" }` — role, email, password and IDs in the body are ignored.
- **Validation:** `fullName` 2–100 chars, `phone` 7–15 digits when present, `department` max 120 chars; `400` when nothing updatable is sent.
- **Response (`200`):** `{ "success": true, "user": { ...safeUser } }`

### `POST /api/auth/change-password`
- **Access:** Authenticated (`user`, `admin`, `technician`, `manager`)
- **Headers:** `Authorization: Bearer <JWT_TOKEN>`
- **Body:**
  ```json
  {
    "currentPassword": "OldPassword123!",
    "newPassword": "NewPassword123!"
  }
  ```
- **Validation:** current password must match (`401` otherwise); new password 8–128 chars and different from the current one (`400` otherwise).
- **Response (`200`):** `{ "success": true, "message": "Password changed successfully." }`

### `POST /api/auth/forgot-password`
- **Access:** Public (requires `EMAIL_USER` and `EMAIL_APP_PASSWORD` configured)
- **Body:**
  ```json
  {
    "email": "ali@example.com"
  }
  ```
- **Response (`200`):** Identical message whether email exists or not:
  ```json
  {
    "success": true,
    "message": "If an account with that email exists, password reset instructions have been processed."
  }
  ```

### `POST /api/auth/reset-password`
- **Access:** Public (with valid 15-minute reset token)
- **Body:**
  ```json
  {
    "token": "<RESET_TOKEN_FROM_EMAIL>",
    "password": "NewPassword123!"
  }
  ```
- **Response (`200`):**
  ```json
  {
    "success": true,
    "message": "Password has been reset successfully. You may now log in with your new password."
  }
  ```

---

## 3. RBAC Verification Routes (`/api/rbac`)

| Method | Path | Required Role |
| :--- | :--- | :--- |
| `GET` | `/api/rbac/user` | `user` |
| `GET` | `/api/rbac/admin` | `admin` |
| `GET` | `/api/rbac/technician` | `technician` |
| `GET` | `/api/rbac/manager` | `manager` |

- **Response (`200`):** `{ "success": true, "message": "Access granted for <role> role.", "requiredRole": "<role>", "user": { ...safeUser } }`

---

## 4. Complaints & Technician Assignment (`/api/complaints`)

### `POST /api/complaints`
- **Required Role:** `user`
- **Body:**
  ```json
  {
    "title": "Broken ceiling fan in Lab 204",
    "description": "The main overhead fan near the projector is making loud grinding noises.",
    "category": "Electrical & Power",
    "location": "Engineering Block B, Room 204",
    "priority": "high"
  }
  ```
- **Notes:** `priority` is optional (`low`, `medium`, `high`, `urgent`; defaults to `medium`). `createdBy` is bound to `req.user._id` and `status` defaults to `pending`.
- **Response (`201`):** `{ "success": true, "message": "Complaint submitted successfully.", "complaint": { ... } }`

### `GET /api/complaints/my`
- **Required Role:** `user`
- **Query Params (optional):** `status`, `priority`, `category`, `search`
- **Response (`200`):** `{ "success": true, "count": 1, "complaints": [ ... ] }`

### `GET /api/complaints/technicians`
- **Required Role:** `admin`
- **Response (`200`):** `{ "success": true, "count": 2, "technicians": [ { "_id": "...", "fullName": "...", "email": "...", "role": "technician", "department": "..." } ] }`

### `GET /api/complaints`
- **Required Role:** `admin`, `manager`
- **Query Params (optional):** `status`, `priority`, `category`, `search`
- **Response (`200`):** `{ "success": true, "count": 5, "complaints": [ ... ] }`

### `GET /api/complaints/:id`
- **Required Role:** `admin`, `manager`, `user` (owner only), `technician` (assigned only)
- **Response (`200`):** `{ "success": true, "complaint": { ... } }`

### `PATCH /api/complaints/:id`
- **Required Role:** `admin`
- **Body (any subset):**
  ```json
  {
    "status": "approved",
    "priority": "urgent",
    "assignedTechnician": "6751a0000000000000000005"
  }
  ```
- **Response (`200`):** `{ "success": true, "message": "Complaint updated successfully.", "complaint": { ... } }`

### `PATCH /api/complaints/:id/reopen`
- **Required Role:** `user` (only the complaint's owner)
- **Body:** `{ "reason": "The leak started again." }` (optional)
- **Rules:** only `resolved` or `rejected` complaints can be reopened (`400` otherwise); the complaint returns to `pending` with no technician assigned, and admins are notified.
- **Response (`200`):** `{ "success": true, "message": "Complaint reopened successfully. It is pending review again.", "complaint": { ... } }`

### `PATCH /api/complaints/:id/assign`
- **Required Role:** `admin`
- **Body:** `{ "technicianId": "6751a0000000000000000005" }` *(or `{ "technicianId": null }` to unassign)*
- **Response (`200`):** `{ "success": true, "message": "Technician assigned successfully.", "complaint": { ... } }`

### `DELETE /api/complaints/:id/assign`
- **Required Role:** `admin`
- **Response (`200`):** `{ "success": true, "message": "Technician assignment removed successfully.", "complaint": { ... } }`

### `DELETE /api/complaints/:id`
- **Required Role:** `admin`
- **Response (`200`):** `{ "success": true, "message": "Complaint deleted successfully." }`

---

## 5. Technician Tasks (`/api/tasks`)

### `GET /api/tasks/my`
- **Required Role:** `technician`
- **Query Params (optional):** `status`, `priority`, `category`, `search`
- **Response (`200`):** `{ "success": true, "count": 2, "tasks": [ ... ] }`

### `GET /api/tasks/:id`
- **Required Role:** `technician` (assigned to `req.user._id` only)
- **Response (`200`):** `{ "success": true, "task": { ... } }`

### `PATCH /api/tasks/:id/status`
- **Required Role:** `technician` (assigned to `req.user._id` only)
- **Allowed Transitions:** `assigned` -> `in-progress`, `in-progress` -> `resolved`, `in-progress` -> `assigned`
- **Body:**
  ```json
  {
    "status": "in-progress"
  }
  ```
- **Response (`200`):** `{ "success": true, "message": "Task status updated successfully.", "task": { ... } }`

---

## 6. Feedback (`/api/feedback`)

### `POST /api/feedback`
- **Required Role:** `user` (complaint owner only; complaint must have `status: "resolved"`; one feedback per complaint)
- **Body:**
  ```json
  {
    "complaint": "6751a000000000000000000a",
    "rating": 5,
    "comments": "Fast and clean repair work."
  }
  ```
- **Response (`201`):** `{ "success": true, "message": "Feedback submitted successfully.", "feedback": { ... } }`

### `GET /api/feedback/my`
- **Required Role:** `user`
- **Query Params (optional):** `rating` (`1`–`5`), `page`, `limit`
- **Response (`200`):** `{ "success": true, "count": 1, "total": 1, "page": 1, "totalPages": 1, "feedback": [ ... ] }`

### `GET /api/feedback`
- **Required Role:** `admin`, `manager`
- **Query Params (optional):** `rating` (`1`–`5`), `complaint` (UUID), `page`, `limit`
- **Response (`200`):** `{ "success": true, "count": 10, "total": 10, "page": 1, "totalPages": 1, "feedback": [ ... ] }`

### `GET /api/feedback/:id`
- **Required Role:** `admin`, `manager`, `user` (owner only)
- **Response (`200`):** `{ "success": true, "feedback": { ... } }`

---

## 7. Notifications (`/api/notifications`)

### `GET /api/notifications/my`
- **Required Role:** Any authenticated role (`protect`)
- **Query Params (optional):** `isRead` (`"true"` or `"false"`), `page`, `limit`
- **Response (`200`):**
  ```json
  {
    "success": true,
    "count": 2,
    "total": 2,
    "unreadCount": 1,
    "page": 1,
    "totalPages": 1,
    "notifications": [ ... ]
  }
  ```

### `PATCH /api/notifications/read-all`
- **Required Role:** Any authenticated role (`protect`)
- **Response (`200`):** `{ "success": true, "message": "All notifications marked as read.", "modifiedCount": 1 }`

### `PATCH /api/notifications/:id/read`
- **Required Role:** Any authenticated role (`protect`, recipient only)
- **Response (`200`):** `{ "success": true, "message": "Notification marked as read.", "notification": { ... } }`

### `DELETE /api/notifications/:id`
- **Required Role:** Any authenticated role (`protect`, recipient only)
- **Response (`200`):** `{ "success": true, "message": "Notification deleted successfully." }`

---

## 8. Reports & Analytics (`/api/reports`)

### `GET /api/reports/overview`
- **Required Role:** `admin`, `manager`
- **Response (`200`):**
  ```json
  {
    "success": true,
    "overview": {
      "totalComplaints": 16,
      "pendingComplaints": 3,
      "approvedComplaints": 2,
      "assignedComplaints": 4,
      "inProgressComplaints": 1,
      "resolvedComplaints": 5,
      "rejectedComplaints": 1,
      "totalUsers": 17,
      "totalTechnicians": 3,
      "totalFeedback": 4,
      "averageFeedbackRating": 4.25,
      "averageResolutionTimeHours": 5.5
    }
  }
  ```

### `GET /api/reports/complaints`
- **Required Role:** `admin`, `manager`
- **Query Params (optional):** `startDate`, `endDate` (ISO date or `YYYY-MM-DD`)
- **Response (`200`):**
  ```json
  {
    "success": true,
    "filters": {
      "startDate": "2026-11-01T00:00:00.000Z",
      "endDate": "2026-12-31T23:59:59.999Z"
    },
    "report": {
      "byStatus": { "pending": 2, "approved": 0, "assigned": 0, "in-progress": 0, "resolved": 3, "rejected": 0 },
      "byCategory": [ { "category": "Electrical", "count": 3 } ],
      "byPriority": { "low": 1, "medium": 0, "high": 4, "urgent": 0 },
      "monthly": [ { "year": 2026, "month": 12, "label": "2026-12", "count": 5 } ]
    }
  }
  ```

### `GET /api/reports/technicians`
- **Required Role:** `admin`, `manager`
- **Response (`200`):**
  ```json
  {
    "success": true,
    "summary": {
      "totalTechnicians": 2,
      "totalAssignedComplaints": 5,
      "totalInProgressComplaints": 2,
      "totalResolvedComplaints": 2
    },
    "technicians": [
      {
        "_id": "6751a0000000000000000005",
        "fullName": "Tech One",
        "department": "Electrical",
        "totalAssigned": 5,
        "assignedCount": 1,
        "inProgressCount": 2,
        "resolvedCount": 2,
        "activeWorkload": 3
      }
    ]
  }
  ```
