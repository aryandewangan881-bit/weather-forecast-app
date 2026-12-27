import React, { useEffect, useRef, useState } from 'react'
import { Loader2, LocateFixed, MapPin, Moon, Search, Sun, X } from 'lucide-react'
import { searchCities } from '../api/weatherApi'

export default function Header({
  onSelectLocation,
  onUseCurrentLocation,
  locating,
  unit,
  onToggleUnit,
  theme,
  onToggleTheme,
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [open, setOpen] = useState(false)
  const boxRef = useRef(null)

  useEffect(() => {
    const onOutside = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [])

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      setResults([])
      setSearching(false)
      return
    }
    const timer = setTimeout(async () => {
      setSearching(true)
      try {
        const list = await searchCities(trimmed)
        setResults(list || [])
        setOpen(true)
      } catch {
        setResults([])
      } finally {
        setSearching(false)
      }
    }, 280)
    return () => clearTimeout(timer)
  }, [query])

  const handlePick = (city) => {
    setQuery('')
    setResults([])
    setOpen(false)
    onSelectLocation(city)
  }

  return (
    <header className="topbar">
      <div className="container topbar-inner">
        <div className="brand-mark">
          <span className="brand-dot" aria-hidden="true" />
          <span className="brand-name">SkyPulse</span>
        </div>

        <div className="search-wrap" ref={boxRef}>
          <div className="search-box">
            <Search size={17} className="search-icon" aria-hidden="true" />
            <input
              type="text"
              value={query}
              onFocus={() => results.length > 0 && setOpen(true)}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any city, town, or village..."
              aria-label="Search city"
            />
            {searching && <Loader2 size={16} className="spin search-right" />}
            {!searching && query && (
              <button
                type="button"
                className="clear-search"
                onClick={() => {
                  setQuery('')
                  setResults([])
                  setOpen(false)
                }}
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {open && (
            <div className="search-dropdown" role="listbox" aria-label="Matching places">
              {results.length === 0 ? (
                <div className="dropdown-empty">No matching places found.</div>
              ) : (
                results.map((city, idx) => (
                  <button
                    key={`${city.latitude}-${city.longitude}-${idx}`}
                    type="button"
                    className="dropdown-item"
                    onClick={() => handlePick(city)}
                  >
                    <MapPin size={15} className="muted-icon" />
                    <span className="dropdown-main">{city.name}</span>
                    <span className="dropdown-sub">
                      {[city.region, city.country].filter(Boolean).join(', ')}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="topbar-controls">
          <button
            type="button"
            className="ctrl-btn"
            onClick={onUseCurrentLocation}
            disabled={locating}
            title="Use my current location"
            aria-label="Use my current location"
          >
            {locating ? <Loader2 size={16} className="spin" /> : <LocateFixed size={16} />}
            <span className="ctrl-label">Locate</span>
          </button>

          <button
            type="button"
            className="ctrl-btn unit-btn"
            onClick={onToggleUnit}
            aria-label={`Switch temperature unit to ${unit === 'C' ? 'Fahrenheit' : 'Celsius'}`}
            title="Toggle °C / °F"
          >
            <span className={unit === 'C' ? 'unit-active' : 'unit-dim'}>°C</span>
            <span className="unit-sep">/</span>
            <span className={unit === 'F' ? 'unit-active' : 'unit-dim'}>°F</span>
          </button>

          <button
            type="button"
            className="ctrl-btn icon-only"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            title="Toggle theme"
          >
            {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          </button>
        </div>
      </div>
    </header>
  )
}
