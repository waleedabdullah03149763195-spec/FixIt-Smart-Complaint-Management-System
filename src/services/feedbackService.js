import { apiRequest } from './apiClient'

export async function submitFeedback({ complaint, rating, comments, suggestion }) {
  const body = { complaint, rating, comments }
  if (suggestion && suggestion.trim()) {
    body.suggestion = suggestion.trim()
  }
  return apiRequest('/feedback', {
    method: 'POST',
    body,
  })
}

export async function getMyFeedback(params = {}) {
  return apiRequest('/feedback/my', {
    params,
  })
}

export async function getAllFeedback(params = {}) {
  return apiRequest('/feedback', {
    params,
  })
}

/** Save the admin internal note / reviewed flag (admin only). */
export async function reviewFeedback(feedbackId, { adminNote, reviewed }) {
  return apiRequest(`/feedback/${encodeURIComponent(feedbackId)}/review`, {
    method: 'PATCH',
    body: { adminNote, reviewed },
  })
}

export async function getFeedbackById(feedbackId) {
  return apiRequest(`/feedback/${encodeURIComponent(feedbackId)}`)
}
