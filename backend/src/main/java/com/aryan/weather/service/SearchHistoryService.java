package com.aryan.weather.service;

import com.aryan.weather.entity.SearchHistory;
import com.aryan.weather.repository.SearchHistoryRepository;
import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SearchHistoryService {

    private final SearchHistoryRepository repository;

    public SearchHistoryService(SearchHistoryRepository repository) {
        this.repository = repository;
    }

    public List<SearchHistory> findRecent(int limit) {
        int safeLimit = Math.max(1, Math.min(limit, 20));
        return repository.findAllByOrderBySearchedAtDesc(PageRequest.of(0, safeLimit));
    }

    @Transactional
    public void recordSearch(String name, String region, String country, double latitude, double longitude) {
        if (name == null || name.isBlank() || "Selected Location".equalsIgnoreCase(name)) {
            return;
        }
        String safeCountry = country == null ? "" : country.trim();
        String safeRegion = region == null ? "" : region.trim();

        repository.findFirstByNameIgnoreCaseAndCountryIgnoreCase(name.trim(), safeCountry)
                .ifPresentOrElse(
                        existing -> {
                            existing.setSearchedAt(Instant.now());
                            repository.save(existing);
                        },
                        () -> repository.save(new SearchHistory(name.trim(), safeRegion, safeCountry, latitude, longitude))
                );
    }

    @Transactional
    public void clearAll() {
        repository.deleteAll();
    }
}
