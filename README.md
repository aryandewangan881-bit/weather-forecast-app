# SkyPulse — Live Weather Forecasting Platform

- **Live Demo (GitHub Pages):** https://aryandewangan881-bit.github.io/weather-forecast-app/
  *(Runs standalone in the browser with live Open-Meteo, Photon, India Post & Nominatim APIs + `localStorage` saved cities when hosted statically; connects to the Spring Boot + PostgreSQL backend locally or when `VITE_API_BASE` is configured.)*

A full-stack weather forecasting web application built with **Java 21+ / Spring Boot**, **PostgreSQL**, and **React.js (Vite)**, powered by the free **Open-Meteo** APIs (live global weather, 24-hour & 7-day forecasts, geocoding search, and Air Quality Index — no API key required).

---

## Features

- **Global City, Village & Indian Pincode Search:** Live autocomplete covering major cities (Open-Meteo Geocoding), small Indian villages & localities (OpenStreetMap Nominatim fallback), and **6-digit Indian pincodes** (India Post API + Nominatim coordinates, e.g., `493221` → `Birgaon`, `Dharsiwa`, `Kurra`, etc.) with keyboard navigation (`↑`/`↓`/`Enter`).
- **Current Location (GPS):** One-click browser geolocation fetch.
- **Complete Live Weather Details:**
  - Temperature, *Feels Like*, High / Low, local time, condition label & adaptive sky mood header
  - **Humidity**, Dew Point (calculated via the Magnus formula), Wind Speed & Gusts + Compass Direction, Barometric Pressure (`hPa`), Visibility (`km`), **UV Index**, Precipitation (`mm`), and Cloud Cover (`%`)
- **24-Hour Interactive Charts (Recharts):** Switch between **Temperature**, **Rain Chance %**, **Humidity %**, and **Wind**, plus a scrollable hourly strip.
- **7-Day Forecast:** Daily condition icon, min/max temperature range bars, rain probability, and max wind speed.
- **Air Quality Index (AQI):** US & European AQI score with guidance banner and pollutant breakdown (`PM2.5`, `PM10`, `O₃`, `NO₂`, `SO₂`, `CO`).
- **Sun Cycle Arc:** Visual SVG progress arc between sunrise and sunset.
- **PostgreSQL Persistence:**
  - **Saved Favorite Cities** (`favorite_locations` table with coordinate deduplication)
  - **Recent Search History** (`search_history` table)
- **Built-in Response Caching:** Thread-safe 10-minute TTL cache in `OpenMeteoService` to keep repeat lookups fast and polite to the upstream API.
- **UX Polish:** °C / °F unit toggle, Light / Dark theme toggle, responsive mobile layout, loading & clear error banners.

---

## Architecture

```mermaid
flowchart LR
    U[User Browser] --> FE[React.js + Vite<br/>localhost:5173]
    FE -->|/api/** proxy| BE[Spring Boot REST API<br/>localhost:8080]
    BE -->|10-min TTL Cache| OM[Open-Meteo APIs<br/>Forecast · Geocoding · Air Quality]
    BE -->|Spring Data JPA| PG[(PostgreSQL<br/>weather_db)]
```

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Backend | Java 21+, Spring Boot 4.1.4 (`webmvc`, `data-jpa`, `validation`, `cache`), Maven Wrapper |
| Database | PostgreSQL (with optional `h2` in-memory Spring profile for zero-DB quick tests) |
| External API | Open-Meteo Forecast, Geocoding & Air Quality APIs (no API key needed) |
| Frontend | React 18, Vite 5, Recharts, Lucide React |
| Infrastructure | Docker Compose (PostgreSQL 16 service) |

---

## REST API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/weather/health` | Service health check |
| `GET` | `/api/weather/search?q={query}` | Live global city autocomplete |
| `GET` | `/api/weather/forecast?lat={lat}&lon={lon}&name={name}&region={region}&country={country}` | Current weather, 24h hourly, 7-day daily, and AQI |
| `GET` | `/api/favorites` | List saved favorite cities |
| `POST` | `/api/favorites` | Save a favorite city (validated & deduplicated) |
| `DELETE` | `/api/favorites/{id}` | Remove a saved favorite city |
| `GET` | `/api/history?limit=8` | List recent city searches |
| `DELETE` | `/api/history` | Clear recent search history |

---

## Getting Started

### 1. Start PostgreSQL

**Option A — Using your local PostgreSQL:**
Create a database named `weather_db`:
```sql
CREATE DATABASE weather_db;
```

**Option B — Using Docker Compose:**
```bash
docker compose up -d
```

*(Override connection details anytime with env vars `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`.)*

### 2. Run the Spring Boot Backend

```bash
cd backend
# Windows (PowerShell)
.\mvnw.cmd spring-boot:run
# macOS / Linux
./mvnw spring-boot:run
```

> **Quick demo without PostgreSQL:** run with the built-in H2 profile:
> ```bash
> .\mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=h2
> ```

Backend starts on **`http://localhost:8080`**.

### 3. Run the React Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend starts on **`http://localhost:5173`** and proxies `/api` requests to `http://localhost:8080`.

---

## Project Structure

```text
weather-forecast-app/
├── backend/
│   ├── mvnw, mvnw.cmd, pom.xml
│   └── src/main/
│       ├── java/com/aryan/weather/
│       │   ├── config/          # RestClient & CORS config
│       │   ├── controller/      # Weather, Favorites & History controllers
│       │   ├── dto/             # Typed Java record DTOs
│       │   ├── entity/          # FavoriteLocation & SearchHistory JPA entities
│       │   ├── exception/       # GlobalExceptionHandler & custom exceptions
│       │   ├── repository/      # Spring Data JPA repositories
│       │   └── service/         # OpenMeteoService, WeatherCodeMapper, Favorites, History
│       └── resources/
│           ├── application.properties      # PostgreSQL config
│           └── application-h2.properties   # Optional H2 profile
├── frontend/
│   ├── index.html, package.json, vite.config.js
│   └── src/
│       ├── api/weatherApi.js
│       ├── utils/formatters.js
│       ├── components/          # Header, CurrentHero, HourlyChart, DailyForecast, AirQualityCard, SunCycleCard, MetricsGrid, SavedPanel
│       ├── App.jsx
│       └── index.css
├── docker-compose.yml
└── README.md
```

---

## Running Tests

```bash
cd backend
.\mvnw.cmd test
```

*(Tests run against the `h2` Spring profile so they pass without requiring an active PostgreSQL server.)*
