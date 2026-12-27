package com.aryan.weather.service;

import com.aryan.weather.dto.LocationDto;
import com.aryan.weather.dto.WeatherResponseDto;
import com.aryan.weather.dto.WeatherResponseDto.AirQualityDto;
import com.aryan.weather.dto.WeatherResponseDto.CurrentWeatherDto;
import com.aryan.weather.dto.WeatherResponseDto.DailyForecastDto;
import com.aryan.weather.dto.WeatherResponseDto.HourlyForecastDto;
import com.aryan.weather.exception.WeatherApiException;
import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

@Service
public class OpenMeteoService {

    private final RestClient restClient;
    private final String forecastUrl;
    private final String airQualityUrl;
    private final String geocodingUrl;
    private final Duration cacheTtl;

    private final Map<String, CacheEntry> forecastCache = new ConcurrentHashMap<>();

    public OpenMeteoService(
            RestClient restClient,
            @Value("${app.weather.forecast-url}") String forecastUrl,
            @Value("${app.weather.air-quality-url}") String airQualityUrl,
            @Value("${app.weather.geocoding-url}") String geocodingUrl,
            @Value("${app.weather.cache-ttl-minutes:10}") long cacheTtlMinutes
    ) {
        this.restClient = restClient;
        this.forecastUrl = forecastUrl;
        this.airQualityUrl = airQualityUrl;
        this.geocodingUrl = geocodingUrl;
        this.cacheTtl = Duration.ofMinutes(cacheTtlMinutes);
    }

    public List<LocationDto> searchLocations(String query) {
        String cleaned = query == null ? "" : query.trim();
        if (cleaned.length() < 2) {
            return List.of();
        }

        URI uri = UriComponentsBuilder.fromUriString(geocodingUrl)
                .queryParam("name", cleaned)
                .queryParam("count", 8)
                .queryParam("language", "en")
                .queryParam("format", "json")
                .build()
                .encode()
                .toUri();

        try {
            GeocodingPayload payload = restClient.get()
                    .uri(uri)
                    .retrieve()
                    .body(GeocodingPayload.class);

            if (payload == null || payload.results() == null) {
                return List.of();
            }

            return payload.results().stream()
                    .map(r -> new LocationDto(
                            r.name(),
                            r.admin1() == null ? "" : r.admin1(),
                            r.country() == null ? "" : r.country(),
                            r.country_code() == null ? "" : r.country_code(),
                            r.latitude(),
                            r.longitude(),
                            r.timezone() == null ? "UTC" : r.timezone()
                    ))
                    .toList();
        } catch (Exception ex) {
            throw new WeatherApiException("Could not search locations right now. Please try again.", ex);
        }
    }

    public WeatherResponseDto getForecast(double lat, double lon, String name, String region, String country) {
        String cacheKey = String.format(Locale.ROOT, "%.2f,%.2f", lat, lon);
        CacheEntry existing = forecastCache.get(cacheKey);
        if (existing != null && Instant.now().isBefore(existing.expiresAt())) {
            WeatherResponseDto prev = existing.payload();
            LocationDto loc = new LocationDto(
                    name != null && !name.isBlank() ? name : prev.location().name(),
                    region != null && !region.isBlank() ? region : prev.location().region(),
                    country != null && !country.isBlank() ? country : prev.location().country(),
                    prev.location().countryCode(),
                    lat,
                    lon,
                    prev.location().timezone()
            );
            return new WeatherResponseDto(loc, prev.current(), prev.airQuality(), prev.hourly(), prev.daily(), true, prev.fetchedAt());
        }

        ForecastPayload forecast = fetchForecastPayload(lat, lon);
        AirQualityDto airQuality = fetchAirQualitySafe(lat, lon);

        String resolvedTimezone = forecast.timezone() != null ? forecast.timezone() : "UTC";
        LocationDto location = new LocationDto(
                (name == null || name.isBlank()) ? "Selected Location" : name.trim(),
                region == null ? "" : region.trim(),
                country == null ? "" : country.trim(),
                "",
                lat,
                lon,
                resolvedTimezone
        );

        CurrentPayload cur = forecast.current();
        boolean isDay = cur.is_day() != null && cur.is_day() == 1;
        int curCode = intOrZero(cur.weather_code());
        WeatherCodeMapper.WeatherMeta curMeta = WeatherCodeMapper.map(curCode, isDay);

        List<HourlyForecastDto> hourlyList = buildHourlyList(forecast.hourly(), cur.time());
        double currentUv = hourlyList.isEmpty() ? 0.0 : hourlyList.get(0).uvIndex();
        double currentDewPoint = computeDewPoint(numOrZero(cur.temperature_2m()), intOrZero(cur.relative_humidity_2m()));
        double currentVisibilityKm = findCurrentVisibilityKm(forecast.hourly(), cur.time());

        CurrentWeatherDto currentDto = new CurrentWeatherDto(
                round1(numOrZero(cur.temperature_2m())),
                round1(numOrZero(cur.apparent_temperature())),
                intOrZero(cur.relative_humidity_2m()),
                round1(currentDewPoint),
                round1(numOrZero(cur.precipitation())),
                intOrZero(cur.cloud_cover()),
                round1(numOrZero(cur.pressure_msl())),
                round1(currentVisibilityKm),
                round1(numOrZero(cur.wind_speed_10m())),
                intOrZero(cur.wind_direction_10m()),
                round1(numOrZero(cur.wind_gusts_10m())),
                round1(currentUv),
                isDay,
                curCode,
                curMeta.label(),
                curMeta.iconKey(),
                cur.time() != null ? cur.time() : LocalDateTime.now().toString()
        );

        List<DailyForecastDto> dailyList = buildDailyList(forecast.daily());
        WeatherResponseDto response = new WeatherResponseDto(
                location,
                currentDto,
                airQuality,
                hourlyList,
                dailyList,
                false,
                Instant.now().toString()
        );

        forecastCache.put(cacheKey, new CacheEntry(response, Instant.now().plus(cacheTtl)));
        evictExpired();
        return response;
    }

