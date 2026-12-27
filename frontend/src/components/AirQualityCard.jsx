import React from 'react'
import { Wind } from 'lucide-react'
import { aqiMeta } from '../utils/formatters'

export default function AirQualityCard({ airQuality }) {
  if (!airQuality) return null
  const meta = aqiMeta(airQuality.usAqi)
  const pct = airQuality.usAqi != null ? Math.min(100, (airQuality.usAqi / 300) * 100) : 0

  const pollutants = [
    { label: 'PM2.5', value: airQuality.pm25, unit: 'µg/m³' },
    { label: 'PM10', value: airQuality.pm10, unit: 'µg/m³' },
    { label: 'O₃', value: airQuality.ozone, unit: 'µg/m³' },
    { label: 'NO₂', value: airQuality.nitrogenDioxide, unit: 'µg/m³' },
    { label: 'SO₂', value: airQuality.sulphurDioxide, unit: 'µg/m³' },
    { label: 'CO', value: airQuality.carbonMonoxide, unit: 'µg/m³' },
  ]

  return (
    <section className="card">
      <div className="card-head">
        <h2>Air quality</h2>
        <span className="aqi-badge" style={{ background: `${meta.color}1a`, color: meta.color }}>
          {airQuality.category}
        </span>
      </div>

      <div className="aqi-main">
        <div className="aqi-number">{airQuality.usAqi ?? '—'}</div>
        <div className="aqi-desc">
          <div className="aqi-sub">
            <Wind size={14} /> US AQI Index
            {airQuality.europeanAqi != null && <span> · EU {airQuality.europeanAqi}</span>}
          </div>
          <p>{meta.advice}</p>
        </div>
      </div>

      <div className="aqi-scale">
        <div className="aqi-marker" style={{ left: `${pct}%`, background: meta.color }} />
      </div>

      <div className="pollutants-grid">
        {pollutants.map((p) => (
          <div key={p.label} className="pollutant">
            <span className="pollutant-label">{p.label}</span>
            <strong>{p.value != null ? `${p.value} ` : '—'}<small>{p.value != null ? p.unit : ''}</small></strong>
          </div>
        ))}
      </div>
    </section>
  )
}
