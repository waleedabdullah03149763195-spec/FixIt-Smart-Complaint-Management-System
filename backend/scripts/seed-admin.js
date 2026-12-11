import 'dotenv/config'
import { pool } from '../config/db.js'
import { createUser, findUserByEmail, findUsersByRole } from '../models/User.js'

// Creates the ONE first admin account for FixIt.
//
// The admin's email and password are NEVER hardcoded here — they come from
// environment variables, so the real admin is whoever the project owner
// chooses. Set them in .env (see .env.example):
//
//   ADMIN_EMAIL=you@example.com
//   ADMIN_PASSWORD=a-long-random-password
//   ADMIN_FULL_NAME=Your Name          (optional)
//
// Then run:  npm run seed:admin
//
// Only an admin can open the admin portal, and only an admin can create
// technician and manager accounts (POST /api/rbac/users). Public
// registration can never create an admin.

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD
  const fullName = process.env.ADMIN_FULL_NAME?.trim() || 'FixIt Administrator'

  if (!email || !password) {
    console.error(
      '[FixIt Seed] ADMIN_EMAIL and ADMIN_PASSWORD must both be set in .env.\n' +
        '  Example:\n' +
        '    ADMIN_EMAIL=you@example.com\n' +
        '    ADMIN_PASSWORD=choose-a-long-random-password\n' +
        '  Then run: npm run seed:admin'
    )
    process.exitCode = 1
    return
  }

  if (password.length < 8) {
    console.error('[FixIt Seed] ADMIN_PASSWORD must be at least 8 characters long.')
    process.exitCode = 1
    return
  }

  if (await findUserByEmail(email)) {
    console.log(`[FixIt Seed] An account with ${email} already exists. Nothing to do.`)
    return
  }

  const existingAdmins = await findUsersByRole('admin')
  if (existingAdmins.length > 0) {
    console.log(
      `[FixIt Seed] An admin already exists (${existingAdmins.length} admin account(s)). ` +
        'Use the admin portal to manage accounts instead of creating another admin.'
    )
    return
  }

  const admin = await createUser({
    fullName,
    email,
    password,
    role: 'admin',
    isVerified: true,
    createdByAdmin: true,
    department: 'Campus Administration',
  })

  console.log(
    `[FixIt Seed] Admin created: ${admin.fullName} <${admin.email}> (role: admin, verified).`
  )
  console.log('[FixIt Seed] You can now sign in at the Admin portal with this email and password.')
}

try {
  await main()
} catch (error) {
  console.error(`[FixIt Seed] Failed: ${error.message}`)
  process.exitCode = 1
} finally {
  await pool.end()
}
