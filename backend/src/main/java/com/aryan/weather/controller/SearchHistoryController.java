package com.aryan.weather.controller;

import com.aryan.weather.entity.SearchHistory;
import com.aryan.weather.service.SearchHistoryService;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/history")
public class SearchHistoryController {

    private final SearchHistoryService service;

    public SearchHistoryController(SearchHistoryService service) {
        this.service = service;
    }

    @GetMapping
    public List<SearchHistory> recent(@RequestParam(value = "limit", defaultValue = "8") int limit) {
        return service.findRecent(limit);
    }

    @DeleteMapping
    public ResponseEntity<Void> clear() {
        service.clearAll();
        return ResponseEntity.noContent().build();
    }
}
