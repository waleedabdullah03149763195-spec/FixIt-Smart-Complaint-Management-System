import nodemailer from 'nodemailer'
import { createHttpError } from '../middleware/errorHandler.js'

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Returns the primary frontend base URL from CLIENT_URL without trailing slashes.
 */
export function getClientBaseUrl() {
  const isProduction =
    process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL)
  const fallback = isProduction
    ? 'https://fixit-waleed-vercelapp.vercel.app'
    : 'http://localhost:5173'
  const configured = (process.env.CLIENT_URL || fallback)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)[0]

  return (configured || fallback).replace(/\/+$/, '')
}

export function ensureEmailServiceConfigured() {
  const emailUser = process.env.EMAIL_USER?.trim()
  // Google shows app passwords as "xxxx xxxx xxxx xxxx"; strip all whitespace
  // so pasting it with spaces still authenticates.
  const emailAppPassword = process.env.EMAIL_APP_PASSWORD?.replace(/\s+/g, '')

  if (
    !emailUser ||
    !emailAppPassword ||
    emailUser.includes('<YOUR_') ||
    emailAppPassword.includes('<YOUR_')
  ) {
    throw createHttpError(
      500,
      'Email delivery service is not configured on the server.'
    )
  }

  return { emailUser, emailAppPassword }
}

function createGmailTransporter() {
  const { emailUser, emailAppPassword } = ensureEmailServiceConfigured()

  return {
    emailUser,
    transporter: nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: emailUser,
        pass: emailAppPassword,
      },
    }),
  }
}

/**
 * Sends a password reset link via Gmail SMTP without logging tokens or credentials.
 */
export async function sendPasswordResetEmail({ to, fullName, resetUrl }) {
  const { emailUser, transporter } = createGmailTransporter()
  const safeName = escapeHtml(fullName || 'FixIt User')
  const safeUrl = escapeHtml(resetUrl)

  const text = [
    `Hello ${fullName || 'FixIt User'},`,
    '',
    'We received a request to reset the password for your FixIt account.',
    'Open the link below to set a new password (valid for 15 minutes):',
    resetUrl,
    '',
    'If you did not request a password reset, you can safely ignore this email.',
    '',
    '- FixIt Smart Maintenance Team',
  ].join('\n')

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #1e293b; background: #f8fafc;">
      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 32px;">
        <h2 style="margin: 0 0 12px; color: #0f172a; font-size: 20px;">FixIt Password Reset</h2>
        <p style="margin: 0 0 16px; line-height: 1.6; font-size: 15px;">
          Hello ${safeName},
        </p>
        <p style="margin: 0 0 24px; line-height: 1.6; font-size: 15px;">
          We received a request to reset your FixIt account password. Click the button below to choose a new password. This link expires in <strong>15 minutes</strong>.
        </p>
        <p style="margin: 0 0 24px;">
          <a href="${safeUrl}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; font-weight: 600; padding: 12px 24px; border-radius: 10px; font-size: 15px;">
            Reset Password
          </a>
        </p>
        <p style="margin: 0 0 8px; font-size: 13px; color: #64748b;">
          If the button does not work, copy and paste this link into your browser:
        </p>
        <p style="margin: 0 0 24px; font-size: 13px; word-break: break-all; color: #2563eb;">
          ${safeUrl}
        </p>
        <p style="margin: 0; font-size: 13px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 16px;">
          If you did not request this password reset, you can safely ignore this email.
        </p>
      </div>
    </div>
  `

  await transporter.sendMail({
    from: `"FixIt Support" <${emailUser}>`,
    to,
    subject: 'FixIt - Password Reset Instructions',
    text,
    html,
  })
}
