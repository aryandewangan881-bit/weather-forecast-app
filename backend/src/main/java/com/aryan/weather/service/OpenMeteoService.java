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
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

@Service
public class OpenMeteoService {

    private static final Pattern EMBEDDED_INDIAN_PINCODE = Pattern.compile("\\b([1-9]\\d{5})\\b");
    private static final Pattern GENERAL_POSTAL = Pattern.compile("^\\d{5}$");
    private static final String NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search";
    private static final String NOMINATIM_REVERSE_URL = "https://nominatim.openstreetmap.org/reverse";
    private static final String PHOTON_SEARCH_URL = "https://photon.komoot.io/api/";
    private static final String INDIA_POST_PINCODE_URL = "https://api.postalpincode.in/pincode/";

    private final RestClient restClient;
    private final String forecastUrl;
    private final String airQualityUrl;
    private final String geocodingUrl;
    private final Duration cacheTtl;

    private final Map<String, CacheEntry> forecastCache = new ConcurrentHashMap<>();
    private final Map<String, SearchCacheEntry> searchCache = new ConcurrentHashMap<>();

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

        String cacheKey = cleaned.toLowerCase(Locale.ROOT);
        SearchCacheEntry cached = searchCache.get(cacheKey);
        if (cached != null && Instant.now().isBefore(cached.expiresAt())) {
            return cached.results();
        }

        List<LocationDto> results;
        Matcher pinMatcher = EMBEDDED_INDIAN_PINCODE.matcher(cleaned);
        if (pinMatcher.find()) {
            String pincode = pinMatcher.group(1);
            String nameHint = cleaned.replace(pincode, " ")
                    .replaceAll("[,;/\\-]+", " ")
                    .replaceAll("\\s+", " ")
                    .trim();
            results = searchByIndianPincode(pincode, nameHint);
        } else if (GENERAL_POSTAL.matcher(cleaned).matches()) {
            results = searchNominatimPostal(cleaned, null);
        } else {
            results = searchByNameWithVillageFallback(cleaned);
        }

