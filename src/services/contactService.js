import { apiRequest } from './apiClient'

/** Submit the public Contact form. Stored for the admin to review. */
export async function submitContactMessage({ fullName, email, subject, message }) {
  return apiRequest('/contact', {
    method: 'POST',
    body: { fullName, email, subject, message },
    auth: false,
  })
}

/** Latest contact messages (admin only). */
export async function getContactMessages() {
  return apiRequest('/contact')
}
