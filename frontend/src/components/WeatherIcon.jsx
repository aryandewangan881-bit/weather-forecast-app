import React from 'react'
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
} from 'lucide-react'

export function WeatherIcon({ iconKey = 'partly-day', size = 24, className = '' }) {
  const props = { size, className, strokeWidth: 1.75 }
  switch (iconKey) {
    case 'clear-day':
      return <Sun {...props} />
    case 'clear-night':
      return <Moon {...props} />
    case 'partly-day':
      return <CloudSun {...props} />
    case 'partly-night':
      return <CloudMoon {...props} />
    case 'cloudy':
      return <Cloud {...props} />
    case 'fog':
      return <CloudFog {...props} />
    case 'drizzle':
      return <CloudDrizzle {...props} />
    case 'rain':
    case 'heavy-rain':
    case 'sleet':
      return <CloudRain {...props} />
    case 'snow':
      return <CloudSnow {...props} />
    case 'thunder':
      return <CloudLightning {...props} />
    default:
      return <CloudSun {...props} />
  }
}
