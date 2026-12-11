# FixIt backend tests

## How to run

```bash
# From the project root. Uses a throwaway test database — never production.
TEST_DATABASE_URL=postgresql://fixit_user:<password>@localhost:5432/fixit_test npm test
```

If `TEST_DATABASE_URL` (or `DATABASE_URL`) is not set, the database tests are
skipped and only the pure unit tests run.

## Files

| File | What it tests | Needs Postgres? |
| --- | --- | --- |
| `models.test.js` | Validation, row mappers, reset-token helper, UUID helper | No |
| `db.test.js` | Schema creation, unique / check / foreign-key constraints | Yes |
| `api.test.js` | Full HTTP flow: health, auth, complaints, tasks, feedback, notifications, reports, RBAC | Yes |

The tests create their own tables (they drop and re-create the schema in the
test database on every run), so the test database must exist first:

```sql
CREATE DATABASE fixit_test;
```
