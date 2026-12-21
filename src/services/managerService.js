import { apiRequest } from './apiClient'

export async function getManagerTeam() {
  return apiRequest('/manager/team')
}

export async function getManagerTeamMember(id) {
  return apiRequest(`/manager/team/${encodeURIComponent(id)}`)
}

export async function getManagerPerformance() {
  return apiRequest('/manager/performance')
}

export async function getAssignmentHistory() {
  return apiRequest('/manager/assignment-history')
}
