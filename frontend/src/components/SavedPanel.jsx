import React from 'react'
import { Bookmark, Clock, Trash2, X } from 'lucide-react'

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
          <div className="pill-row">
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
          </div>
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
          <div className="pill-row">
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
          </div>
        </div>
      )}
    </section>
  )
}
