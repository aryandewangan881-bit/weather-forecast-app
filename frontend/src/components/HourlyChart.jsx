import React, { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { WeatherIcon } from './WeatherIcon'
import { cToF, formatHour, formatTemp } from '../utils/formatters'

const MODES = [
  { id: 'temp', label: 'Temperature' },
  { id: 'rain', label: 'Rain %' },
  { id: 'humidity', label: 'Humidity %' },
  { id: 'wind', label: 'Wind' },
]

export default function HourlyChart({ hourly = [], unit }) {
  const [mode, setMode] = useState('temp')

  const chartData = useMemo(
    () =>
      hourly.map((h) => ({
        time: formatHour(h.time),
        temp: unit === 'F' ? Math.round(cToF(h.temperatureC)) : Math.round(h.temperatureC),
        rain: h.precipitationChance,
        humidity: h.humidity,
        wind: unit === 'F' ? Number((h.windSpeedKmh * 0.621371).toFixed(1)) : Math.round(h.windSpeedKmh),
      })),
    [hourly, unit]
  )

  const suffix =
    mode === 'temp' ? `°${unit}` : mode === 'wind' ? (unit === 'F' ? ' mph' : ' km/h') : '%'

  return (
    <section className="card">
      <div className="card-head">
        <h2>Next 24 hours</h2>
        <div className="segmented" role="tablist" aria-label="Hourly chart metric">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              className={`seg-btn ${mode === m.id ? 'active' : ''}`}
              onClick={() => setMode(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="chart-box">
        <ResponsiveContainer width="100%" height={230}>
          {mode === 'rain' ? (
            <BarChart data={chartData} margin={{ top: 12, right: 12, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid)" vertical={false} />
              <XAxis dataKey="time" tick={{ fontSize: 11, fill: 'var(--ink-faint)' }} tickLine={false} axisLine={false} interval={2} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--ink-faint)' }} tickLine={false} axisLine={false} domain={[0, 100]} unit="%" />
              <Tooltip
                contentStyle={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: 'var(--ink)',
                }}
                formatter={(val) => [`${val}${suffix}`, 'Rain chance']}
              />
              <Bar dataKey="rain" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          ) : (
            <AreaChart data={chartData} margin={{ top: 12, right: 12, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="metricGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={mode === 'humidity' ? '#0ea5e9' : mode === 'wind' ? '#14b8a6' : '#ea580c'} stopOpacity={0.28} />
                  <stop offset="95%" stopColor={mode === 'humidity' ? '#0ea5e9' : mode === 'wind' ? '#14b8a6' : '#ea580c'} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--grid)" vertical={false} />
              <XAxis dataKey="time" tick={{ fontSize: 11, fill: 'var(--ink-faint)' }} tickLine={false} axisLine={false} interval={2} />
              <YAxis
                tick={{ fontSize: 11, fill: 'var(--ink-faint)' }}
                tickLine={false}
                axisLine={false}
                domain={mode === 'humidity' ? [0, 100] : ['auto', 'auto']}
              />
              <Tooltip
                contentStyle={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: 'var(--ink)',
                }}
                formatter={(val) => [`${val}${suffix}`, MODES.find((m) => m.id === mode)?.label]}
              />
              <Area
                type="monotone"
                dataKey={mode}
                stroke={mode === 'humidity' ? '#0ea5e9' : mode === 'wind' ? '#14b8a6' : '#ea580c'}
                strokeWidth={2.2}
                fillOpacity={1}
                fill="url(#metricGrad)"
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>

      <div className="hourly-strip" aria-label="Hourly summary strip">
        {hourly.slice(0, 16).map((h, i) => (
          <div key={h.time} className="hour-pill">
            <span className="hour-time">{i === 0 ? 'Now' : formatHour(h.time)}</span>
            <WeatherIcon iconKey={h.iconKey} size={20} className="hour-icon" />
            <strong className="hour-temp">{formatTemp(h.temperatureC, unit)}</strong>
            <span className="hour-rain">{h.precipitationChance}%</span>
          </div>
        ))}
      </div>
    </section>
  )
}