    private ForecastPayload fetchForecastPayload(double lat, double lon) {
        URI uri = UriComponentsBuilder.fromUriString(forecastUrl)
                .queryParam("latitude", lat)
                .queryParam("longitude", lon)
                .queryParam("current", "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m")
                .queryParam("hourly", "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,visibility,wind_speed_10m,uv_index,is_day")
                .queryParam("daily", "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,relative_humidity_2m_mean")
                .queryParam("timezone", "auto")
                .queryParam("forecast_days", 7)
                .build()
                .encode()
                .toUri();

        try {
            ForecastPayload payload = restClient.get()
                    .uri(uri)
                    .retrieve()
                    .body(ForecastPayload.class);
            if (payload == null || payload.current() == null) {
                throw new WeatherApiException("Weather provider returned an empty response.");
            }
            return payload;
        } catch (WeatherApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new WeatherApiException("Unable to fetch live weather data right now. Please try again.", ex);
        }
    }

    private AirQualityDto fetchAirQualitySafe(double lat, double lon) {
        try {
            URI uri = UriComponentsBuilder.fromUriString(airQualityUrl)
                    .queryParam("latitude", lat)
                    .queryParam("longitude", lon)
                    .queryParam("current", "us_aqi,european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone")
                    .queryParam("timezone", "auto")
                    .build()
                    .encode()
                    .toUri();

            AirQualityPayload payload = restClient.get()
                    .uri(uri)
                    .retrieve()
                    .body(AirQualityPayload.class);

            if (payload == null || payload.current() == null) {
                return new AirQualityDto(null, null, "Unavailable", null, null, null, null, null, null);
            }
            AirQualityCurrent c = payload.current();
            return new AirQualityDto(
                    c.us_aqi(),
                    c.european_aqi(),
                    WeatherCodeMapper.aqiCategory(c.us_aqi()),
                    roundNullable(c.pm2_5()),
                    roundNullable(c.pm10()),
                    roundNullable(c.ozone()),
                    roundNullable(c.nitrogen_dioxide()),
                    roundNullable(c.sulphur_dioxide()),
                    roundNullable(c.carbon_monoxide())
            );
        } catch (Exception ex) {
            return new AirQualityDto(null, null, "Unavailable", null, null, null, null, null, null);
        }
    }

    private List<HourlyForecastDto> buildHourlyList(HourlyPayload hourly, String currentTime) {
        List<HourlyForecastDto> list = new ArrayList<>();
        if (hourly == null || hourly.time() == null || hourly.time().isEmpty()) {
            return list;
        }
        String hourPrefix = (currentTime != null && currentTime.length() >= 13)
                ? currentTime.substring(0, 13)
                : "";
        int startIdx = 0;
        if (!hourPrefix.isEmpty()) {
            for (int i = 0; i < hourly.time().size(); i++) {
                if (hourly.time().get(i).startsWith(hourPrefix)) {
                    startIdx = i;
                    break;
                }
            }
        }
        int endIdx = Math.min(hourly.time().size(), startIdx + 24);
        for (int i = startIdx; i < endIdx; i++) {
            int code = intAt(hourly.weather_code(), i);
            boolean isDay = intAt(hourly.is_day(), i) == 1;
            WeatherCodeMapper.WeatherMeta meta = WeatherCodeMapper.map(code, isDay);
            list.add(new HourlyForecastDto(
                    hourly.time().get(i),
                    round1(doubleAt(hourly.temperature_2m(), i)),
                    round1(doubleAt(hourly.apparent_temperature(), i)),
                    intAt(hourly.relative_humidity_2m(), i),
                    intAt(hourly.precipitation_probability(), i),
                    round1(doubleAt(hourly.precipitation(), i)),
                    round1(doubleAt(hourly.wind_speed_10m(), i)),
                    round1(doubleAt(hourly.uv_index(), i)),
                    code,
                    meta.label(),
                    meta.iconKey(),
                    isDay
            ));
        }
        return list;
    }

