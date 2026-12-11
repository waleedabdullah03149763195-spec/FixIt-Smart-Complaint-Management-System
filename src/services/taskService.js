import { apiRequest } from './apiClient'

export async function getMyTasks(filters = {}) {
  return apiRequest('/tasks/my', {
    params: filters,
  })
}

export async function getTaskById(taskId) {
  return apiRequest(`/tasks/${encodeURIComponent(taskId)}`)
}

export async function updateTaskStatus(taskId, status) {
  return apiRequest(`/tasks/${encodeURIComponent(taskId)}/status`, {
    method: 'PATCH',
    body: { status },
  })
}
