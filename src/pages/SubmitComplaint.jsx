import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Loader2,
  ImagePlus,
  PlusCircle,
  Send,
  X,
  Wrench,
} from 'lucide-react'
import { createComplaint } from '../services/complaintService'
import { getStoredUser } from '../services/apiClient'
import { phoneError } from '../utils/validation'
import './SubmitComplaint.css'

const CATEGORIES = [
  'Electrical & Power (Lighting, sockets, breakers)',
  'Plumbing & Water (Leaks, drainage, faucets)',
  'HVAC & Air Conditioning (Cooling, filters, thermostats)',
  'Furniture & Carpentry (Chairs, desks, doors, locks)',
  'IT & Audio-Visual (Projectors, Wi-Fi, audio systems)',
  'Civil & Structural (Walls, floor tiles, windows)',
  'Elevators & Campus Mobility',
  'Sanitation & Waste Management',
  'Other Campus Facilities',
]

const PRIORITIES = [
  {
    level: 'Low',
    color: '#10b981',
    desc: 'Minor defect, routine repair (within 3-5 days)',
  },
  {
    level: 'Medium',
    color: '#f59e0b',
    desc: 'Standard maintenance, affects work (within 24-48 hrs)',
  },
  {
    level: 'High',
    color: '#f43f5e',
    desc: 'Severe breakdown, high urgency (within 24 hrs)',
  },
  {
    level: 'Urgent',
    color: '#ef4444',
    desc: 'Safety hazard or emergency (immediate dispatch)',
  },
]

function initialForm() {
  // Pre-fill the building from the account's saved default (Settings page).
  const storedUser = getStoredUser()
  const defaultBuilding = storedUser?.settings?.defaultBuilding || ''
  return {
    title: '',
    category: '',
    building: defaultBuilding,
    room: '',
    priority: 'Medium',
    phone: storedUser?.phone || '',
    description: '',
  }
}

const MAX_DESC_CHARS = 600
const MAX_PHOTOS = 3

// Order fields appear on the form, so the banner list and the
// auto-scroll target follow the visual order.
const FIELD_ORDER = [
  'title',
  'category',
  'building',
  'room',
  'phone',
  'priority',
  'description',
  'photos',
]

// Backend field names -> form field names.
const BACKEND_FIELD_MAP = {
  location: 'building',
  attachments: 'photos',
}

function orderedErrorMessages(errors, photoError) {
  const merged = { ...errors }
  if (photoError && !merged.photos) merged.photos = photoError
  return FIELD_ORDER.filter((field) => merged[field]).map((field) => ({
    field,
    message: merged[field],
  }))
}

function scrollToFirstError(errors, photoError) {
  const first = orderedErrorMessages(errors, photoError)[0]
  if (!first) return
  // Wait a tick so the inline errors/banner have rendered first.
  setTimeout(() => {
    const el = document.getElementById(first.field)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.focus({ preventScroll: true })
  }, 50)
}