    private double findCurrentVisibilityKm(HourlyPayload hourly, String currentTime) {
        if (hourly == null || hourly.time() == null || hourly.visibility() == null) {
            return 10.0;
        }
        String hourPrefix = (currentTime != null && currentTime.length() >= 13)
                ? currentTime.substring(0, 13)
                : "";
        int idx = 0;
        if (!hourPrefix.isEmpty()) {
            for (int i = 0; i < hourly.time().size(); i++) {
                if (hourly.time().get(i).startsWith(hourPrefix)) {
                    idx = i;
                    break;
                }
            }
        }
        double meters = doubleAt(hourly.visibility(), idx);
        return meters > 0 ? meters / 1000.0 : 10.0;
    }

    private List<DailyForecastDto> buildDailyList(DailyPayload daily) {
        List<DailyForecastDto> list = new ArrayList<>();
        if (daily == null || daily.time() == null) {
            return list;
        }
        for (int i = 0; i < daily.time().size(); i++) {
            int code = intAt(daily.weather_code(), i);
            WeatherCodeMapper.WeatherMeta meta = WeatherCodeMapper.map(code, true);
            list.add(new DailyForecastDto(
                    daily.time().get(i),
                    round1(doubleAt(daily.temperature_2m_max(), i)),
                    round1(doubleAt(daily.temperature_2m_min(), i)),
                    intAt(daily.precipitation_probability_max(), i),
                    round1(doubleAt(daily.precipitation_sum(), i)),
                    round1(doubleAt(daily.wind_speed_10m_max(), i)),
                    round1(doubleAt(daily.uv_index_max(), i)),
                    intAt(daily.relative_humidity_2m_mean(), i),
                    stringAt(daily.sunrise(), i),
                    stringAt(daily.sunset(), i),
                    code,
                    meta.label(),
                    meta.iconKey()
            ));
        }
        return list;
    }

    /** Magnus formula approximation for dew point in °C. */
    private double computeDewPoint(double tempC, int humidity) {
        if (humidity <= 0) return tempC;
        double a = 17.625;
        double b = 243.04;
        double alpha = ((a * tempC) / (b + tempC)) + Math.log(humidity / 100.0);
        return (b * alpha) / (a - alpha);
    }

    private void evictExpired() {
        if (forecastCache.size() > 150) {
            Instant now = Instant.now();
            forecastCache.entrySet().removeIf(e -> now.isAfter(e.getValue().expiresAt()));
        }
    }

    private static double numOrZero(Double value) {
        return value == null ? 0.0 : value;
    }

    private static int intOrZero(Integer value) {
        return value == null ? 0 : value;
    }

    private static double doubleAt(List<Double> list, int i) {
        return (list == null || i >= list.size() || list.get(i) == null) ? 0.0 : list.get(i);
    }

    private static int intAt(List<Integer> list, int i) {
        return (list == null || i >= list.size() || list.get(i) == null) ? 0 : list.get(i);
    }

    private static String stringAt(List<String> list, int i) {
        return (list == null || i >= list.size() || list.get(i) == null) ? "" : list.get(i);
    }

    private static double round1(double value) {
        return Math.round(value * 10.0) / 10.0;
    }

    private static Double roundNullable(Double value) {
        return value == null ? null : round1(value);
    }

    private record CacheEntry(WeatherResponseDto payload, Instant expiresAt) {}

    // Internal Open-Meteo JSON mapping records
    private record GeocodingPayload(List<GeocodingItem> results) {}

    private record GeocodingItem(
            String name,
            double latitude,
            double longitude,
            String country,
            String country_code,
            String admin1,
            String timezone
    ) {}

    private record ForecastPayload(
            double latitude,
            double longitude,
            String timezone,
            CurrentPayload current,
            HourlyPayload hourly,
            DailyPayload daily
    ) {}

    private record CurrentPayload(
            String time,
            Double temperature_2m,
            Integer relative_humidity_2m,
            Double apparent_temperature,
            Integer is_day,
            Double precipitation,
            Integer weather_code,
            Integer cloud_cover,
            Double pressure_msl,
            Double wind_speed_10m,
            Integer wind_direction_10m,
            Double wind_gusts_10m
    ) {}

    private record HourlyPayload(
            List<String> time,
            List<Double> temperature_2m,
            List<Integer> relative_humidity_2m,
            List<Double> apparent_temperature,
            List<Integer> precipitation_probability,
            List<Double> precipitation,
            List<Integer> weather_code,
            List<Double> visibility,
            List<Double> wind_speed_10m,
            List<Double> uv_index,
            List<Integer> is_day
    ) {}

    private record DailyPayload(
            List<String> time,
            List<Integer> weather_code,
            List<Double> temperature_2m_max,
            List<Double> temperature_2m_min,
            List<String> sunrise,
            List<String> sunset,
            List<Double> uv_index_max,
            List<Double> precipitation_sum,
            List<Integer> precipitation_probability_max,
            List<Double> wind_speed_10m_max,
            List<Integer> relative_humidity_2m_mean
    ) {}

    private record AirQualityPayload(AirQualityCurrent current) {}

    private record AirQualityCurrent(
            Integer us_aqi,
            Integer european_aqi,
            Double pm10,
            Double pm2_5,
            Double carbon_monoxide,
            Double nitrogen_dioxide,
            Double sulphur_dioxide,
            Double ozone
    ) {}
}
