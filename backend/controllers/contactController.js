import {
  createContactMessage,
  findContactMessages,
} from '../models/ContactMessage.js'
import { createHttpError } from '../middleware/errorHandler.js'
import { emailError, nameError } from '../utils/validation.js'

/**
 * POST /api/contact
 * Public Contact page form. The message is stored and the admin reads
 * it on the System Settings page (GET /api/contact).
 */
export async function submitContactMessage(req, res, next) {
  try {
    const payload =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}
    const fullName = typeof payload.fullName === 'string' ? payload.fullName.trim() : ''
    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : ''
    const subject = typeof payload.subject === 'string' ? payload.subject.trim() : ''
    const message = typeof payload.message === 'string' ? payload.message.trim() : ''

    const errors = {}
    if (nameError(fullName)) errors.fullName = nameError(fullName)
    if (emailError(email)) errors.email = emailError(email)
    if (subject.length < 3) {
      errors.subject = 'Enter a complete subject (at least 3 characters).'
    } else if (subject.length > 150) {
      errors.subject = 'Subject cannot exceed 150 characters.'
    }
    if (message.length < 10) {
      errors.message = 'Message is too short — write at least 10 characters.'
    } else if (message.length > 2000) {
      errors.message = 'Message cannot exceed 2000 characters.'
    }
    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Validation failed.', errors))
    }

    const contactMessage = await createContactMessage({ fullName, email, subject, message })
    return res.status(201).json({
      success: true,
      message: 'Your message has been received. Our admin team will review it.',
      contactMessage,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * GET /api/contact
 * Latest 100 contact messages (admin only).
 */
export async function getContactMessages(_req, res, next) {
  try {
    const messages = await findContactMessages(100)
    return res.status(200).json({ success: true, count: messages.length, messages })
  } catch (error) {
    return next(error)
  }
}
