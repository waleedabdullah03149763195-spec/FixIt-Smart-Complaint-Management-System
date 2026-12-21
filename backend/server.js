import 'dotenv/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import cors from 'cors'
import express from 'express'
import { connectDB } from './config/db.js'
import { errorHandler, notFound } from './middleware/errorHandler.js'
import authRoutes from './routes/authRoutes.js'
import complaintRoutes from './routes/complaintRoutes.js'
import contactRoutes from './routes/contactRoutes.js'
import feedbackRoutes from './routes/feedbackRoutes.js'
import healthRoutes from './routes/healthRoutes.js'
import notificationRoutes from './routes/notificationRoutes.js'
import rbacRoutes from './routes/rbacRoutes.js'
import reportRoutes from './routes/reportRoutes.js'
import settingsRoutes from './routes/settingsRoutes.js'
import taskRoutes from './routes/taskRoutes.js'
import managerRoutes from './routes/managerRoutes.js'

export function createApp() {
  const app = express()

  app.disable('x-powered-by')
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    next()
  })

  // Allow configured Vite frontend origin(s)
  const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)

  app.use(
    cors((req, callback) => {
      const origin = req.headers.origin
      // Allow requests with no Origin header (e.g. curl, server probes),
      // whitelisted frontends, and same-origin calls — when the frontend
      // and API share one domain (Vercel deployment) the browser still
      // sends an Origin header, and it must not be blocked.
      let sameOrigin = false
      if (origin) {
        try {
          sameOrigin = new URL(origin).host === req.headers.host
        } catch {
          sameOrigin = false
        }
      }
      if (!origin || sameOrigin || allowedOrigins.includes(origin)) {
        callback(null, {
          credentials: true,
          methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
          allowedHeaders: ['Content-Type', 'Authorization'],
        })
        return
      }
      const corsError = new Error(`CORS policy blocked origin: ${origin}`)
      corsError.statusCode = 403
      corsError.isOperational = true
      callback(corsError)
    })
  )

  app.use(express.json({ limit: '6mb' }))
  app.use(express.urlencoded({ extended: true }))

  // API Routes
  app.use('/api/health', healthRoutes)
  app.use('/api/auth', authRoutes)
  app.use('/api/complaints', complaintRoutes)
  app.use('/api/feedback', feedbackRoutes)
  app.use('/api/notifications', notificationRoutes)
  app.use('/api/reports', reportRoutes)
  app.use('/api/tasks', taskRoutes)
  app.use('/api/rbac', rbacRoutes)
  app.use('/api/settings', settingsRoutes)
  app.use('/api/contact', contactRoutes)
  app.use('/api/manager', managerRoutes)

  // Error Handling Middleware
  app.use(notFound)
  app.use(errorHandler)

  return app
}

export const app = createApp()

export async function startServer() {
  const PORT = Number(process.env.PORT) || 5000
  const dbResult = await connectDB()

  if (dbResult.connected) {
    console.log(
      `[FixIt DB] Connected to PostgreSQL (${dbResult.database}) at ${dbResult.host}`
    )
  } else {
    console.warn(`[FixIt DB] Not connected: ${dbResult.error}`)
  }

  const server = app.listen(PORT, () => {
    console.log(
      `[FixIt API] Server listening on http://localhost:${PORT} (${process.env.NODE_ENV || 'development'})`
    )
  })

  server.on('error', (err) => {
    console.error(`[FixIt API] Failed to start server: ${err.message}`)
    process.exit(1)
  })

  process.on('unhandledRejection', (reason) => {
    const message = reason instanceof Error ? reason.message : 'Unknown rejection'
    console.error(`[FixIt API] Unhandled promise rejection: ${message}`)
  })

  return server
}

const isMainModule = (() => {
  if (!process.argv[1]) return false
  const entryPath = path.resolve(process.argv[1])
  const currentPath = path.resolve(fileURLToPath(import.meta.url))
  return process.platform === 'win32'
    ? entryPath.toLowerCase() === currentPath.toLowerCase()
    : entryPath === currentPath
})()

if (isMainModule) {
  startServer()
}