// Compress a chosen photo in the browser (max 1280px, JPEG) so it can be
// stored with the complaint without a separate file-upload server.
function compressPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('read failed'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('image failed'))
      img.onload = () => {
        const scale = Math.min(1, 1280 / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
        const url = canvas.toDataURL('image/jpeg', 0.82)
        resolve({
          name: file.name.replace(/\.[^.]+$/, '') + '.jpg',
          size: `${Math.max(1, Math.round((url.length * 3) / 4096))} KB`,
          url,
        })
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

function SubmitComplaint() {
  const [formData, setFormData] = useState(initialForm)
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submittedData, setSubmittedData] = useState(null)
  const [copiedId, setCopiedId] = useState(false)
  const [photos, setPhotos] = useState([])
  const [photoError, setPhotoError] = useState('')

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }))
    }
  }

  const handlePhotoSelect = async (e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (!files.length) return
    setPhotoError('')
    if (photos.length + files.length > MAX_PHOTOS) {
      setPhotoError(`You can attach up to ${MAX_PHOTOS} photos.`)
      return
    }
    try {
      const compressed = []
      for (const file of files) {
        if (!file.type.startsWith('image/')) {
          setPhotoError('Only image files (JPG, PNG, WebP) can be attached.')
          return
        }
        compressed.push(await compressPhoto(file))
      }
      setPhotos((prev) => [...prev, ...compressed])
    } catch {
      setPhotoError('That photo could not be read. Please try another image.')
    }
  }

  const handlePrioritySelect = (level) => {
    setFormData((prev) => ({ ...prev, priority: level }))
    if (errors.priority) {
      setErrors((prev) => ({ ...prev, priority: '' }))
    }
  }

  const validate = () => {
    const nextErrors = {}

    if (!formData.title.trim()) {
      nextErrors.title = 'Complaint title is required.'
    } else if (formData.title.trim().length < 5) {
      nextErrors.title = 'Title should be at least 5 characters long.'
    }

    if (!formData.category) {
      nextErrors.category = 'Please select a facility category.'
    }

    if (!formData.building.trim()) {
      nextErrors.building = 'Building or campus location is required.'
    }

    if (!formData.room.trim()) {
      nextErrors.room = 'Room or hall number is required.'
    }

    const phoneErr = phoneError(formData.phone, { required: true })
    if (phoneErr) nextErrors.phone = phoneErr

    if (!PRIORITIES.some((p) => p.level === formData.priority)) {
      nextErrors.priority = 'Please select a priority level.'
    }

    if (!formData.description.trim()) {
      nextErrors.description = 'Detailed description is required.'
    } else if (formData.description.trim().length < 15) {
      nextErrors.description = 'Please provide more detail (at least 15 characters).'
    }

    return nextErrors
  }

  // Form Submit
  const handleSubmit = async (e) => {
    e.preventDefault()
    const nextErrors = validate()

    if (Object.keys(nextErrors).length > 0 || photoError) {
      setErrors(nextErrors)
      setSubmitError('')
      scrollToFirstError(nextErrors, photoError)
      return
    }

    setIsSubmitting(true)
    setErrors({})
    setSubmitError('')

    try {
      const location = `${formData.building.trim()}, ${formData.room.trim()}`
      const priority = formData.priority.trim().toLowerCase()

      const result = await createComplaint({
        title: formData.title.trim(),
        description: formData.description.trim(),
        category: formData.category,
        location,
        priority,
        phone: formData.phone.trim(),
        attachments: photos,
      })

      const created = result?.complaint
      const createdDate = created?.createdAt ? new Date(created.createdAt) : new Date()

      setSubmittedData({
        ...formData,
        id: created?._id || created?.id || '',
        location: created?.location || location,
        submittedAt: createdDate.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
      })

      setFormData(initialForm())
      setPhotos([])
    } catch (err) {
      const fieldErrors = {}
      if (err?.errors && typeof err.errors === 'object') {
        for (const [key, message] of Object.entries(err.errors)) {
          if (!message) continue
          fieldErrors[BACKEND_FIELD_MAP[key] || key] = message
        }
      }
      if (Object.keys(fieldErrors).length > 0) {
        setErrors(fieldErrors)
        setSubmitError('')
        scrollToFirstError(fieldErrors, '')
      } else {
        setSubmitError(err?.message || 'Unable to submit complaint. Please try again.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCopyId = () => {
    if (!submittedData) return
    navigator.clipboard.writeText(submittedData.id)
    setCopiedId(true)
    setTimeout(() => setCopiedId(false), 2500)
  }

  const handleResetForm = () => {
    setSubmittedData(null)
    setPhotos([])
    setFormData(initialForm())
    setErrors({})
    setSubmitError('')
  }

  return (
    <div className="submit-page-container">
      <main className="submit-main">
        {/* Top Header Bar */}
        <header className="submit-header-bar">
          <div className="submit-header-left">
            <Link to="/user/dashboard" className="btn btn-secondary btn-sm" style={{ padding: '0.45rem 0.85rem' }}>
              <ArrowLeft size={16} />
              <span>Dashboard</span>
            </Link>
            <nav className="submit-breadcrumb" aria-label="Breadcrumb">
              <Link to="/user/dashboard">Dashboard</Link>
              <span>/</span>
              <span>Submit Complaint</span>
            </nav>
          </div>

          <Link to="/" className="sidebar-logo" style={{ color: 'var(--navy)', fontSize: '1.15rem' }}>
            <span className="sidebar-logo__icon" style={{ width: '32px', height: '32px' }}>
              <Wrench size={16} strokeWidth={2.4} />
            </span>
            <span>FixIt</span>
          </Link>
        </header>

        {/* Form Body Area */}
        <div className="submit-content-area">
          {submittedData ? (
            /* ================================================================
               Success Confirmation Screen
               ================================================================ */
            <div className="submit-success-card" role="status" aria-live="polite">
              <div className="submit-success-badge" aria-hidden="true">
                <CheckCircle2 size={40} />
              </div>

              <h2>Complaint Submitted Successfully!</h2>
              <p>
                Your maintenance request has been recorded and dispatched to the facility team queue.
                You can track real-time technician progress using your ticket ID.
              </p>

              {/* Generated Ticket Box */}
              <div className="submit-ticket-box">
                <div>
                  <span className="ticket-code-label">Generated Complaint ID</span>
                  <span className="ticket-code-value">{submittedData.id}</span>
                </div>
                <button type="button" className="copy-ticket-btn" onClick={handleCopyId}>
                  {copiedId ? (
                    <>
                      <Check size={14} style={{ color: '#10b981' }} />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy size={14} />
                      <span>Copy ID</span>
                    </>
                  )}
                </button>
              </div>

              {/* Summary Details */}
              <div className="submit-summary-grid">
                <div className="summary-item">
                  <span>Issue Title</span>
                  <strong>{submittedData.title}</strong>
                </div>
                <div className="summary-item">
                  <span>Category</span>
                  <strong>{submittedData.category}</strong>
                </div>
                <div className="summary-item">
                  <span>Campus Location</span>
                  <strong>
                    {submittedData.building}, {submittedData.room}
                  </strong>
                </div>
                <div className="summary-item">
                  <span>Priority Level</span>
                  <strong>{submittedData.priority} Priority</strong>
                </div>
                <div className="summary-item">
                  <span>Contact Phone</span>
                  <strong>{submittedData.phone}</strong>
                </div>
                <div className="summary-item">
                  <span>Submission Time</span>
                  <strong>{submittedData.submittedAt}</strong>
                </div>
              </div>

              <div className="submit-success-actions">
                <Link to="/user/dashboard" className="btn btn-primary btn-lg">
                  Return to User Dashboard
                </Link>
                <button type="button" className="btn btn-secondary" onClick={handleResetForm}>
                  <PlusCircle size={16} />
                  <span>Submit Another Complaint</span>
                </button>
              </div>
            </div>
          ) : (
            /* ================================================================
               Complaint Submission Form
               ================================================================ */
            <>
              <div className="submit-intro">
                <h1>Submit Maintenance Complaint</h1>
                <p>
                  Report damaged campus assets, plumbing issues, electrical hazards, or general
                  facility breakdowns directly to authorized technicians.
                </p>
              </div>

              <div className="submit-form-card">
                <form className="submit-form" onSubmit={handleSubmit} noValidate>
                {(submitError || orderedErrorMessages(errors, photoError).length > 0) && (
                  <div className="submit-error-banner" role="alert">
                    <AlertCircle size={18} aria-hidden="true" />
                    <div>
                      {orderedErrorMessages(errors, photoError).length > 0 ? (
                        <>
                          <strong>Please fix the following:</strong>
                          <ul>
                            {orderedErrorMessages(errors, photoError).map(({ field, message }) => (
                              <li key={field}>{message}</li>
                            ))}
                          </ul>
                        </>
                      ) : (
                        <span>{submitError}</span>
                      )}
                    </div>
                  </div>
                )}
                  {/* Section 1: Issue Overview */}
                  <div className="submit-form-section">
                    <h2 className="submit-section-title">
                      <FileText size={18} style={{ color: 'var(--primary)' }} />
                      <span>1. Complaint Overview</span>
                    </h2>

                    <div className="submit-field">
                      <label htmlFor="title">
                        Complaint Title <span className="required" aria-hidden="true">*</span>
                      </label>
                      <input
                        id="title"
                        name="title"
                        type="text"
                        placeholder="e.g. Split AC leaking water continuously in Computer Lab 3"
                        value={formData.title}
                        onChange={handleChange}
                        aria-invalid={Boolean(errors.title)}
                        aria-describedby={errors.title ? 'title-error' : undefined}
                      />
                      {errors.title && (
                        <p id="title-error" className="submit-field-error">
                          <AlertCircle size={14} />
                          <span>{errors.title}</span>
                        </p>
                      )}
                    </div>

                    <div className="submit-grid-2">
                      <div className="submit-field">
                        <label htmlFor="category">
                          Category <span className="required" aria-hidden="true">*</span>
                        </label>
                        <select
                          id="category"
                          name="category"
                          value={formData.category}
                          onChange={handleChange}
                          aria-invalid={Boolean(errors.category)}
                          aria-describedby={errors.category ? 'category-error' : undefined}
                        >
                          <option value="">Select facility category...</option>
                          {CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                        {errors.category && (
                          <p id="category-error" className="submit-field-error">
                            <AlertCircle size={14} />
                            <span>{errors.category}</span>
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Location Details */}
                  <div className="submit-form-section">
                    <h2 className="submit-section-title">
                      <Wrench size={18} style={{ color: 'var(--primary)' }} />
                      <span>2. Campus Location</span>
                    </h2>

                    <div className="submit-grid-2">
                      <div className="submit-field">
                        <label htmlFor="building">
                          Building / Location <span className="required" aria-hidden="true">*</span>
                        </label>
                        <input
                          id="building"
                          name="building"
                          type="text"
                          placeholder="e.g. Science Complex Block C, 3rd Floor"
                          value={formData.building}
                          onChange={handleChange}
                          aria-invalid={Boolean(errors.building)}
                          aria-describedby={errors.building ? 'building-error' : undefined}
                        />
                        {errors.building && (
                          <p id="building-error" className="submit-field-error">
                            <AlertCircle size={14} />
                            <span>{errors.building}</span>
                          </p>
                        )}
                      </div>

                      <div className="submit-field">
                        <label htmlFor="room">
                          Room / Area Number <span className="required" aria-hidden="true">*</span>
                        </label>
                        <input
                          id="room"
                          name="room"
                          type="text"
                          placeholder="e.g. Room 302 / Seminar Hall 2"
                          value={formData.room}
                          onChange={handleChange}
                          aria-invalid={Boolean(errors.room)}
                          aria-describedby={errors.room ? 'room-error' : undefined}
                        />
                        {errors.room && (
                          <p id="room-error" className="submit-field-error">
                            <AlertCircle size={14} />
                            <span>{errors.room}</span>
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="submit-form-section">
                    <h2 className="submit-section-title">
                      <span>3. Contact Phone Number</span>
                    </h2>
                    <div className="submit-field">
                      <label htmlFor="phone">
                        Phone Number <span className="required" aria-hidden="true">*</span>
                      </label>
                      <input
                        id="phone"
                        name="phone"
                        type="tel"
                        required
                        placeholder="e.g. 03001234567"
                        value={formData.phone}
                        onChange={handleChange}
                        aria-invalid={Boolean(errors.phone)}
                        aria-describedby={errors.phone ? 'phone-error' : undefined}
                      />
                      {errors.phone ? (
                        <p id="phone-error" className="submit-field-error">
                          <AlertCircle size={14} />
                          <span>{errors.phone}</span>
                        </p>
                      ) : (
                        <span>Required — the maintenance team will contact you on this number.</span>
                      )}
                    </div>
                  </div>

                  {/* Section 3: Priority Selection */}
                  <div className="submit-form-section">
                    <h2 className="submit-section-title">
                      <span>4. Urgency & Priority Level</span>
                    </h2>

                    <div
                      id="priority"
                      tabIndex={-1}
                      className={`priority-selector-grid${
                        errors.priority ? ' priority-selector-grid--error' : ''
                      }`}
                      role="radiogroup"
                      aria-label="Select priority level"
                      aria-invalid={Boolean(errors.priority)}
                      aria-describedby={errors.priority ? 'priority-error' : undefined}
                    >
                      {PRIORITIES.map((p) => {
                        const isSelected = formData.priority === p.level
                        return (
                          <label
                            key={p.level}
                            className={`priority-option-label priority-option--${p.level.toLowerCase()} ${
                              isSelected ? 'priority-option-label--active' : ''
                            }`}
                          >
                            <input
                              type="radio"
                              name="priority"
                              value={p.level}
                              checked={isSelected}
                              onChange={() => handlePrioritySelect(p.level)}
                            />
                            <div className="priority-header">
                              <span
                                className="priority-badge-dot"
                                style={{ background: p.color }}
                              />
                              <span>{p.level}</span>
                            </div>
                            <span className="priority-desc">{p.desc}</span>
                          </label>
                        )
                      })}
                    </div>
                    {errors.priority && (
                      <p id="priority-error" className="submit-field-error">
                        <AlertCircle size={14} />
                        <span>{errors.priority}</span>
                      </p>
                    )}
                  </div>

                  {/* Section 4: Detailed Description */}
                  <div className="submit-form-section">
                    <h2 className="submit-section-title">
                      <span>5. Detailed Fault Description</span>
                    </h2>

                    <div className="submit-field">
                      <label htmlFor="description">
                        Description <span className="required" aria-hidden="true">*</span>
                      </label>
                      <textarea
                        id="description"
                        name="description"
                        maxLength={MAX_DESC_CHARS}
                        placeholder="Please describe when the problem started, exact signs of damage (e.g. strange sounds, sparks, water overflow, bad odor), and any specific access instructions..."
                        value={formData.description}
                        onChange={handleChange}
                        aria-invalid={Boolean(errors.description)}
                        aria-describedby={errors.description ? 'description-error' : undefined}
                      />
                      <div className="submit-textarea-meta">
                        {errors.description ? (
                          <p id="description-error" className="submit-field-error">
                            <AlertCircle size={14} />
                            <span>{errors.description}</span>
                          </p>
                        ) : (
                          <span>Minimum 15 characters recommended.</span>
                        )}
                        <span
                          className={`char-counter ${
                            formData.description.length >= MAX_DESC_CHARS
                              ? 'char-counter--limit'
                              : ''
                          }`}
                        >
                          {formData.description.length} / {MAX_DESC_CHARS} characters
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Section 5: Photos */}
                  <div className="submit-form-section">
                    <h2 className="submit-section-title">
                      <span>6. Attach Photos (Optional)</span>
                    </h2>
                    <div className="submit-field">
                      <label htmlFor="photo-files">
                        Photos of the problem (up to {MAX_PHOTOS})
                      </label>
                      <label
                        id="photos"
                        tabIndex={-1}
                        className={`photo-upload-box${
                          photoError || errors.photos ? ' photo-upload-box--error' : ''
                        }`}
                        htmlFor="photo-files"
                      >
                        <ImagePlus size={22} aria-hidden="true" />
                        <span>Click to choose photos</span>
                        <small>JPG, PNG or WebP. Photos are compressed automatically.</small>
                      </label>
                      <input
                        id="photo-files"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        hidden
                        onChange={handlePhotoSelect}
                      />
                      {photoError || errors.photos ? (
                        <p id="photos-error" className="submit-field-error">
                          <AlertCircle size={14} />
                          <span>{photoError || errors.photos}</span>
                        </p>
                      ) : null}
                      {photos.length > 0 ? (
                        <div className="photo-preview-grid">
                          {photos.map((photo, index) => (
                            <div className="photo-preview-card" key={`${photo.name}-${index}`}>
                              <img src={photo.url} alt={photo.name} />
                              <span>{photo.name}</span>
                              <button
                                type="button"
                                aria-label={`Remove ${photo.name}`}
                                onClick={() =>
                                  setPhotos((prev) => prev.filter((_, i) => i !== index))
                                }
                              >
                                <X size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* Submit Actions */}
                  <div className="submit-form-actions">
                    <Link to="/user/dashboard" className="btn btn-secondary">
                      Cancel
                    </Link>
                    <button
                      type="submit"
                      className="btn btn-primary submit-btn"
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 size={18} className="spinner" aria-hidden="true" />
                          <span>Submitting Complaint...</span>
                        </>
                      ) : (
                        <>
                          <Send size={16} aria-hidden="true" />
                          <span>Submit Complaint</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}

export default SubmitComplaint
