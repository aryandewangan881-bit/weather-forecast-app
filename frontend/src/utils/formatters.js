export function cToF(c) {
  return (c * 9) / 5 + 32
}

export function formatTemp(c, unit = 'C', withSymbol = true) {
  if (c == null || Number.isNaN(Number(c))) return '—'
  const val = unit === 'F' ? Math.round(cToF(c)) : Math.round(c)
  return withSymbol ? `${val}°` : `${val}`
}

export function formatWind(kmh, unit = 'C') {
  if (kmh == null) return '—'
  if (unit === 'F') return `${(kmh * 0.621371).toFixed(1)} mph`
  return `${Math.round(kmh)} km/h`
}

export function compassDirection(deg) {
  if (deg == null) return '—'
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
  return dirs[Math.round(deg / 22.5) % 16]
}

export function uvLabel(uv) {
  if (uv == null) return { text: '—', level: 'low' }
  if (uv < 3) return { text: 'Low', level: 'low' }
  if (uv < 6) return { text: 'Moderate', level: 'mod' }
  if (uv < 8) return { text: 'High', level: 'high' }
  if (uv < 11) return { text: 'Very High', level: 'very-high' }
  return { text: 'Extreme', level: 'extreme' }
}

export function humidityLabel(hum) {
  if (hum == null) return '—'
  if (hum < 30) return 'Dry air'
  if (hum <= 60) return 'Comfortable'
  if (hum <= 80) return 'Slightly humid'
  return 'Very humid'
}

export function aqiMeta(aqi) {
  if (aqi == null) return { color: '#64748b', advice: 'Air quality reading unavailable for this station.' }
  if (aqi <= 50) return { color: '#16a34a', advice: 'Clean air — great for outdoor runs and activities.' }
  if (aqi <= 100) return { color: '#ca8a04', advice: 'Acceptable air quality; sensitive folks take light care.' }
  if (aqi <= 150) return { color: '#ea580c', advice: 'Limit prolonged heavy outdoor exertion if sensitive.' }
  if (aqi <= 200) return { color: '#dc2626', advice: 'Consider reducing outdoor workouts today.' }
  return { color: '#7e22ce', advice: 'Poor air quality — stay indoors if possible.' }
}

export function formatHour(iso) {
  if (!iso) return ''
  const parts = iso.split('T')
  if (parts.length < 2) return iso
  const hour = parseInt(parts[1].slice(0, 2), 10)
  if (hour === 0) return '12 AM'
  if (hour === 12) return '12 PM'
  return hour > 12 ? `${hour - 12} PM` : `${hour} AM`
}

export function formatTimeClock(iso) {
  if (!iso) return '—'
  const timePart = iso.split('T')[1] || ''
  if (timePart.length < 5) return iso
  const h = parseInt(timePart.slice(0, 2), 10)
  const m = timePart.slice(3, 5)
  const suffix = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${m} ${suffix}`
}

export function formatDayLabel(dateStr, index) {
  if (index === 0) return 'Today'
  if (!dateStr) return ''
  const d = new Date(`${dateStr}T00:00:00`)
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

export function formatLocalDate(iso) {
  if (!iso) return ''
  const [datePart, timePart = ''] = iso.split('T')
  const d = new Date(`${datePart}T00:00:00`)
  const day = d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
  return timePart ? `${day} · ${formatTimeClock(iso)}` : day
}

export function skyMood(iconKey, isDay) {
  if (!isDay) return 'night'
  if (!iconKey) return 'clear'
  if (iconKey.includes('thunder')) return 'storm'
  if (iconKey.includes('rain') || iconKey.includes('drizzle') || iconKey.includes('sleet')) return 'rain'
  if (iconKey.includes('snow')) return 'snow'
  if (iconKey.includes('cloudy') || iconKey.includes('fog')) return 'cloudy'
  return 'clear'
}

export function sunProgress(localTime, sunrise, sunset) {
  if (!localTime || !sunrise || !sunset) return 0.5
  const toMinutes = (iso) => {
    const t = iso.split('T')[1] || '00:00'
    return parseInt(t.slice(0, 2), 10) * 60 + parseInt(t.slice(3, 5), 10)
  }
  const now = toMinutes(localTime)
  const rise = toMinutes(sunrise)
  const set = toMinutes(sunset)
  if (set <= rise) return 0.5
  return Math.max(0, Math.min(1, (now - rise) / (set - rise)))
}
