import React from 'react'
import { Droplets, Wind } from 'lucide-react'
import { WeatherIcon } from './WeatherIcon'
import { formatDayLabel, formatTemp, formatWind } from '../utils/formatters'

export default function DailyForecast({ daily = [], unit }) {
  if (!daily.length) return null

  const minAll = Math.min(...daily.map((d) => d.tempMinC))
  const maxAll = Math.max(...daily.map((d) => d.tempMaxC))
  const span = Math.max(1, maxAll - minAll)

  return (
    <section className="card">
      <div className="card-head">
        <h2>7-day forecast</h2>
        <span className="card-meta">Range, rain &amp; wind</span>
      </div>

      <div className="daily-list">
        {daily.map((d, idx) => {
          const leftPct = ((d.tempMinC - minAll) / span) * 100
          const widthPct = Math.max(6, ((d.tempMaxC - d.tempMinC) / span) * 100)
          return (
            <div key={d.date} className="daily-row">
              <div className="daily-day">
                <strong>{formatDayLabel(d.date, idx)}</strong>
                <span>{d.condition}</span>
              </div>

              <div className="daily-icon">
                <WeatherIcon iconKey={d.iconKey} size={22} />
              </div>

              <div className="daily-extra">
                <span title="Rain chance">
                  <Droplets size={13} /> {d.precipitationChanceMax}%
                </span>
                <span title="Max wind">
                  <Wind size={13} /> {formatWind(d.windSpeedMaxKmh, unit)}
                </span>
              </div>

              <div className="daily-range">
                <span className="range-low">{formatTemp(d.tempMinC, unit)}</span>
                <div className="range-track">
                  <div
                    className="range-fill"
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  />
                </div>
                <span className="range-high">{formatTemp(d.tempMaxC, unit)}</span>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
