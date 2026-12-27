import React from 'react'
import { Bookmark, BookmarkCheck, Droplets, RefreshCw, Wind } from 'lucide-react'
import { WeatherIcon } from './WeatherIcon'
import { formatLocalDate, formatTemp, formatWind, skyMood } from '../utils/formatters'

export default function CurrentHero({
  data,
  unit,
  isFavorite,
  onToggleFavorite,
  onRefresh,
  refreshing,
}) {
  const { location, current, daily, cached } = data
  const today = daily?.[0]
  const mood = skyMood(current.iconKey, current.isDay)
  const placeSub = [location.region, location.country].filter(Boolean).join(', ')

  return (
    <section className={`hero-panel mood-${mood}`}>
      <div className="hero-top">
        <div>
          <p className="hero-place-sub">{placeSub || `${location.latitude.toFixed(2)}°, ${location.longitude.toFixed(2)}°`}</p>
          <h1 className="hero-city">{location.name}</h1>
          <p className="hero-time">
            {formatLocalDate(current.localTime)}
            {cached && <span className="cache-tag">Cached</span>}
          </p>
        </div>

        <div className="hero-actions">
          <button
            type="button"
            className={`hero-btn ${isFavorite ? 'saved' : ''}`}
            onClick={onToggleFavorite}
            aria-label={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
          >
            {isFavorite ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
            <span>{isFavorite ? 'Saved' : 'Save city'}</span>
          </button>

          <button
            type="button"
            className="hero-btn icon-sq"
            onClick={onRefresh}
            disabled={refreshing}
            title="Refresh forecast"
            aria-label="Refresh forecast"
          >
            <RefreshCw size={16} className={refreshing ? 'spin' : ''} />
          </button>
        </div>
      </div>

      <div className="hero-body">
        <div className="hero-temp-block">
          <div className="hero-icon-wrap">
            <WeatherIcon iconKey={current.iconKey} size={74} />
          </div>
          <div>
            <div className="hero-temp">
              {formatTemp(current.temperatureC, unit, false)}
              <span className="hero-deg">°{unit}</span>
            </div>
            <p className="hero-condition">{current.condition}</p>
          </div>
        </div>

        <div className="hero-summary-stats">
          <div className="hero-mini">
            <span className="hero-mini-label">Feels like</span>
            <strong>{formatTemp(current.feelsLikeC, unit)}</strong>
          </div>
          {today && (
            <div className="hero-mini">
              <span className="hero-mini-label">High / Low</span>
              <strong>
                {formatTemp(today.tempMaxC, unit)} / {formatTemp(today.tempMinC, unit)}
              </strong>
            </div>
          )}
          <div className="hero-mini">
            <span className="hero-mini-label">
              <Droplets size={13} /> Humidity
            </span>
            <strong>{current.humidity}%</strong>
          </div>
          <div className="hero-mini">
            <span className="hero-mini-label">
              <Wind size={13} /> Wind
            </span>
            <strong>{formatWind(current.windSpeedKmh, unit)}</strong>
          </div>
        </div>
      </div>
    </section>
  )
}
