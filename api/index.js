// Vercel serverless entry: the whole Express API runs as one function.
// Locally / on a normal server, backend/server.js is used instead.
import { app } from '../backend/server.js'

export default app