        if (!results.isEmpty()) {
            searchCache.put(cacheKey, new SearchCacheEntry(results, Instant.now().plus(Duration.ofMinutes(30))));
            if (searchCache.size() > 300) {
                Instant now = Instant.now();
                searchCache.entrySet().removeIf(e -> now.isAfter(e.getValue().expiresAt()));
            }
        }
        return results;
    }

    private List<LocationDto> searchByIndianPincode(String pincode, String nameHint) {
        // Resolve exact pincode coordinates via Nominatim
        List<LocationDto> nomCoords = searchNominatimPostal(pincode, "in");
        double fallbackLat = 0.0;
        double fallbackLon = 0.0;
        boolean hasCoords = !nomCoords.isEmpty();
        if (hasCoords) {
            fallbackLat = nomCoords.get(0).latitude();
            fallbackLon = nomCoords.get(0).longitude();
        }

        // Fetch all villages / post offices under this Indian pincode via India Post API
        List<LocationDto> out = new ArrayList<>();
        try {
            IndiaPostResponse[] payload = restClient.get()
                    .uri(URI.create(INDIA_POST_PINCODE_URL + pincode))
                    .retrieve()
                    .body(IndiaPostResponse[].class);

            if (payload != null && payload.length > 0 && "Success".equalsIgnoreCase(payload[0].Status())
                    && payload[0].PostOffice() != null) {
                List<IndiaPostOffice> offices = new ArrayList<>(payload[0].PostOffice());

                // If user typed a village name alongside the pincode (e.g. "kunra 493221"),
                // rank the closest-matching village in this pincode to the top (handles spellings like Kunra vs Kurra).
                if (nameHint != null && !nameHint.isBlank()) {
                    String hintLower = nameHint.toLowerCase(Locale.ROOT);
                    offices.sort(Comparator.comparingInt(po -> matchRank(po.Name(), hintLower)));
                }

                // If Nominatim missed the postal code polygon, fall back to district/state coordinates
                if (!hasCoords && !offices.isEmpty()) {
                    IndiaPostOffice first = offices.get(0);
                    List<LocationDto> districtMatch = searchNominatimText(
                            first.District() + ", " + first.State() + ", India", 1
                    );
                    if (districtMatch.isEmpty()) {
                        districtMatch = searchOpenMeteo(first.District());
                    }
                    if (!districtMatch.isEmpty()) {
                        fallbackLat = districtMatch.get(0).latitude();
                        fallbackLon = districtMatch.get(0).longitude();
                        hasCoords = true;
                    }
                }

                if (hasCoords) {
                    for (IndiaPostOffice po : offices) {
                        String district = po.District() == null ? "" : po.District().trim();
                        String state = po.State() == null ? "" : po.State().trim();
                        String region = district.isEmpty() ? state : (state.isEmpty() ? district : district + ", " + state);
                        out.add(new LocationDto(
                                po.Name() + " (" + pincode + ")",
                                region,
                                "India",
                                "IN",
                                fallbackLat,
                                fallbackLon,
                                "Asia/Kolkata"
                        ));
                    }
                }
            }
        } catch (Exception ignored) {
            // Fall through cleanly to Nominatim result
        }

        if (!out.isEmpty()) {
            return out.size() > 10 ? out.subList(0, 10) : out;
        }
        return nomCoords;
    }

    /** Lower score = better match for village hint within a pincode. */
    private static int matchRank(String candidateName, String hintLower) {
        if (candidateName == null) return 999;
        String cand = candidateName.toLowerCase(Locale.ROOT).trim();
        if (cand.equals(hintLower)) return 0;
        if (cand.startsWith(hintLower) || hintLower.startsWith(cand)) return 1;
        if (cand.contains(hintLower) || hintLower.contains(cand)) return 2;
        return 10 + levenshtein(cand, hintLower);
    }

    private static int levenshtein(String a, String b) {
        int[] prev = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) prev[j] = j;
        for (int i = 1; i <= a.length(); i++) {
            int[] curr = new int[b.length() + 1];
            curr[0] = i;
            for (int j = 1; j <= b.length(); j++) {
                int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                curr[j] = Math.min(Math.min(curr[j - 1] + 1, prev[j] + 1), prev[j - 1] + cost);
            }
            prev = curr;
        }
        return prev[b.length()];
    }

    private List<LocationDto> searchByNameWithVillageFallback(String query) {
        List<LocationDto> primary = searchOpenMeteo(query);
        if (primary.size() >= 4) {
            return primary;
        }

        // Photon handles typos & missing spaces cleanly (e.g. "sanfransico", "newyork", "bengluru")
        List<LocationDto> photon = searchPhoton(query, 8);
        Map<String, LocationDto> merged = new LinkedHashMap<>();

        // When Open-Meteo has almost no matches, put Photon's ranked global results first
        if (primary.size() <= 1 && !photon.isEmpty()) {
            for (LocationDto loc : photon) {
                merged.putIfAbsent(dedupeKey(loc), loc);
            }
            for (LocationDto loc : primary) {
                merged.putIfAbsent(dedupeKey(loc), loc);
            }
        } else {
            for (LocationDto loc : primary) {
                merged.putIfAbsent(dedupeKey(loc), loc);
            }
            for (LocationDto loc : photon) {
                merged.putIfAbsent(dedupeKey(loc), loc);
            }
        }

        // If still sparse (e.g. small rural villages), enrich with OpenStreetMap Nominatim
        if (merged.size() < 4) {
            List<LocationDto> fallback = searchNominatimText(query, 8);
            for (LocationDto loc : fallback) {
                merged.putIfAbsent(dedupeKey(loc), loc);
            }
        }

        List<LocationDto> list = new ArrayList<>(merged.values());
        return list.size() > 10 ? list.subList(0, 10) : list;
    }

    private List<LocationDto> searchPhoton(String query, int limit) {
        URI uri = UriComponentsBuilder.fromUriString(PHOTON_SEARCH_URL)
                .queryParam("q", query)
                .queryParam("limit", limit)
                .queryParam("lang", "en")
                .build()
                .encode()
                .toUri();

        try {
            PhotonResponse payload = restClient.get()
                    .uri(uri)
                    .retrieve()
                    .body(PhotonResponse.class);

            if (payload == null || payload.features() == null) {
                return List.of();
            }

            List<LocationDto> list = new ArrayList<>();
            for (PhotonFeature f : payload.features()) {
                if (f.geometry() == null || f.geometry().coordinates() == null
                        || f.geometry().coordinates().size() < 2 || f.properties() == null) {
                    continue;
                }
                double lon = f.geometry().coordinates().get(0);
                double lat = f.geometry().coordinates().get(1);
                PhotonProperties p = f.properties();
                String placeName = pickFirstNonBlank(p.name(), p.city(), p.county(), p.state());
                if (placeName.isEmpty()) continue;
                String city = pickFirstNonBlank(p.city());
                String state = pickFirstNonBlank(p.state(), p.county());
                String region = (city.isEmpty() || city.equalsIgnoreCase(placeName))
                        ? state
                        : (state.isEmpty() || city.equalsIgnoreCase(state) ? city : city + ", " + state);
                String country = pickFirstNonBlank(p.country());
                String cc = p.countrycode() == null ? "" : p.countrycode().toUpperCase(Locale.ROOT);
                list.add(new LocationDto(placeName, region, country, cc, lat, lon, "auto"));
            }
            return list;
        } catch (Exception ex) {
            return List.of();
        }
    }

    private List<LocationDto> searchOpenMeteo(String query) {
        URI uri = UriComponentsBuilder.fromUriString(geocodingUrl)
                .queryParam("name", query)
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
            return List.of();
        }
    }

    private List<LocationDto> searchNominatimPostal(String postalCode, String countryCode) {
        UriComponentsBuilder builder = UriComponentsBuilder.fromUriString(NOMINATIM_SEARCH_URL)
                .queryParam("format", "json")
                .queryParam("addressdetails", 1)
                .queryParam("postalcode", postalCode)
                .queryParam("limit", 5);
        if (countryCode != null && !countryCode.isBlank()) {
            builder.queryParam("countrycodes", countryCode);
        }
        return executeNominatim(builder.build().encode().toUri());
    }

    private List<LocationDto> searchNominatimText(String query, int limit) {
        URI uri = UriComponentsBuilder.fromUriString(NOMINATIM_SEARCH_URL)
                .queryParam("format", "json")
                .queryParam("addressdetails", 1)
                .queryParam("q", query)
                .queryParam("limit", limit)
                .build()
                .encode()
                .toUri();
        return executeNominatim(uri);
    }

    private List<LocationDto> executeNominatim(URI uri) {
        try {
            NominatimItem[] items = restClient.get()
                    .uri(uri)
                    .retrieve()
                    .body(NominatimItem[].class);

            if (items == null || items.length == 0) {
                return List.of();
            }

            List<LocationDto> list = new ArrayList<>();
            for (NominatimItem item : items) {
                if (item.lat() == null || item.lon() == null) continue;
                double lat = Double.parseDouble(item.lat());
                double lon = Double.parseDouble(item.lon());
                NominatimAddress addr = item.address();
                String placeName = pickFirstNonBlank(
                        item.name(),
                        addr == null ? null : addr.village(),
                        addr == null ? null : addr.town(),
                        addr == null ? null : addr.suburb(),
                        addr == null ? null : addr.city(),
                        addr == null ? null : addr.county(),
                        addr == null ? null : addr.postcode(),
                        item.display_name() != null ? item.display_name().split(",")[0] : "Location"
                );
                String district = addr == null ? "" : pickFirstNonBlank(addr.state_district(), addr.county(), addr.city());
                String state = addr == null ? "" : pickFirstNonBlank(addr.state());
                String region = (district.isEmpty() || district.equalsIgnoreCase(placeName))
                        ? state
                        : (state.isEmpty() ? district : district + ", " + state);
                String country = addr == null ? "" : pickFirstNonBlank(addr.country());
                String cc = addr == null || addr.country_code() == null ? "" : addr.country_code().toUpperCase(Locale.ROOT);
                list.add(new LocationDto(placeName, region, country, cc, lat, lon, "auto"));
            }
            return list;
        } catch (Exception ex) {
            return List.of();
        }
    }

    private static String pickFirstNonBlank(String... values) {
        if (values == null) return "";
        for (String v : values) {
            if (v != null && !v.trim().isEmpty()) {
                return v.trim();
            }
        }
        return "";
    }

    private static String dedupeKey(LocationDto loc) {
        return String.format(Locale.ROOT, "%s|%.2f,%.2f", loc.name().toLowerCase(Locale.ROOT), loc.latitude(), loc.longitude());
    }

    public LocationDto reverseGeocode(double lat, double lon) {
        String cacheKey = String.format(Locale.ROOT, "rev:%.3f,%.3f", lat, lon);
        SearchCacheEntry cached = searchCache.get(cacheKey);
        if (cached != null && Instant.now().isBefore(cached.expiresAt()) && !cached.results().isEmpty()) {
            return cached.results().get(0);
        }

        URI uri = UriComponentsBuilder.fromUriString(NOMINATIM_REVERSE_URL)
                .queryParam("format", "json")
                .queryParam("addressdetails", 1)
                .queryParam("zoom", 13)
                .queryParam("lat", lat)
                .queryParam("lon", lon)
                .build()
                .encode()
                .toUri();

        try {
            NominatimItem item = restClient.get()
                    .uri(uri)
                    .retrieve()
                    .body(NominatimItem.class);

            if (item != null && item.address() != null) {
                NominatimAddress addr = item.address();
                String placeName = pickFirstNonBlank(
                        cleanPlaceLabel(addr.village()),
                        cleanPlaceLabel(addr.town()),
                        cleanPlaceLabel(addr.suburb()),
                        cleanPlaceLabel(addr.city()),
                        cleanPlaceLabel(item.name()),
                        cleanPlaceLabel(addr.state_district()),
                        cleanPlaceLabel(addr.county()),
                        "Current Location"
                );
                String cityOrDistrict = pickFirstNonBlank(addr.city(), addr.state_district(), addr.county());
                String state = pickFirstNonBlank(addr.state());
                String region = (cityOrDistrict.isEmpty() || cityOrDistrict.equalsIgnoreCase(placeName))
                        ? state
                        : (state.isEmpty() || cityOrDistrict.equalsIgnoreCase(state) ? cityOrDistrict : cityOrDistrict + ", " + state);
                String country = pickFirstNonBlank(addr.country());
                String cc = addr.country_code() == null ? "" : addr.country_code().toUpperCase(Locale.ROOT);
                LocationDto resolved = new LocationDto(placeName, region, country, cc, lat, lon, "auto");
                searchCache.put(cacheKey, new SearchCacheEntry(List.of(resolved), Instant.now().plus(Duration.ofHours(1))));
                return resolved;
            }
        } catch (Exception ignored) {
            // Fall through to generic label
        }
        return new LocationDto("Current Location", "", "", "", lat, lon, "auto");
    }

    /** Strips municipal ward prefixes like "Ward 98 Ameerpet" -> "Ameerpet". */
    private static String cleanPlaceLabel(String raw) {
        if (raw == null) return "";
        String cleaned = raw.trim()
                .replaceFirst("(?i)^(ward|division|circle)\\s*(no\\.?\\s*)?\\d+\\s*[-:,]?\\s*", "")
                .trim();
        return cleaned.isEmpty() ? "" : cleaned;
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

    private record SearchCacheEntry(List<LocationDto> results, Instant expiresAt) {}

    // Internal Photon (typo-tolerant geocoder) mapping records
    private record PhotonResponse(List<PhotonFeature> features) {}

    private record PhotonFeature(PhotonGeometry geometry, PhotonProperties properties) {}

    private record PhotonGeometry(List<Double> coordinates) {}

    private record PhotonProperties(
            String name,
            String city,
            String county,
            String state,
            String country,
            String countrycode
    ) {}

    // Internal India Post & Nominatim mapping records
    private record IndiaPostResponse(String Status, List<IndiaPostOffice> PostOffice) {}

    private record IndiaPostOffice(String Name, String District, String State, String Country, String Pincode) {}

    private record NominatimItem(String lat, String lon, String name, String display_name, NominatimAddress address) {}

    private record NominatimAddress(
            String village,
            String town,
            String suburb,
            String city,
            String county,
            String state_district,
            String state,
            String country,
            String country_code,
            String postcode
    ) {}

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
