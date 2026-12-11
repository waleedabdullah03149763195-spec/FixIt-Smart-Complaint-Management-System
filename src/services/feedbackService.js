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

export async function getFeedbackById(feedbackId) {
  return apiRequest(`/feedback/${encodeURIComponent(feedbackId)}`)
}
