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

    @GetMapping("/forecast")
    public WeatherResponseDto forecast(
            @RequestParam("lat") double lat,
            @RequestParam("lon") double lon,
            @RequestParam(value = "name", required = false, defaultValue = "Selected Location") String name,
            @RequestParam(value = "region", required = false, defaultValue = "") String region,
            @RequestParam(value = "country", required = false, defaultValue = "") String country,
            @RequestParam(value = "track", required = false, defaultValue = "true") boolean track
    ) {
        if (lat < -90.0 || lat > 90.0 || lon < -180.0 || lon > 180.0) {
            throw new IllegalArgumentException("Coordinates are out of valid bounds.");
        }

        WeatherResponseDto response = weatherService.getForecast(lat, lon, name, region, country);
        if (track) {
            historyService.recordSearch(name, region, country, lat, lon);
        }
        return response;
    }
}
