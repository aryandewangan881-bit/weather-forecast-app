// Client-side fallback mirroring the Spring Boot API for static hosting (e.g. GitHub Pages).
// Calls the same free, keyless public APIs and stores Favorites/History in localStorage.

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
const AIR_QUALITY_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality'
const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search'
const PHOTON_URL = 'https://photon.komoot.io/api/'
const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search'
const NOMINATIM_REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse'
const INDIA_POST_URL = 'https://api.postalpincode.in/pincode/'

const FAV_KEY = 'skypulse-favorites'
const HIST_KEY = 'skypulse-history'
const CACHE_TTL_MS = 10 * 60 * 1000
const SEARCH_CACHE_TTL_MS = 30 * 60 * 1000

const forecastCache = new Map()
const searchCache = new Map()

const EMBEDDED_INDIAN_PINCODE = /\b([1-9]\d{5})\b/
const GENERAL_POSTAL = /^\d{5}$/

function round1(val) {
  return Math.round((Number(val) || 0) * 10) / 10
}

function roundNullable(val) {
  return val == null || Number.isNaN(Number(val)) ? null : round1(val)
}

function pickFirstNonBlank(...values) {
  for (const v of values) {
    if (v != null && String(v).trim() !== '') return String(v).trim()
  }
  return ''
}

function cleanPlaceLabel(raw) {
  if (!raw) return ''
  const cleaned = String(raw)
    .trim()
    .replace(/^(ward|division|circle)\s*(no\.?\s*)?\d+\s*[-:,]?\s*/i, '')
    .trim()
  return cleaned
}

function dedupeKey(loc) {
  return `${(loc.name || '').toLowerCase()}|${Number(loc.latitude).toFixed(2)},${Number(loc.longitude).toFixed(2)}`
}

function coordKey(val) {
  return Number(val).toFixed(2)
}

function mapWeatherCode(code, isDay) {
  const s = isDay ? 'day' : 'night'
  switch (Number(code)) {
    case 0: return { label: 'Clear sky', iconKey: `clear-${s}` }
    case 1: return { label: 'Mainly clear', iconKey: `partly-${s}` }
    case 2: return { label: 'Partly cloudy', iconKey: `partly-${s}` }
    case 3: return { label: 'Overcast', iconKey: 'cloudy' }
    case 45:
    case 48: return { label: 'Fog', iconKey: 'fog' }
    case 51:
    case 53:
    case 55: return { label: 'Drizzle', iconKey: 'drizzle' }
    case 56:
    case 57: return { label: 'Freezing drizzle', iconKey: 'sleet' }
    case 61: return { label: 'Light rain', iconKey: 'rain' }
    case 63: return { label: 'Moderate rain', iconKey: 'rain' }
    case 65: return { label: 'Heavy rain', iconKey: 'heavy-rain' }
    case 66:
    case 67: return { label: 'Freezing rain', iconKey: 'sleet' }
    case 71:
    case 73:
    case 75:
    case 77: return { label: 'Snow', iconKey: 'snow' }
    case 80:
    case 81: return { label: 'Rain showers', iconKey: 'rain' }
    case 82: return { label: 'Heavy showers', iconKey: 'heavy-rain' }
    case 85:
    case 86: return { label: 'Snow showers', iconKey: 'snow' }
    case 95: return { label: 'Thunderstorm', iconKey: 'thunder' }
    case 96:
    case 99: return { label: 'Thunderstorm with hail', iconKey: 'thunder' }
    default: return { label: 'Unknown', iconKey: 'cloudy' }
  }
}

function aqiCategory(usAqi) {
  if (usAqi == null) return 'Unavailable'
  if (usAqi <= 50) return 'Good'
  if (usAqi <= 100) return 'Moderate'
  if (usAqi <= 150) return 'Sensitive Groups'
  if (usAqi <= 200) return 'Unhealthy'
  if (usAqi <= 300) return 'Very Unhealthy'
  return 'Hazardous'
}

function computeDewPoint(tempC, humidity) {
  if (!humidity || humidity <= 0) return tempC
  const a = 17.625
  const b = 243.04
  const alpha = (a * tempC) / (b + tempC) + Math.log(humidity / 100.0)
  return (b * alpha) / (a - alpha)
}

function levenshtein(a, b) {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const curr = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost)
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j]
  }
  return prev[b.length]
}

