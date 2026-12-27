package com.aryan.weather.repository;

import com.aryan.weather.entity.SearchHistory;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SearchHistoryRepository extends JpaRepository<SearchHistory, Long> {

    List<SearchHistory> findAllByOrderBySearchedAtDesc(Pageable pageable);

    Optional<SearchHistory> findFirstByNameIgnoreCaseAndCountryIgnoreCase(String name, String country);
}
