package com.aryan.weather.service;

public final class WeatherCodeMapper {

    private WeatherCodeMapper() {
    }

    public record WeatherMeta(String label, String iconKey) {}

    public static WeatherMeta map(int code, boolean isDay) {
        String daySuffix = isDay ? "day" : "night";
        return switch (code) {
            case 0 -> new WeatherMeta("Clear sky", "clear-" + daySuffix);
            case 1 -> new WeatherMeta("Mainly clear", "partly-" + daySuffix);
            case 2 -> new WeatherMeta("Partly cloudy", "partly-" + daySuffix);
            case 3 -> new WeatherMeta("Overcast", "cloudy");
            case 45, 48 -> new WeatherMeta("Fog", "fog");
            case 51, 53, 55 -> new WeatherMeta("Drizzle", "drizzle");
            case 56, 57 -> new WeatherMeta("Freezing drizzle", "sleet");
            case 61 -> new WeatherMeta("Light rain", "rain");
            case 63 -> new WeatherMeta("Moderate rain", "rain");
            case 65 -> new WeatherMeta("Heavy rain", "heavy-rain");
            case 66, 67 -> new WeatherMeta("Freezing rain", "sleet");
            case 71, 73, 75, 77 -> new WeatherMeta("Snow", "snow");
            case 80, 81 -> new WeatherMeta("Rain showers", "rain");
            case 82 -> new WeatherMeta("Heavy showers", "heavy-rain");
            case 85, 86 -> new WeatherMeta("Snow showers", "snow");
            case 95 -> new WeatherMeta("Thunderstorm", "thunder");
            case 96, 99 -> new WeatherMeta("Thunderstorm with hail", "thunder");
            default -> new WeatherMeta("Unknown", "cloudy");
        };
    }

    public static String aqiCategory(Integer usAqi) {
        if (usAqi == null) return "Unavailable";
        if (usAqi <= 50) return "Good";
        if (usAqi <= 100) return "Moderate";
        if (usAqi <= 150) return "Sensitive Groups";
        if (usAqi <= 200) return "Unhealthy";
        if (usAqi <= 300) return "Very Unhealthy";
        return "Hazardous";
    }
}
