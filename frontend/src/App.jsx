import React, { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import {
  clearHistory,
  deleteFavorite,
  fetchFavorites,
  fetchForecast,
  fetchHistory,
  reverseGeocode,
  saveFavorite,
} from './api/weatherApi'
import Header from './components/Header'
import SavedPanel from './components/SavedPanel'
import CurrentHero from './components/CurrentHero'
import HourlyChart from './components/HourlyChart'
import MetricsGrid from './components/MetricsGrid'
import DailyForecast from './components/DailyForecast'
import AirQualityCard from './components/AirQualityCard'
import SunCycleCard from './components/SunCycleCard'

const DEFAULT_CITY = {
  name: 'Raipur',
  region: 'Chhattisgarh',
  country: 'India',
  latitude: 21.2514,
  longitude: 81.6296,
}

export default function App() {
  const [unit, setUnit] = useState(() => localStorage.getItem('sp-unit') || 'C')
  const [theme, setTheme] = useState(() => localStorage.getItem('sp-theme') || 'light')
  const [weather, setWeather] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState('')
  const [favorites, setFavorites] = useState([])
  const [history, setHistory] = useState([])
  const [dbOnline, setDbOnline] = useState(true)
  const [slideDir, setSlideDir] = useState('')
  const [stageKey, setStageKey] = useState(0)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('sp-theme', theme)
  }, [theme])

  useEffect(() => {
    localStorage.setItem('sp-unit', unit)
  }, [unit])

  const loadSavedLists = useCallback(async () => {
    try {
      const [favs, hist] = await Promise.all([fetchFavorites(), fetchHistory(6)])
      setFavorites(favs || [])
      setHistory(hist || [])
      setDbOnline(true)
    } catch {
      setDbOnline(false)
    }
  }, [])

  const loadCity = useCallback(
    async (city, { silent = false, track = true } = {}) => {
      if (silent) setRefreshing(true)
      else setLoading(true)
      setError('')

      try {
        const data = await fetchForecast({
          latitude: city.latitude,
          longitude: city.longitude,
          name: city.name,
          region: city.region || '',
          country: city.country || '',
          track,
        })
        setWeather(data)
        if (track) loadSavedLists()
      } catch (err) {
        setError(err.message || 'Unable to load weather data. Is the Spring Boot backend running on port 8080?')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [loadSavedLists]
  )

  useEffect(() => {
    loadSavedLists()
    loadCity(DEFAULT_CITY, { track: false })
  }, [loadCity, loadSavedLists])

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latitude = Number(pos.coords.latitude.toFixed(4))
        const longitude = Number(pos.coords.longitude.toFixed(4))
        let resolved = { name: '', region: '', country: '', latitude, longitude }
        try {
          const place = await reverseGeocode(latitude, longitude)
          if (place?.name) {
            resolved = {
              name: place.name,
              region: place.region || '',
              country: place.country || '',
              latitude,
              longitude,
            }
          }
        } catch {
          // Backend /forecast will still fall back to reverse geocoding
        }
        await loadCity(resolved)
        setLocating(false)
      },
      () => {
        setError('Location permission denied. Please search for a city manually.')
        setLocating(false)
      },
      { timeout: 8000 }
    )
  }

  const activeFavIndex = weather
    ? favorites.findIndex(
        (f) =>
          Math.abs(f.latitude - weather.location.latitude) < 0.05 &&
          Math.abs(f.longitude - weather.location.longitude) < 0.05
      )
    : -1
  const matchedFavorite = activeFavIndex >= 0 ? favorites[activeFavIndex] : null

  const jumpToFavorite = useCallback(
    async (nextIdx, explicitDir) => {
      if (!favorites.length) return
      const wrapped = ((nextIdx % favorites.length) + favorites.length) % favorites.length
      const target = favorites[wrapped]
      const dir = explicitDir || (activeFavIndex >= 0 && wrapped < activeFavIndex ? 'left' : 'right')
      setSlideDir(dir)
      setStageKey((k) => k + 1)
      await loadCity(target, { silent: true, track: false })
    },
    [favorites, activeFavIndex, loadCity]
  )

  const stepFavorite = useCallback(
    (delta) => {
      if (favorites.length < 2) return
      const baseIdx = activeFavIndex >= 0 ? activeFavIndex : 0
      jumpToFavorite(baseIdx + delta, delta > 0 ? 'right' : 'left')
    },
    [favorites.length, activeFavIndex, jumpToFavorite]
  )

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || favorites.length < 2) return
      if (e.key === 'ArrowRight') {
        stepFavorite(1)
      } else if (e.key === 'ArrowLeft') {
        stepFavorite(-1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [favorites.length, stepFavorite])

  const handleToggleFavorite = async () => {
    if (!weather) return
    try {
      if (matchedFavorite) {
        await deleteFavorite(matchedFavorite.id)
      } else {
        await saveFavorite(weather.location)
      }
      await loadSavedLists()
    } catch (err) {
      setError(err.message || 'Could not update saved cities.')
    }
  }

  const handleRemoveFavorite = async (id) => {
    try {
      await deleteFavorite(id)
      await loadSavedLists()
    } catch (err) {
      setError(err.message || 'Could not remove city.')
    }
  }

  const handleClearHistory = async () => {
    try {
      await clearHistory()
      setHistory([])
    } catch (err) {
      setError(err.message || 'Could not clear history.')
    }
  }

  const handleRefresh = async () => {
    if (!weather || refreshing) return
    setRefreshing(true)
    const minDelay = new Promise((resolve) => setTimeout(resolve, 500))
    try {
      const data = await fetchForecast({
        latitude: weather.location.latitude,
        longitude: weather.location.longitude,
        name: weather.location.name,
        region: weather.location.region || '',
        country: weather.location.country || '',
        track: false,
      })
      await minDelay
      setWeather(data)
    } catch (err) {
      await minDelay
      setError(err.message || 'Unable to refresh weather data.')
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <div className="app-shell">
      <Header
        onSelectLocation={(city) => loadCity(city)}
        onUseCurrentLocation={handleUseCurrentLocation}
        locating={locating}
        unit={unit}
        onToggleUnit={() => setUnit((u) => (u === 'C' ? 'F' : 'C'))}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
      />

      <main className="container main-content">
        <SavedPanel
          favorites={favorites}
          history={history}
          activeLocation={weather?.location}
          onSelectLocation={(city) => loadCity(city)}
          onRemoveFavorite={handleRemoveFavorite}
          onClearHistory={handleClearHistory}
          dbOnline={dbOnline}
        />

        {error && (
          <div className="error-banner" role="alert">
            <AlertTriangle size={17} />
            <span>{error}</span>
          </div>
        )}

        {loading && !weather ? (
          <div className="loading-state">
            <Loader2 size={28} className="spin" />
            <p>Fetching live forecast...</p>
          </div>
        ) : (
          weather && (
            <div key={stageKey} className={`city-stage ${slideDir ? `slide-${slideDir}` : ''}`}>
              <CurrentHero
                data={weather}
                unit={unit}
                isFavorite={Boolean(matchedFavorite)}
                onToggleFavorite={handleToggleFavorite}
                onRefresh={handleRefresh}
                refreshing={refreshing}
                favorites={favorites}
                activeFavIndex={activeFavIndex}
                onJumpFavorite={(idx) => jumpToFavorite(idx)}
                onStepFavorite={stepFavorite}
                slideDir={slideDir}
              />

              <HourlyChart hourly={weather.hourly} unit={unit} />

              <div className="grid-main">
                <DailyForecast daily={weather.daily} unit={unit} />
                <div className="side-stack">
                  <AirQualityCard airQuality={weather.airQuality} />
                  <SunCycleCard localTime={weather.current.localTime} today={weather.daily?.[0]} />
                </div>
              </div>

              <MetricsGrid current={weather.current} unit={unit} />
            </div>
          )
        )}
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <span>SkyPulse Weather · Java, Spring Boot, PostgreSQL &amp; React.js</span>
          <span>Live data powered by Open-Meteo (free public API)</span>
        </div>
      </footer>
    </div>
  )
}
