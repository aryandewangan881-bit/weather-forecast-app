package com.aryan.weather.controller;

import com.aryan.weather.dto.LocationDto;
import com.aryan.weather.dto.WeatherResponseDto;
import com.aryan.weather.service.OpenMeteoService;
import com.aryan.weather.service.SearchHistoryService;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/weather")
public class WeatherController {

    private final OpenMeteoService weatherService;
    private final SearchHistoryService historyService;

    public WeatherController(OpenMeteoService weatherService, SearchHistoryService historyService) {
        this.weatherService = weatherService;
        this.historyService = historyService;
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "ok", "service", "weather-forecast-api");
    }

    @GetMapping("/search")
    public List<LocationDto> search(@RequestParam("q") String query) {
        return weatherService.searchLocations(query);
    }

    @GetMapping("/reverse")
    public LocationDto reverse(@RequestParam("lat") double lat, @RequestParam("lon") double lon) {
        if (lat < -90.0 || lat > 90.0 || lon < -180.0 || lon > 180.0) {
            throw new IllegalArgumentException("Coordinates are out of valid bounds.");
        }
        return weatherService.reverseGeocode(lat, lon);
    }

    @GetMapping("/forecast")
    public WeatherResponseDto forecast(
            @RequestParam("lat") double lat,
            @RequestParam("lon") double lon,
            @RequestParam(value = "name", required = false, defaultValue = "") String name,
            @RequestParam(value = "region", required = false, defaultValue = "") String region,
            @RequestParam(value = "country", required = false, defaultValue = "") String country,
            @RequestParam(value = "track", required = false, defaultValue = "true") boolean track
    ) {
        if (lat < -90.0 || lat > 90.0 || lon < -180.0 || lon > 180.0) {
            throw new IllegalArgumentException("Coordinates are out of valid bounds.");
        }

        String resolvedName = name;
        String resolvedRegion = region;
        String resolvedCountry = country;
        if (resolvedName == null || resolvedName.isBlank()
                || "My Location".equalsIgnoreCase(resolvedName.trim())
                || "Selected Location".equalsIgnoreCase(resolvedName.trim())) {
            LocationDto rev = weatherService.reverseGeocode(lat, lon);
            resolvedName = rev.name();
            resolvedRegion = rev.region();
            resolvedCountry = rev.country();
        }

        WeatherResponseDto response = weatherService.getForecast(lat, lon, resolvedName, resolvedRegion, resolvedCountry);
        if (track) {
            historyService.recordSearch(resolvedName, resolvedRegion, resolvedCountry, lat, lon);
        }
        return response;
    }
}
