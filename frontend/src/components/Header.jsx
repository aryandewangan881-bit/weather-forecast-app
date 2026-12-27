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
  const [searchError, setSearchError] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const boxRef = useRef(null)
  const requestSeq = useRef(0)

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
      setSearchError('')
      setSearching(false)
      setActiveIndex(-1)
      if (trimmed.length === 0) setOpen(false)
      return
    }

    const seq = ++requestSeq.current
    setOpen(true)
    setSearching(true)
    setSearchError('')

    const timer = setTimeout(async () => {
      try {
        const list = await searchCities(trimmed)
        if (seq !== requestSeq.current) return
        const items = Array.isArray(list) ? list : []
        setResults(items)
        setActiveIndex(items.length > 0 ? 0 : -1)
        setOpen(true)
      } catch {
        if (seq !== requestSeq.current) return
        setResults([])
        setActiveIndex(-1)
        setSearchError('Could not reach search service. Check backend on port 8080.')
      } finally {
        if (seq === requestSeq.current) setSearching(false)
      }
    }, 150)

    return () => clearTimeout(timer)
  }, [query])

  const handlePick = (city) => {
    setQuery('')
    setResults([])
    setSearchError('')
    setActiveIndex(-1)
    setOpen(false)
    onSelectLocation(city)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const trimmed = query.trim()
    if (trimmed.length < 2) return

    if (results.length > 0) {
      const target = activeIndex >= 0 && activeIndex < results.length ? results[activeIndex] : results[0]
      handlePick(target)
      return
    }

    setSearching(true)
    setSearchError('')
    try {
      const list = await searchCities(trimmed)
      if (Array.isArray(list) && list.length > 0) {
        handlePick(list[0])
      } else {
        setResults([])
        setOpen(true)
      }
    } catch {
      setSearchError('Could not reach search service. Check backend on port 8080.')
      setOpen(true)
    } finally {
      setSearching(false)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!open && results.length > 0) {
        setOpen(true)
        setActiveIndex(0)
      } else if (results.length > 0) {
        setActiveIndex((prev) => (prev + 1) % results.length)
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (results.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1))
      }
    } else if (e.key === 'Escape') {
      setOpen(false)
      setActiveIndex(-1)
    }
  }

  return (
    <header className="topbar">
      <div className="container topbar-inner">
        <div className="brand-mark">
          <span className="brand-dot" aria-hidden="true" />
          <span className="brand-name">SkyPulse</span>
        </div>

        <form className="search-wrap" ref={boxRef} onSubmit={handleSubmit}>
          <div className="search-box">
            <Search size={17} className="search-icon" aria-hidden="true" />
            <input
              type="text"
              value={query}
              autoComplete="off"
              onFocus={() => query.trim().length >= 2 && setOpen(true)}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search city, village, or 6-digit pincode..."
              aria-label="Search city"
              aria-autocomplete="list"
              aria-expanded={open}
            />
            {searching && <Loader2 size={16} className="spin search-right" />}
            {!searching && query && (
              <button
                type="button"
                className="clear-search"
                onClick={() => {
                  setQuery('')
                  setResults([])
                  setSearchError('')
                  setActiveIndex(-1)
                  setOpen(false)
                }}
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {open && query.trim().length >= 2 && (
            <div className="search-dropdown" role="listbox" aria-label="Matching places">
              {searching && results.length === 0 ? (
                <div className="dropdown-empty">Searching matching places...</div>
              ) : searchError ? (
                <div className="dropdown-empty dropdown-error">{searchError}</div>
              ) : results.length === 0 ? (
                <div className="dropdown-empty">No matching places found for &ldquo;{query.trim()}&rdquo;.</div>
              ) : (
                results.map((city, idx) => (
                  <button
                    key={`${city.latitude}-${city.longitude}-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={idx === activeIndex}
                    className={`dropdown-item ${idx === activeIndex ? 'active' : ''}`}
                    onMouseEnter={() => setActiveIndex(idx)}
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
        </form>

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
