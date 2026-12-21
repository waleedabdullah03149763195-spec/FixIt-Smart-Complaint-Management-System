import { useState } from 'react'
import { AlertCircle, CheckCircle2, Send } from 'lucide-react'
import { emailError, nameError } from '../utils/validation'
import { submitContactMessage } from '../services/contactService'

const initialValues = {
  fullName: '',
  email: '',
  subject: '',
  message: '',
}

function ContactForm() {
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState({})
  const [success, setSuccess] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleChange = (event) => {
    const { name, value } = event.target
    setValues((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({ ...prev, [name]: '' }))
    setSuccess(false)
    setSubmitError('')
  }

  const validate = () => {
    const nextErrors = {}

    if (nameError(values.fullName)) nextErrors.fullName = nameError(values.fullName)

    if (emailError(values.email)) nextErrors.email = emailError(values.email)

    if (values.subject.trim().length < 3) {
      nextErrors.subject = 'Enter a complete subject (at least 3 characters).'
    } else if (values.subject.trim().length > 150) {
      nextErrors.subject = 'Subject cannot exceed 150 characters.'
    }

    if (values.message.trim().length < 10) {
      nextErrors.message = 'Message is too short — write at least 10 characters.'
    } else if (values.message.trim().length > 2000) {
      nextErrors.message = 'Message cannot exceed 2000 characters.'
    }

    return nextErrors
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (isSubmitting) return
    const nextErrors = validate()

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      setSuccess(false)
      return
    }

    setErrors({})
    setSubmitError('')
    setIsSubmitting(true)
    try {
      // Real API call (POST /api/contact) — success is shown only after
      // the server confirms the message was stored (201).
      await submitContactMessage({
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        subject: values.subject.trim(),
        message: values.message.trim(),
      })
      setValues(initialValues)
      setSuccess(true)
    } catch (err) {
      setSuccess(false)
      setSubmitError(
        err.message || 'Your message could not be sent. Please try again.'
      )
      if (err.errors && typeof err.errors === 'object') {
        setErrors(err.errors)
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="section contact-form-section">
      <div className="container contact-form-layout">
        <div className="contact-form-intro">
          <p className="section-eyebrow">Send a Message</p>
          <h2 className="section-title">Tell us how we can help</h2>
          <p className="section-subtitle">
            Fill out the form below and press Submit Message. Your message
            is stored securely and reviewed by our admin team.
          </p>
        </div>

        <form className="contact-form" onSubmit={handleSubmit} noValidate>
          {success && (
            <div className="contact-form__success" role="status">
              <CheckCircle2 size={20} />
              <div>
                <strong>Message sent</strong>
                <p>
                  Thank you — your message has been received and stored.
                  Our admin team will review it.
                </p>
              </div>
            </div>
          )}

          {submitError && (
            <div
              className="contact-form__success"
              role="alert"
              style={{
                background: '#fef2f2',
                borderColor: '#fecaca',
                color: '#b91c1c',
              }}
            >
              <AlertCircle size={20} />
              <div>
                <strong>Message not sent</strong>
                <p>{submitError}</p>
              </div>
            </div>
          )}

          <div className="form-field">
            <label htmlFor="fullName">Full Name</label>
            <input
              id="fullName"
              name="fullName"
              type="text"
              placeholder="Enter your full name"
              value={values.fullName}
              onChange={handleChange}
              aria-invalid={Boolean(errors.fullName)}
              aria-describedby={errors.fullName ? 'fullName-error' : undefined}
            />
            {errors.fullName && (
              <p id="fullName-error" className="form-error">
                {errors.fullName}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="email">Email Address</label>
            <input
              id="email"
              name="email"
              type="email"
              placeholder="Enter your email address"
              value={values.email}
              onChange={handleChange}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'email-error' : undefined}
            />
            {errors.email && (
              <p id="email-error" className="form-error">
                {errors.email}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="subject">Subject</label>
            <input
              id="subject"
              name="subject"
              type="text"
              placeholder="What is this about?"
              value={values.subject}
              onChange={handleChange}
              aria-invalid={Boolean(errors.subject)}
              aria-describedby={errors.subject ? 'subject-error' : undefined}
            />
            {errors.subject && (
              <p id="subject-error" className="form-error">
                {errors.subject}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="message">Message</label>
            <textarea
              id="message"
              name="message"
              rows="5"
              placeholder="Write your message here..."
              value={values.message}
              onChange={handleChange}
              aria-invalid={Boolean(errors.message)}
              aria-describedby={errors.message ? 'message-error' : undefined}
            />
            {errors.message && (
              <p id="message-error" className="form-error">
                {errors.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg contact-form__submit"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Sending...' : 'Submit Message'}
            <Send size={18} />
          </button>
        </form>
      </div>
    </section>
  )
}

export default ContactForm
