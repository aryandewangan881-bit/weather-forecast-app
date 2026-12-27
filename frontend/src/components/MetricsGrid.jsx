import React from 'react'
import {
  Cloud,
  CloudRain,
  Compass,
  Droplets,
  Eye,
  Gauge,
  SunMedium,
  Thermometer,
} from 'lucide-react'
import {
  compassDirection,
  formatTemp,
  formatWind,
  humidityLabel,
  uvLabel,
} from '../utils/formatters'

export default function MetricsGrid({ current, unit }) {
  const uv = uvLabel(current.uvIndex)
  const items = [
    {
      icon: Droplets,
      label: 'Humidity',
      value: `${current.humidity}%`,
      note: humidityLabel(current.humidity),
      bar: current.humidity,
    },
    {
      icon: Thermometer,
      label: 'Dew Point',
      value: formatTemp(current.dewPointC, unit),
      note: current.dewPointC > 20 ? 'Muggy feel' : current.dewPointC > 12 ? 'Pleasant' : 'Crisp & dry',
    },
    {
      icon: Compass,
      label: 'Wind & Gusts',
      value: formatWind(current.windSpeedKmh, unit),
      note: `${compassDirection(current.windDirectionDeg)} (${current.windDirectionDeg}°) · Gusts ${formatWind(current.windGustKmh, unit)}`,
    },
    {
      icon: Gauge,
      label: 'Pressure',
      value: `${Math.round(current.pressureHpa)} hPa`,
      note: current.pressureHpa > 1018 ? 'High pressure' : current.pressureHpa < 1008 ? 'Low pressure' : 'Normal range',
    },
    {
      icon: Eye,
      label: 'Visibility',
      value: `${current.visibilityKm.toFixed(1)} km`,
      note: current.visibilityKm >= 10 ? 'Clear sightlines' : current.visibilityKm >= 4 ? 'Light haze' : 'Reduced visibility',
    },
    {
      icon: SunMedium,
      label: 'UV Index',
      value: current.uvIndex.toFixed(1),
      note: uv.text,
      bar: Math.min(100, (current.uvIndex / 11) * 100),
    },
    {
      icon: CloudRain,
      label: 'Precipitation',
      value: `${current.precipitationMm.toFixed(1)} mm`,
      note: current.precipitationMm > 0 ? 'Active rainfall' : 'Dry right now',
    },
    {
      icon: Cloud,
      label: 'Cloud Cover',
      value: `${current.cloudCover}%`,
      note: current.cloudCover < 25 ? 'Mostly clear' : current.cloudCover < 75 ? 'Scattered clouds' : 'Overcast sky',
      bar: current.cloudCover,
    },
  ]

  return (
    <section className="card">
      <div className="card-head">
        <h2>Atmospheric details</h2>
        <span className="card-meta">Live conditions</span>
      </div>

      <div className="metrics-grid">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <div key={item.label} className="metric-tile">
              <div className="metric-label">
                <Icon size={15} />
                <span>{item.label}</span>
              </div>
              <div className="metric-value">{item.value}</div>
              {item.bar != null && (
                <div className="metric-bar">
                  <div className="metric-bar-fill" style={{ width: `${item.bar}%` }} />
                </div>
              )}
              <div className="metric-note">{item.note}</div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
