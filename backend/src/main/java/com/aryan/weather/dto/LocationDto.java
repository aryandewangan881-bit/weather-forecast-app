package com.aryan.weather.dto;

public record LocationDto(
        String name,
        String region,
        String country,
        String countryCode,
        double latitude,
        double longitude,
        String timezone
) {}
