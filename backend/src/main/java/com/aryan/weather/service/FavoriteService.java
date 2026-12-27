package com.aryan.weather.service;

import com.aryan.weather.dto.FavoriteRequest;
import com.aryan.weather.entity.FavoriteLocation;
import com.aryan.weather.exception.ResourceNotFoundException;
import com.aryan.weather.repository.FavoriteLocationRepository;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FavoriteService {

    private final FavoriteLocationRepository repository;

    public FavoriteService(FavoriteLocationRepository repository) {
        this.repository = repository;
    }

    public List<FavoriteLocation> findAll() {
        return repository.findAllByOrderByCreatedAtDesc();
    }

    @Transactional
    public FavoriteLocation save(FavoriteRequest request) {
        String latKey = FavoriteLocation.formatCoordKey(request.latitude());
        String lonKey = FavoriteLocation.formatCoordKey(request.longitude());

        return repository.findByLatKeyAndLonKey(latKey, lonKey)
                .orElseGet(() -> repository.save(new FavoriteLocation(
                        request.name().trim(),
                        request.region() == null ? "" : request.region().trim(),
                        request.country() == null ? "" : request.country().trim(),
                        request.latitude(),
                        request.longitude()
                )));
    }

    @Transactional
    public void delete(Long id) {
        if (!repository.existsById(id)) {
            throw new ResourceNotFoundException("Favorite location not found with id: " + id);
        }
        repository.deleteById(id);
    }
}
