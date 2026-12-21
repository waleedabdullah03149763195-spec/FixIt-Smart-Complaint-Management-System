-- FixIt — PostgreSQL schema
-- Run with:  psql "$DATABASE_URL" -f backend/db/schema.sql
-- Or from pgAdmin: open this file in the Query Tool and press Execute.
-- Safe to run more than once (CREATE ... IF NOT EXISTS).

-- ---------------------------------------------------------------------------
-- Enums (these replace the Mongoose `enum` lists)
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('user', 'admin', 'technician', 'manager');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE complaint_priority AS ENUM ('low', 'medium', 'high', 'urgent');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE complaint_status AS ENUM
    ('pending', 'approved', 'assigned', 'in-progress', 'resolved', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE notification_type AS ENUM
    ('complaint_submitted', 'complaint_assigned', 'status_updated', 'feedback_received');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Keep updated_at fresh on every UPDATE (Mongoose `timestamps: true` did this).
CREATE OR REPLACE FUNCTION fixit_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------------
-- users  (was Mongo collection: users)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name             VARCHAR(100) NOT NULL CHECK (char_length(full_name) >= 2),
  email                 VARCHAR(254) NOT NULL UNIQUE
                        CHECK (email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  password_hash         VARCHAR(128) NOT NULL CHECK (char_length(password_hash) >= 8),
  role                  user_role NOT NULL DEFAULT 'user',
  -- Student ID — only for role = 'user'. Public registration requires it.
  student_staff_id      VARCHAR(50) UNIQUE,          -- NULLs do not clash in Postgres
  -- Staff ID — only for technician / manager (Technician ID / Employee ID).
  -- Technicians and managers never have a Student ID; their accounts are
  -- created by an admin, never by public registration.
  staff_id              VARCHAR(50) UNIQUE,          -- NULLs do not clash in Postgres
  -- Admin verification: staff accounts (technician / manager) are created
  -- by an admin and are verified by that admin at creation time.
  is_verified           BOOLEAN NOT NULL DEFAULT FALSE,
  created_by_admin      BOOLEAN NOT NULL DEFAULT FALSE,
  department            VARCHAR(120) NOT NULL DEFAULT '',
  phone                 VARCHAR(30),
  reset_password_token  VARCHAR(64),                 -- SHA-256 hex of the raw token
  reset_password_expires TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Migration-safe: databases created before this change get the new columns
-- when schema.sql is run again (ALTER ... ADD COLUMN IF NOT EXISTS).
ALTER TABLE users ADD COLUMN IF NOT EXISTS staff_id VARCHAR(50) UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS created_by_admin BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS settings JSONB NOT NULL DEFAULT '{}'::jsonb;
-- Manager team: a technician belongs to one manager (users.manager_id).
ALTER TABLE users ADD COLUMN IF NOT EXISTS manager_id UUID REFERENCES users (id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_users_manager_id ON users (manager_id);
CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_staff_id ON users (staff_id);
DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION fixit_set_updated_at();

-- ---------------------------------------------------------------------------
-- complaints  (was Mongo collection: complaints)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaints (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title               VARCHAR(150) NOT NULL
                      CHECK (char_length(title) >= 3),
  description         TEXT NOT NULL
                      CHECK (char_length(description) >= 10 AND char_length(description) <= 2000),
  category            VARCHAR(100) NOT NULL CHECK (char_length(category) >= 2),
  location            VARCHAR(200) NOT NULL CHECK (char_length(location) >= 2),
  priority            complaint_priority NOT NULL DEFAULT 'medium',
  status              complaint_status NOT NULL DEFAULT 'pending',
  created_by          UUID NOT NULL REFERENCES users (id),
  assigned_technician UUID REFERENCES users (id),
  attachments         JSONB NOT NULL DEFAULT '[]'::jsonb,
  reporter_phone      VARCHAR(30),
  admin_remarks       JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS reporter_phone VARCHAR(30);
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS admin_remarks JSONB NOT NULL DEFAULT '[]'::jsonb;
CREATE INDEX IF NOT EXISTS idx_complaints_created_by_created_at
  ON complaints (created_by, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaints_status_priority
  ON complaints (status, priority);
CREATE INDEX IF NOT EXISTS idx_complaints_assigned_technician
  ON complaints (assigned_technician);
DROP TRIGGER IF EXISTS trg_complaints_updated_at ON complaints;
CREATE TRIGGER trg_complaints_updated_at
  BEFORE UPDATE ON complaints
  FOR EACH ROW EXECUTE FUNCTION fixit_set_updated_at();

-- ---------------------------------------------------------------------------
-- feedback  (was Mongo collection: feedback)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS feedback (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES complaints (id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES users (id),
  rating       SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comments     TEXT NOT NULL DEFAULT '' CHECK (char_length(comments) <= 1000),
  suggestion   TEXT NOT NULL DEFAULT '' CHECK (char_length(suggestion) <= 1000),
  admin_note   TEXT NOT NULL DEFAULT '' CHECK (char_length(admin_note) <= 1000),
  reviewed     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (complaint_id, user_id)   -- one feedback per user per complaint
);
CREATE INDEX IF NOT EXISTS idx_feedback_user_created_at
  ON feedback (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_complaint
  ON feedback (complaint_id);
DROP TRIGGER IF EXISTS trg_feedback_updated_at ON feedback;
CREATE TRIGGER trg_feedback_updated_at
  BEFORE UPDATE ON feedback
  FOR EACH ROW EXECUTE FUNCTION fixit_set_updated_at();

ALTER TABLE feedback ADD COLUMN IF NOT EXISTS admin_note TEXT NOT NULL DEFAULT '' CHECK (char_length(admin_note) <= 1000);
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS reviewed BOOLEAN NOT NULL DEFAULT FALSE;

-- ---------------------------------------------------------------------------
-- system_settings  (single-row table: the admin System Settings page)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_settings (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  settings   JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- contact_messages  (public Contact page form submissions)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS contact_messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name  VARCHAR(100) NOT NULL CHECK (char_length(full_name) >= 2),
  email      VARCHAR(254) NOT NULL
             CHECK (email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  subject    VARCHAR(150) NOT NULL CHECK (char_length(subject) >= 3),
  message    TEXT NOT NULL CHECK (char_length(message) >= 10 AND char_length(message) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_contact_messages_created_at
  ON contact_messages (created_at DESC);

-- ---------------------------------------------------------------------------
-- notifications  (was Mongo collection: notifications)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id         UUID NOT NULL REFERENCES users (id),
  type                 notification_type NOT NULL,
  title                VARCHAR(160) NOT NULL CHECK (char_length(title) >= 2),
  message              VARCHAR(500) NOT NULL CHECK (char_length(message) >= 2),
  related_complaint_id UUID REFERENCES complaints (id) ON DELETE SET NULL,
  is_read              BOOLEAN NOT NULL DEFAULT FALSE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created_at
  ON notifications (recipient_id, created_at DESC);
CREATE TABLE IF NOT EXISTS assignment_history (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id  UUID NOT NULL REFERENCES complaints (id) ON DELETE CASCADE,
  technician_id UUID REFERENCES users (id) ON DELETE SET NULL,
  assigned_by   UUID REFERENCES users (id) ON DELETE SET NULL,
  action        VARCHAR(20) NOT NULL CHECK (action IN ('assigned','reassigned','unassigned')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_assignment_history_complaint ON assignment_history (complaint_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_assignment_history_assigned_by ON assignment_history (assigned_by, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_read_created_at
  ON notifications (recipient_id, is_read, created_at DESC);
DROP TRIGGER IF EXISTS trg_notifications_updated_at ON notifications;
CREATE TRIGGER trg_notifications_updated_at
  BEFORE UPDATE ON notifications
  FOR EACH ROW EXECUTE FUNCTION fixit_set_updated_at();