function matchRank(candidate, hintLower) {
  if (!candidate) return 999
  const cand = candidate.toLowerCase().trim()
  if (cand === hintLower) return 0
  if (cand.startsWith(hintLower) || hintLower.startsWith(cand)) return 1
  if (cand.includes(hintLower) || hintLower.includes(cand)) return 2
  return 10 + levenshtein(cand, hintLower)
}

async function fetchJson(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Request failed (${res.status})`)
  return res.json()
}

async function searchOpenMeteo(query) {
  try {
    const url = `${GEOCODING_URL}?name=${encodeURIComponent(query)}&count=8&language=en&format=json`
    const data = await fetchJson(url)
    return (data.results || []).map((r) => ({
      name: r.name,
      region: r.admin1 || '',
      country: r.country || '',
      countryCode: r.country_code || '',
      latitude: r.latitude,
      longitude: r.longitude,
      timezone: r.timezone || 'UTC',
    }))
  } catch {
    return []
  }
}

async function searchPhoton(query, limit = 8) {
  try {
    const url = `${PHOTON_URL}?q=${encodeURIComponent(query)}&limit=${limit}&lang=en`
    const data = await fetchJson(url)
    const out = []
    for (const f of data.features || []) {
      const coords = f.geometry?.coordinates
      const p = f.properties
      if (!coords || coords.length < 2 || !p) continue
      const placeName = pickFirstNonBlank(p.name, p.city, p.county, p.state)
      if (!placeName) continue
      const city = pickFirstNonBlank(p.city)
      const state = pickFirstNonBlank(p.state, p.county)
      const region =
        !city || city.toLowerCase() === placeName.toLowerCase()
          ? state
          : !state || city.toLowerCase() === state.toLowerCase()
          ? city
          : `${city}, ${state}`
      out.push({
        name: placeName,
        region,
        country: pickFirstNonBlank(p.country),
        countryCode: (p.countrycode || '').toUpperCase(),
        latitude: coords[1],
        longitude: coords[0],
        timezone: 'auto',
      })
    }
    return out
  } catch {
    return []
  }
}

function mapNominatimItems(items) {
  const out = []
  for (const item of items || []) {
    if (!item.lat || !item.lon) continue
    const addr = item.address || {}
    const placeName = pickFirstNonBlank(
      item.name,
      addr.village,
      addr.town,
      addr.suburb,
      addr.city,
      addr.county,
      addr.postcode,
      (item.display_name || '').split(',')[0],
      'Location'
    )
    const district = pickFirstNonBlank(addr.state_district, addr.county, addr.city)
    const state = pickFirstNonBlank(addr.state)
    const region =
      !district || district.toLowerCase() === placeName.toLowerCase()
        ? state
        : !state
        ? district
        : `${district}, ${state}`
    out.push({
      name: placeName,
      region,
      country: pickFirstNonBlank(addr.country),
      countryCode: (addr.country_code || '').toUpperCase(),
      latitude: Number(item.lat),
      longitude: Number(item.lon),
      timezone: 'auto',
    })
  }
  return out
}

async function searchNominatimPostal(postalCode, countryCode) {
  try {
    let url = `${NOMINATIM_SEARCH_URL}?format=json&addressdetails=1&postalcode=${encodeURIComponent(postalCode)}&limit=5`
    if (countryCode) url += `&countrycodes=${encodeURIComponent(countryCode)}`
    return mapNominatimItems(await fetchJson(url))
  } catch {
    return []
  }
}

async function searchNominatimText(query, limit = 8) {
  try {
    const url = `${NOMINATIM_SEARCH_URL}?format=json&addressdetails=1&q=${encodeURIComponent(query)}&limit=${limit}`
    return mapNominatimItems(await fetchJson(url))
  } catch {
    return []
  }
}

async function searchByIndianPincode(pincode, nameHint) {
  const nomCoords = await searchNominatimPostal(pincode, 'in')
  let hasCoords = nomCoords.length > 0
  let fallbackLat = hasCoords ? nomCoords[0].latitude : 0
  let fallbackLon = hasCoords ? nomCoords[0].longitude : 0

  const out = []
  try {
    const payload = await fetchJson(`${INDIA_POST_URL}${pincode}`)
    if (payload?.[0]?.Status === 'Success' && Array.isArray(payload[0].PostOffice)) {
      const offices = [...payload[0].PostOffice]
      if (nameHint) {
        const hintLower = nameHint.toLowerCase()
        offices.sort((a, b) => matchRank(a.Name, hintLower) - matchRank(b.Name, hintLower))
      }
      if (!hasCoords && offices.length > 0) {
        const first = offices[0]
        let distMatch = await searchNominatimText(`${first.District}, ${first.State}, India`, 1)
        if (!distMatch.length) distMatch = await searchOpenMeteo(first.District)
        if (distMatch.length) {
          fallbackLat = distMatch[0].latitude
          fallbackLon = distMatch[0].longitude
          hasCoords = true
        }
      }
      if (hasCoords) {
        for (const po of offices) {
          const district = (po.District || '').trim()
          const state = (po.State || '').trim()
          const region = !district ? state : !state ? district : `${district}, ${state}`
          out.push({
            name: `${po.Name} (${pincode})`,
            region,
            country: 'India',
            countryCode: 'IN',
            latitude: fallbackLat,
            longitude: fallbackLon,
            timezone: 'Asia/Kolkata',
          })
        }
      }
    }
  } catch {
    // Fall back cleanly to Nominatim postal result
  }

  return out.length > 0 ? out.slice(0, 10) : nomCoords
}

export async function standaloneSearchCities(query) {
  const cleaned = (query || '').trim()
  if (cleaned.length < 2) return []

  const key = cleaned.toLowerCase()
  const cached = searchCache.get(key)
  if (cached && Date.now() < cached.expiresAt) return cached.results

  let results = []
  const pinMatch = cleaned.match(EMBEDDED_INDIAN_PINCODE)
  if (pinMatch) {
    const pincode = pinMatch[1]
    const nameHint = cleaned
      .replace(pincode, ' ')
      .replace(/[,;/\-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    results = await searchByIndianPincode(pincode, nameHint)
  } else if (GENERAL_POSTAL.test(cleaned)) {
    results = await searchNominatimPostal(cleaned, null)
  } else {
    const primary = await searchOpenMeteo(cleaned)
    if (primary.length >= 4) {
      results = primary
    } else {
      const photon = await searchPhoton(cleaned, 8)
      const merged = new Map()
      const firstList = primary.length <= 1 && photon.length > 0 ? photon : primary
      const secondList = firstList === photon ? primary : photon
      for (const loc of [...firstList, ...secondList]) {
        const k = dedupeKey(loc)
        if (!merged.has(k)) merged.set(k, loc)
      }
      if (merged.size < 4) {
        for (const loc of await searchNominatimText(cleaned, 8)) {
          const k = dedupeKey(loc)
          if (!merged.has(k)) merged.set(k, loc)
        }
      }
      results = Array.from(merged.values()).slice(0, 10)
    }
  }

  if (results.length > 0) {
    searchCache.set(key, { results, expiresAt: Date.now() + SEARCH_CACHE_TTL_MS })
  }
  return results
}

export async function standaloneReverseGeocode(latitude, longitude) {
  const key = `rev:${Number(latitude).toFixed(3)},${Number(longitude).toFixed(3)}`
  const cached = searchCache.get(key)
  if (cached && Date.now() < cached.expiresAt && cached.results.length > 0) {
    return cached.results[0]
  }
  try {
    const url = `${NOMINATIM_REVERSE_URL}?format=json&addressdetails=1&zoom=13&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`
    const item = await fetchJson(url)
    const addr = item?.address || {}
    const placeName = pickFirstNonBlank(
      cleanPlaceLabel(addr.village),
      cleanPlaceLabel(addr.town),
      cleanPlaceLabel(addr.suburb),
      cleanPlaceLabel(addr.city),
      cleanPlaceLabel(item?.name),
      cleanPlaceLabel(addr.state_district),
      cleanPlaceLabel(addr.county),
      'Current Location'
    )
    const cityOrDistrict = pickFirstNonBlank(addr.city, addr.state_district, addr.county)
    const state = pickFirstNonBlank(addr.state)
    const region =
      !cityOrDistrict || cityOrDistrict.toLowerCase() === placeName.toLowerCase()
        ? state
        : !state || cityOrDistrict.toLowerCase() === state.toLowerCase()
        ? cityOrDistrict
        : `${cityOrDistrict}, ${state}`
    const resolved = {
      name: placeName,
      region,
      country: pickFirstNonBlank(addr.country),
      countryCode: (addr.country_code || '').toUpperCase(),
      latitude,
      longitude,
      timezone: 'auto',
    }
    searchCache.set(key, { results: [resolved], expiresAt: Date.now() + 60 * 60 * 1000 })
    return resolved
  } catch {
    return { name: 'Current Location', region: '', country: '', countryCode: '', latitude, longitude, timezone: 'auto' }
  }
}

export async function standaloneFetchForecast({ latitude, longitude, name, region = '', country = '', track = true }) {
  let resolvedName = name
  let resolvedRegion = region
  let resolvedCountry = country
  if (!resolvedName || /^(my location|selected location)$/i.test(resolvedName.trim())) {
    const rev = await standaloneReverseGeocode(latitude, longitude)
    resolvedName = rev.name
    resolvedRegion = rev.region
    resolvedCountry = rev.country
  }

  const cacheKey = `${Number(latitude).toFixed(2)},${Number(longitude).toFixed(2)}`
  const existing = forecastCache.get(cacheKey)
  if (existing && Date.now() < existing.expiresAt) {
    const prev = existing.payload
    const result = {
      ...prev,
      cached: true,
      location: {
        ...prev.location,
        name: resolvedName || prev.location.name,
        region: resolvedRegion || prev.location.region,
        country: resolvedCountry || prev.location.country,
        latitude,
        longitude,
      },
    }
    if (track) recordHistory(result.location)
    return result
  }

  const fUrl =
    `${FORECAST_URL}?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}` +
    '&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m' +
    '&hourly=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,visibility,wind_speed_10m,uv_index,is_day' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,relative_humidity_2m_mean' +
    '&timezone=auto&forecast_days=7'

  const aqUrl =
    `${AIR_QUALITY_URL}?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}` +
    '&current=us_aqi,european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone&timezone=auto'

  const [forecast, aqData] = await Promise.all([
    fetchJson(fUrl),
    fetchJson(aqUrl).catch(() => null),
  ])

  const cur = forecast.current
  const h = forecast.hourly || {}
  const d = forecast.daily || {}
  const isDay = cur.is_day === 1
  const curMeta = mapWeatherCode(cur.weather_code, isDay)
  const hourPrefix = (cur.time || '').slice(0, 13)
  let startIdx = 0
  if (hourPrefix && Array.isArray(h.time)) {
    const idx = h.time.findIndex((t) => t.startsWith(hourPrefix))
    if (idx >= 0) startIdx = idx
  }

  const hourly = (h.time || []).slice(startIdx, startIdx + 24).map((t, offset) => {
    const i = startIdx + offset
    const hIsDay = (h.is_day?.[i] ?? 1) === 1
    const hCode = h.weather_code?.[i] ?? 0
    const meta = mapWeatherCode(hCode, hIsDay)
    return {
      time: t,
      temperatureC: round1(h.temperature_2m?.[i]),
      feelsLikeC: round1(h.apparent_temperature?.[i]),
      humidity: Math.round(h.relative_humidity_2m?.[i] ?? 0),
      precipitationChance: Math.round(h.precipitation_probability?.[i] ?? 0),
      precipitationMm: round1(h.precipitation?.[i]),
      windSpeedKmh: round1(h.wind_speed_10m?.[i]),
      uvIndex: round1(h.uv_index?.[i]),
      weatherCode: hCode,
      condition: meta.label,
      iconKey: meta.iconKey,
      isDay: hIsDay,
    }
  })

  const daily = (d.time || []).map((date, i) => {
    const dCode = d.weather_code?.[i] ?? 0
    const meta = mapWeatherCode(dCode, true)
    return {
      date,
      tempMaxC: round1(d.temperature_2m_max?.[i]),
      tempMinC: round1(d.temperature_2m_min?.[i]),
      precipitationChanceMax: Math.round(d.precipitation_probability_max?.[i] ?? 0),
      precipitationSumMm: round1(d.precipitation_sum?.[i]),
      windSpeedMaxKmh: round1(d.wind_speed_10m_max?.[i]),
      uvIndexMax: round1(d.uv_index_max?.[i]),
      humidityMean: Math.round(d.relative_humidity_2m_mean?.[i] ?? 0),
      sunrise: d.sunrise?.[i] || '',
      sunset: d.sunset?.[i] || '',
      weatherCode: dCode,
      condition: meta.label,
      iconKey: meta.iconKey,
    }
  })

  const visMeters = h.visibility?.[startIdx]
  const aqCur = aqData?.current
  const airQuality = aqCur
    ? {
        usAqi: aqCur.us_aqi ?? null,
        europeanAqi: aqCur.european_aqi ?? null,
        category: aqiCategory(aqCur.us_aqi),
        pm25: roundNullable(aqCur.pm2_5),
        pm10: roundNullable(aqCur.pm10),
        ozone: roundNullable(aqCur.ozone),
        nitrogenDioxide: roundNullable(aqCur.nitrogen_dioxide),
        sulphurDioxide: roundNullable(aqCur.sulphur_dioxide),
        carbonMonoxide: roundNullable(aqCur.carbon_monoxide),
      }
    : {
        usAqi: null,
        europeanAqi: null,
        category: 'Unavailable',
        pm25: null,
        pm10: null,
        ozone: null,
        nitrogenDioxide: null,
        sulphurDioxide: null,
        carbonMonoxide: null,
      }

  const location = {
    name: resolvedName || 'Selected Location',
    region: resolvedRegion || '',
    country: resolvedCountry || '',
    countryCode: '',
    latitude,
    longitude,
    timezone: forecast.timezone || 'UTC',
  }

  const payload = {
    location,
    current: {
      temperatureC: round1(cur.temperature_2m),
      feelsLikeC: round1(cur.apparent_temperature),
      humidity: Math.round(cur.relative_humidity_2m ?? 0),
      dewPointC: round1(computeDewPoint(cur.temperature_2m ?? 0, cur.relative_humidity_2m ?? 0)),
      precipitationMm: round1(cur.precipitation),
      cloudCover: Math.round(cur.cloud_cover ?? 0),
      pressureHpa: round1(cur.pressure_msl),
      visibilityKm: round1(visMeters && visMeters > 0 ? visMeters / 1000 : 10),
      windSpeedKmh: round1(cur.wind_speed_10m),
      windDirectionDeg: Math.round(cur.wind_direction_10m ?? 0),
      windGustKmh: round1(cur.wind_gusts_10m),
      uvIndex: hourly[0]?.uvIndex ?? 0,
      isDay,
      weatherCode: cur.weather_code ?? 0,
      condition: curMeta.label,
      iconKey: curMeta.iconKey,
      localTime: cur.time || new Date().toISOString(),
    },
    airQuality,
    hourly,
    daily,
    cached: false,
    fetchedAt: new Date().toISOString(),
  }

  forecastCache.set(cacheKey, { payload, expiresAt: Date.now() + CACHE_TTL_MS })
  if (track) recordHistory(location)
  return payload
}

function readList(key) {
  try {
    const raw = localStorage.getItem(key)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeList(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list))
  } catch {
    // ignore storage quota errors
  }
}

export async function standaloneFetchFavorites() {
  return readList(FAV_KEY)
}

export async function standaloneSaveFavorite(loc) {
  const list = readList(FAV_KEY)
  const lk = coordKey(loc.latitude)
  const ok = coordKey(loc.longitude)
  const existing = list.find((f) => coordKey(f.latitude) === lk && coordKey(f.longitude) === ok)
  if (existing) return existing
  const item = {
    id: Date.now(),
    name: loc.name,
    region: loc.region || '',
    country: loc.country || '',
    latitude: loc.latitude,
    longitude: loc.longitude,
    createdAt: new Date().toISOString(),
  }
  writeList(FAV_KEY, [item, ...list])
  return item
}

export async function standaloneDeleteFavorite(id) {
  writeList(FAV_KEY, readList(FAV_KEY).filter((f) => f.id !== id))
  return null
}

function recordHistory(loc) {
  if (!loc?.name || /^(selected location|current location)$/i.test(loc.name)) return
  const list = readList(HIST_KEY)
  const filtered = list.filter(
    (h) =>
      !(
        (h.name || '').toLowerCase() === loc.name.toLowerCase() &&
        (h.country || '').toLowerCase() === (loc.country || '').toLowerCase()
      )
  )
  const item = {
    id: Date.now(),
    name: loc.name,
    region: loc.region || '',
    country: loc.country || '',
    latitude: loc.latitude,
    longitude: loc.longitude,
    searchedAt: new Date().toISOString(),
  }
  writeList(HIST_KEY, [item, ...filtered].slice(0, 12))
}

export async function standaloneFetchHistory(limit = 6) {
  return readList(HIST_KEY).slice(0, limit)
}

export async function standaloneClearHistory() {
  writeList(HIST_KEY, [])
  return null
}
