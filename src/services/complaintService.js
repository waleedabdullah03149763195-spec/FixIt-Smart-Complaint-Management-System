import { apiRequest } from './apiClient'

export async function createComplaint({
  title,
  description,
  category,
  location,
  priority,
  phone,
  attachments = [],
}) {
  return apiRequest('/complaints', {
    method: 'POST',
    body: { title, description, category, location, priority, phone, attachments },
  })
}

export async function getMyComplaints(filters = {}) {
  return apiRequest('/complaints/my', {
    params: filters,
  })
}

export async function getAllComplaints(filters = {}) {
  return apiRequest('/complaints', {
    params: filters,
  })
}

export async function getComplaintById(complaintId) {
  return apiRequest(`/complaints/${encodeURIComponent(complaintId)}`)
}

export async function updateComplaint(complaintId, updates) {
  return apiRequest(`/complaints/${encodeURIComponent(complaintId)}`, {
    method: 'PATCH',
    body: updates,
  })
}

export async function reopenComplaint(complaintId, reason) {
  return apiRequest(`/complaints/${encodeURIComponent(complaintId)}/reopen`, {
    method: 'PATCH',
    body: { reason },
  })
}

export async function deleteComplaint(complaintId) {
  return apiRequest(`/complaints/${encodeURIComponent(complaintId)}`, {
    method: 'DELETE',
  })
}

/** Append an admin remark to a complaint (admin only). */
export async function addAdminRemark(complaintId, text) {
  return apiRequest(`/complaints/${encodeURIComponent(complaintId)}/remarks`, {
    method: 'POST',
    body: { text },
  })
}

export async function getAvailableTechnicians() {
  return apiRequest('/complaints/technicians')
}

export async function assignTechnician(complaintId, technicianId) {
  return apiRequest(`/complaints/${encodeURIComponent(complaintId)}/assign`, {
    method: 'PATCH',
    body: { technicianId },
  })
}

export async function removeTechnicianAssignment(complaintId) {
  return apiRequest(`/complaints/${encodeURIComponent(complaintId)}/assign`, {
    method: 'DELETE',
  })
}

const STATUS_LABEL_MAP = {
  pending: 'Pending',
  approved: 'Approved',
  assigned: 'Assigned',
  'in-progress': 'In Progress',
  resolved: 'Resolved',
  rejected: 'Rejected',
}

const STATUS_STEP_MAP = {
  pending: 1,
  approved: 2,
  assigned: 3,
  'in-progress': 4,
  resolved: 5,
  rejected: 1,
}

export function normalizeComplaintForUI(raw) {
  if (!raw || typeof raw !== 'object') return null
  const statusKey = typeof raw.status === 'string' ? raw.status.toLowerCase() : 'pending'
  const priorityKey = typeof raw.priority === 'string' ? raw.priority.toLowerCase() : 'medium'
  const createdAt = raw.createdAt ? new Date(raw.createdAt) : null
  const displayDate =
    createdAt && !Number.isNaN(createdAt.getTime())
      ? createdAt.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : ''

  return {
    ...raw,
    id: raw._id || raw.id,
    department: raw.createdBy?.department || raw.department || 'Campus Facilities',
    priority: priorityKey.charAt(0).toUpperCase() + priorityKey.slice(1),
    status: STATUS_LABEL_MAP[statusKey] || 'Pending',
    currentStep: STATUS_STEP_MAP[statusKey] || 1,
    date: raw.createdAt || '',
    displayDate,
    technician: raw.assignedTechnician
      ? {
          name: raw.assignedTechnician.fullName || 'Assigned Technician',
          role: raw.assignedTechnician.department || 'Campus Technician',
          email: raw.assignedTechnician.email || '',
        }
      : null,
    technicianLabel: raw.assignedTechnician?.fullName || 'Awaiting Dispatch',
    attachments: Array.isArray(raw.attachments) ? raw.attachments : [],
    adminRemarks: Array.isArray(raw.adminRemarks)
      ? raw.adminRemarks
      : typeof raw.adminRemarks === 'string' && raw.adminRemarks.trim()
        ? [{ id: 'legacy-remark', author: 'Admin', text: raw.adminRemarks, createdAt: null }]
        : [],
    contactInfo: raw.reporterPhone || raw.createdBy?.phone || raw.createdBy?.fullName || 'Reporter',
    reporterPhone: raw.reporterPhone || raw.createdBy?.phone || '',
    timeline: Array.isArray(raw.timeline) ? raw.timeline : [],
  }
}
