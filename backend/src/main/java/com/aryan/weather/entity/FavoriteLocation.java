package com.aryan.weather.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;

@Entity
@Table(
        name = "favorite_locations",
        uniqueConstraints = @UniqueConstraint(columnNames = {"lat_key", "lon_key"})
)
public class FavoriteLocation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(length = 120)
    private String region;

    @Column(length = 100)
    private String country;

    @Column(nullable = false)
    private double latitude;

    @Column(nullable = false)
    private double longitude;

    @Column(name = "lat_key", nullable = false, length = 24)
    private String latKey;

    @Column(name = "lon_key", nullable = false, length = 24)
    private String lonKey;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public FavoriteLocation() {
    }

    public FavoriteLocation(String name, String region, String country, double latitude, double longitude) {
        this.name = name;
        this.region = region;
        this.country = country;
        this.latitude = latitude;
        this.longitude = longitude;
        this.latKey = formatCoordKey(latitude);
        this.lonKey = formatCoordKey(longitude);
    }

    @PrePersist
    public void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = Instant.now();
        }
        if (this.latKey == null) {
            this.latKey = formatCoordKey(this.latitude);
        }
        if (this.lonKey == null) {
            this.lonKey = formatCoordKey(this.longitude);
        }
    }

    public static String formatCoordKey(double value) {
        return String.format(java.util.Locale.ROOT, "%.2f", value);
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getRegion() {
        return region;
    }

    public String getCountry() {
        return country;
    }

    public double getLatitude() {
        return latitude;
    }

    public double getLongitude() {
        return longitude;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
