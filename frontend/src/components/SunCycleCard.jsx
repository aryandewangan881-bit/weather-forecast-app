import React from 'react'
import { Sunrise, Sunset } from 'lucide-react'
import { formatTimeClock, sunProgress } from '../utils/formatters'

export default function SunCycleCard({ localTime, today }) {
  if (!today) return null
  const p = sunProgress(localTime, today.sunrise, today.sunset)
  const angle = Math.PI * (1 - p)
  const cx = 130 + Math.cos(angle) * 100
  const cy = 112 - Math.sin(angle) * 86

  return (
    <section className="card">
      <div className="card-head">
        <h2>Sun cycle</h2>
        <span className="card-meta">Daylight arc</span>
      </div>

      <svg viewBox="0 0 260 128" className="sun-arc" role="img" aria-label="Sun position between sunrise and sunset">
        <line x1="20" y1="112" x2="240" y2="112" stroke="var(--border)" strokeWidth="1.5" />
        <path
          d="M 30 112 A 100 86 0 0 1 230 112"
          fill="none"
          stroke="var(--border)"
          strokeWidth="2"
          strokeDasharray="5 5"
        />
        {p > 0 && p < 1 && (
          <circle cx={cx} cy={cy} r="9" fill="#f59e0b" />
        )}
        <circle cx={cx} cy={cy} r="15" fill="#f59e0b" opacity="0.2" />
      </svg>

      <div className="sun-times">
        <div>
          <span className="sun-label">
            <Sunrise size={14} /> Sunrise
          </span>
          <strong>{formatTimeClock(today.sunrise)}</strong>
        </div>
        <div style={{ textAlign: 'right' }}>
          <span className="sun-label" style={{ justifyContent: 'flex-end' }}>
            Sunset <Sunset size={14} />
          </span>
          <strong>{formatTimeClock(today.sunset)}</strong>
        </div>
      </div>
    </section>
  )
}
