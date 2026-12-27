package com.aryan.weather.repository;

import com.aryan.weather.entity.FavoriteLocation;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FavoriteLocationRepository extends JpaRepository<FavoriteLocation, Long> {

    List<FavoriteLocation> findAllByOrderByCreatedAtDesc();

    Optional<FavoriteLocation> findByLatKeyAndLonKey(String latKey, String lonKey);
}
