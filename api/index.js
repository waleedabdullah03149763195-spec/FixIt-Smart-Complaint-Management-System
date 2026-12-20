// Vercel serverless entry: the whole Express API runs as one function.
// Locally / on a normal server, backend/server.js is used instead.
import { app } from '../backend/server.js'
import { ensureMigrations } from '../backend/config/db.js'

// Serverless never calls startServer/connectDB, so run the column
// migrations here once per instance before handling requests.
export default async function handler(req, res) {
  await ensureMigrations()
  return app(req, res)
}
