import { apiRequest } from './apiClient'

export async function getOverviewReport() {
  return apiRequest('/reports/overview')
}

export async function getComplaintsReport(params = {}) {
  return apiRequest('/reports/complaints', {
    params,
  })
}

export async function getTechniciansReport() {
  return apiRequest('/reports/technicians')
}
