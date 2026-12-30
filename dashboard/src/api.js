import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000',
  timeout: 30000,
})

export function getApiError(error, fallback = 'Unable to reach GridSight API.') {
  const status = error?.response?.status ?? null
  const serverMessage = error?.response?.data?.error
  const message =
    typeof serverMessage === 'string' && serverMessage.trim()
      ? serverMessage.trim()
      : error?.message || fallback
  return { status, message }
}

export async function fetchHealth() {
  const { data } = await api.get('/health')
  return data
}

export async function fetchForecast(horizon = 7) {
  const { data } = await api.get(`/forecast?horizon=${horizon}`)
  return data
}

export async function fetchSegments() {
  const { data } = await api.get('/segments')
  return data
}

export async function fetchAnomalies() {
  const { data } = await api.get('/anomalies')
  return data
}

export async function fetchReport() {
  const { data } = await api.get('/report', { timeout: 60000 })
  return data
}

export default api
