import {
  standaloneClearHistory,
  standaloneDeleteFavorite,
  standaloneFetchFavorites,
  standaloneFetchForecast,
  standaloneFetchHistory,
  standaloneReverseGeocode,
  standaloneSaveFavorite,
  standaloneSearchCities,
} from './standaloneWeather'

const API_BASE = import.meta.env.VITE_API_BASE || '/api'
const USE_STANDALONE = import.meta.env.VITE_STANDALONE === 'true'

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })
  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const data = await res.json()
      if (data?.error) message = data.error
    } catch {
      // ignore non-JSON error bodies
    }
    throw new Error(message)
  }
  if (res.status === 204) return null
  return res.json()
}

export function searchCities(query) {
  if (USE_STANDALONE) return standaloneSearchCities(query)
  return request(`/weather/search?q=${encodeURIComponent(query)}`)
}

export function reverseGeocode(latitude, longitude) {
  if (USE_STANDALONE) return standaloneReverseGeocode(latitude, longitude)
  return request(`/weather/reverse?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`)
}

export function fetchForecast(params) {
  if (USE_STANDALONE) return standaloneFetchForecast(params)
  const { latitude, longitude, name, region = '', country = '', track = true } = params
  const qs = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
    name: name || '',
    region,
    country,
    track: String(track),
  })
  return request(`/weather/forecast?${qs.toString()}`)
}

export function fetchFavorites() {
  if (USE_STANDALONE) return standaloneFetchFavorites()
  return request('/favorites')
}

export function saveFavorite(loc) {
  if (USE_STANDALONE) return standaloneSaveFavorite(loc)
  return request('/favorites', {
    method: 'POST',
    body: JSON.stringify({
      name: loc.name,
      region: loc.region || '',
      country: loc.country || '',
      latitude: loc.latitude,
      longitude: loc.longitude,
    }),
  })
}

export function deleteFavorite(id) {
  if (USE_STANDALONE) return standaloneDeleteFavorite(id)
  return request(`/favorites/${id}`, { method: 'DELETE' })
}

export function fetchHistory(limit = 6) {
  if (USE_STANDALONE) return standaloneFetchHistory(limit)
  return request(`/history?limit=${limit}`)
}

export function clearHistory() {
  if (USE_STANDALONE) return standaloneClearHistory()
  return request('/history', { method: 'DELETE' })
}
