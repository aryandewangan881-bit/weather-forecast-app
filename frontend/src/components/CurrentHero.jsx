import React, { useRef } from 'react'
import { Bookmark, BookmarkCheck, ChevronLeft, ChevronRight, Droplets, RefreshCw, Wind } from 'lucide-react'
import { WeatherIcon } from './WeatherIcon'
import { formatLocalDate, formatTemp, formatWind, skyMood } from '../utils/formatters'

export default function CurrentHero({
  data,
  unit,
  isFavorite,
  onToggleFavorite,
  onRefresh,
  refreshing,
  favorites = [],
  activeFavIndex = -1,
  onJumpFavorite,
  onStepFavorite,
  slideDir = '',
}) {
  const { location, current, daily, cached } = data
  const today = daily?.[0]
  const mood = skyMood(current.iconKey, current.isDay)
  const placeSub = [location.region, location.country].filter(Boolean).join(', ')
  const canSwipe = favorites.length > 1

  const pointerStartX = useRef(null)

  const handlePointerDown = (e) => {
    if (!canSwipe) return
    if (e.target.closest('button, a')) return
    pointerStartX.current = e.clientX
  }

  const handlePointerUp = (e) => {
    if (!canSwipe || pointerStartX.current == null) return
    const dx = e.clientX - pointerStartX.current
    pointerStartX.current = null
    if (Math.abs(dx) >= 55) {
      onStepFavorite(dx < 0 ? 1 : -1)
    }
  }

  const handleTouchStart = (e) => {
    if (!canSwipe) return
    if (e.target.closest('button, a')) return
    pointerStartX.current = e.touches[0]?.clientX ?? null
  }

  const handleTouchEnd = (e) => {
    if (!canSwipe || pointerStartX.current == null) return
    const endX = e.changedTouches[0]?.clientX ?? pointerStartX.current
    const dx = endX - pointerStartX.current
    pointerStartX.current = null
    if (Math.abs(dx) >= 50) {
      onStepFavorite(dx < 0 ? 1 : -1)
    }
  }

  return (
    <section
      className={`hero-panel mood-${mood} ${canSwipe ? 'swipeable' : ''} ${refreshing ? 'is-refreshing' : ''} ${slideDir ? `slide-${slideDir}` : ''}`}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => { pointerStartX.current = null }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {canSwipe && (
        <>
          <button
            type="button"
            className="hero-pager prev"
            onClick={() => onStepFavorite(-1)}
            aria-label="Previous saved city"
            title="Previous saved city (←)"
          >
            <ChevronLeft size={20} />
          </button>
          <button
            type="button"
            className="hero-pager next"
            onClick={() => onStepFavorite(1)}
            aria-label="Next saved city"
            title="Next saved city (→)"
          >
            <ChevronRight size={20} />
          </button>
        </>
      )}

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
            <RefreshCw size={16} className={refreshing ? 'spin-once' : ''} />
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

      {canSwipe && (
        <div className="hero-dots" role="tablist" aria-label="Switch saved city">
          {favorites.map((fav, idx) => (
            <button
              key={fav.id}
              type="button"
              role="tab"
              aria-selected={idx === activeFavIndex}
              aria-label={`View ${fav.name}`}
              title={fav.name}
              className={`hero-dot ${idx === activeFavIndex ? 'active' : ''}`}
              onClick={() => onJumpFavorite(idx)}
            />
          ))}
        </div>
      )}
    </section>
  )
}
