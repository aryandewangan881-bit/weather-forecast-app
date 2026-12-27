import React, { useEffect, useRef, useState } from 'react'
import { Bookmark, ChevronLeft, ChevronRight, Clock, Trash2, X } from 'lucide-react'

function SlidingRow({ children, itemCount }) {
  const trackRef = useRef(null)
  const [canLeft, setCanLeft] = useState(false)
  const [canRight, setCanRight] = useState(false)

  const syncArrows = () => {
    const el = trackRef.current
    if (!el) return
    setCanLeft(el.scrollLeft > 4)
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }

  useEffect(() => {
    syncArrows()
    window.addEventListener('resize', syncArrows)
    return () => window.removeEventListener('resize', syncArrows)
  }, [itemCount])

  const slide = (dir) => {
    const el = trackRef.current
    if (!el) return
    el.scrollBy({ left: dir * 240, behavior: 'smooth' })
  }

  return (
    <div className="slider-wrap">
      {canLeft && (
        <button
          type="button"
          className="slider-arrow"
          onClick={() => slide(-1)}
          aria-label="Scroll left"
        >
          <ChevronLeft size={14} />
        </button>
      )}
      <div className="slider-track" ref={trackRef} onScroll={syncArrows}>
        {children}
      </div>
      {canRight && (
        <button
          type="button"
          className="slider-arrow"
          onClick={() => slide(1)}
          aria-label="Scroll right"
        >
          <ChevronRight size={14} />
        </button>
      )}
    </div>
  )
}

export default function SavedPanel({
  favorites,
  history,
  activeLocation,
  onSelectLocation,
  onRemoveFavorite,
  onClearHistory,
  dbOnline,
}) {
  const isCurrent = (item) =>
    activeLocation &&
    Math.abs(activeLocation.latitude - item.latitude) < 0.05 &&
    Math.abs(activeLocation.longitude - item.longitude) < 0.05

  return (
    <section className="saved-bar">
      <div className="saved-group">
        <span className="saved-heading">
          <Bookmark size={14} /> Saved cities
        </span>
        {!dbOnline ? (
          <span className="saved-empty">Connect PostgreSQL to persist favorites</span>
        ) : favorites.length === 0 ? (
          <span className="saved-empty">Click &ldquo;Save city&rdquo; to pin places here</span>
        ) : (
          <SlidingRow itemCount={favorites.length}>
            {favorites.map((fav) => (
              <div
                key={fav.id}
                className={`place-pill ${isCurrent(fav) ? 'active' : ''}`}
              >
                <button
                  type="button"
                  className="place-pill-btn"
                  onClick={() => onSelectLocation(fav)}
                >
                  {fav.name}
                  {fav.country && <small>{fav.country}</small>}
                </button>
                <button
                  type="button"
                  className="place-pill-x"
                  onClick={() => onRemoveFavorite(fav.id)}
                  aria-label={`Remove ${fav.name}`}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </SlidingRow>
        )}
      </div>

      {dbOnline && history.length > 0 && (
        <div className="saved-group history-group">
          <span className="saved-heading">
            <Clock size={14} /> Recent
            <button
              type="button"
              className="clear-history"
              onClick={onClearHistory}
              title="Clear recent searches"
              aria-label="Clear recent searches"
            >
              <Trash2 size={12} />
            </button>
          </span>
          <SlidingRow itemCount={history.length}>
            {history.map((h) => (
              <button
                key={h.id}
                type="button"
                className={`place-pill plain ${isCurrent(h) ? 'active' : ''}`}
                onClick={() => onSelectLocation(h)}
              >
                {h.name}
              </button>
            ))}
          </SlidingRow>
        </div>
      )}
    </section>
  )
}
