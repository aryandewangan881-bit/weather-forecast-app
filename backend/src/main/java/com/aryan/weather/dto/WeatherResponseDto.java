package com.aryan.weather.dto;

import java.util.List;

public record WeatherResponseDto(
        LocationDto location,
        CurrentWeatherDto current,
        AirQualityDto airQuality,
        List<HourlyForecastDto> hourly,
        List<DailyForecastDto> daily,
        boolean cached,
        String fetchedAt
) {
    public record CurrentWeatherDto(
            double temperatureC,
            double feelsLikeC,
            int humidity,
            double dewPointC,
            double precipitationMm,
            int cloudCover,
            double pressureHpa,
            double visibilityKm,
            double windSpeedKmh,
            int windDirectionDeg,
            double windGustKmh,
            double uvIndex,
            boolean isDay,
            int weatherCode,
            String condition,
            String iconKey,
            String localTime
    ) {}

    public record AirQualityDto(
            Integer usAqi,
            Integer europeanAqi,
            String category,
            Double pm25,
            Double pm10,
            Double ozone,
            Double nitrogenDioxide,
            Double sulphurDioxide,
            Double carbonMonoxide
    ) {}

    public record HourlyForecastDto(
            String time,
            double temperatureC,
            double feelsLikeC,
            int humidity,
            int precipitationChance,
            double precipitationMm,
            double windSpeedKmh,
            double uvIndex,
            int weatherCode,
            String condition,
            String iconKey,
            boolean isDay
    ) {}

    public record DailyForecastDto(
            String date,
            double tempMaxC,
            double tempMinC,
            int precipitationChanceMax,
            double precipitationSumMm,
            double windSpeedMaxKmh,
            double uvIndexMax,
            int humidityMean,
            String sunrise,
            String sunset,
            int weatherCode,
            String condition,
            String iconKey
    ) {}
}
