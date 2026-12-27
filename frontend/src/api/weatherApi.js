const API_BASE = import.meta.env.VITE_API_BASE || '/api'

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
  return request(`/weather/search?q=${encodeURIComponent(query)}`)
}

export function reverseGeocode(latitude, longitude) {
  return request(`/weather/reverse?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`)
}

export function fetchForecast({ latitude, longitude, name, region = '', country = '', track = true }) {
  const params = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
    name: name || 'Selected Location',
    region,
    country,
    track: String(track),
  })
  return request(`/weather/forecast?${params.toString()}`)
}

export function fetchFavorites() {
  return request('/favorites')
}

export function saveFavorite(loc) {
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
  return request(`/favorites/${id}`, { method: 'DELETE' })
}

export function fetchHistory(limit = 6) {
  return request(`/history?limit=${limit}`)
}

export function clearHistory() {
  return request('/history', { method: 'DELETE' })
}
