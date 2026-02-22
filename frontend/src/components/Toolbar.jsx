import React, { useState, useRef, useEffect, useCallback } from "react";
import { useStore } from "../store.js";
import { searchObjects, getMatchingObjectIds } from "../api/client.js";
import FilterPanel from "./FilterPanel.jsx";

const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;

export default function Toolbar() {
  const { viewMode, setViewMode, currentPage, setCurrentPage, stats, selectObject, setSearchFilterIds, activeFilters, dsnOverviewVisible, toggleDsnOverview } =
    useStore();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [showResults, setShowResults] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const debounceRef = useRef(null);
  const resultsListRef = useRef(null);

  const hasFilters = Object.values(activeFilters).some((v) => v);

  // Clear search when view mode changes (covers keyboard shortcuts too)
  useEffect(() => {
    setQuery("");
    setResults([]);
    setShowResults(false);
  }, [viewMode]);

  // Combined search + filter effect
  useEffect(() => {
    const hasQuery = query && query.length >= 2;

    if (!hasQuery && !hasFilters) {
      setResults([]);
      setShowResults(false);
      setSearchFilterIds(null);
      return;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const filterParams = {
          ...activeFilters,
          ...(hasQuery ? { search: query } : {}),
        };

        // Fetch search dropdown results (small) and all matching IDs (lightweight) in parallel
        const [searchData, idsData] = await Promise.all([
          hasQuery ? searchObjects(query, 20, activeFilters) : Promise.resolve(null),
          getMatchingObjectIds(filterParams),
        ]);

        if (searchData) {
          setResults(searchData.items || []);
          setShowResults(true);
        }

        const allIds = idsData.ids || [];
        if (allIds.length > 0) {
          setSearchFilterIds(allIds);
        } else {
          setSearchFilterIds([]);
        }
      } catch (e) {
        console.warn("Search failed:", e);
      }
    }, 300);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, activeFilters]);

  // Reset highlighted index when results change
  useEffect(() => {
    setHighlightedIndex(-1);
  }, [results]);

  // Auto-scroll highlighted item into view
  useEffect(() => {
    if (highlightedIndex < 0 || !resultsListRef.current) return;
    const items = resultsListRef.current.children;
    if (items[highlightedIndex]) {
      items[highlightedIndex].scrollIntoView({ block: "nearest" });
    }
  }, [highlightedIndex]);

  const EARTH_ORBIT_TYPES = new Set(["satellite", "debris", "rocket_body"]);

  const handleSelect = (obj) => {
    selectObject(obj.id, { type: obj.object_type, name: obj.name });
    setShowResults(false);

    if (!EARTH_ORBIT_TYPES.has(obj.object_type)) {
      // Non-earth-orbit objects: clear search filter and switch to solar system
      setQuery("");
      setSearchFilterIds(null);
      setViewMode("solar_system");
    }
  };

  const handleClear = () => {
    setQuery("");
    setResults([]);
    setShowResults(false);
    if (!hasFilters) setSearchFilterIds(null);
  };

  const handleSwitchView = (mode) => {
    setSearchFilterIds(null);
    setViewMode(mode);
  };

  const { searchFilterIds, satellitePositions } = useStore();
  const totalStr = stats ? stats.total_objects.toLocaleString() : "...";
  const filteredCount = searchFilterIds ? searchFilterIds.length : null;
  const propagationFailed =
    satellitePositions?.rows_fetched != null
      ? satellitePositions.rows_fetched - satellitePositions.count
      : 0;

  return (
    <div className="toolbar">
      <div className="view-toggle">
        <button
          className={viewMode === "solar_system" && currentPage === "visualization" ? "active" : ""}
          onClick={() => handleSwitchView("solar_system")}
        >
          Solar System
        </button>
        <button
          className={viewMode === "earth_orbit" && currentPage === "visualization" ? "active" : ""}
          onClick={() => handleSwitchView("earth_orbit")}
        >
          Earth Orbit
        </button>
        <button
          className={currentPage === "insights" ? "active" : ""}
          onClick={() => setCurrentPage(currentPage === "insights" ? "visualization" : "insights")}
        >
          Insights
        </button>
        <button
          className={dsnOverviewVisible ? "active" : ""}
          onClick={() => toggleDsnOverview()}
        >
          DSN
        </button>
      </div>

      <div className="search-container">
        <input
          className="search-input"
          type="text"
          placeholder={`Search (${isMac ? "\u2318" : "Ctrl"}+K)`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => results.length > 0 && setShowResults(true)}
          onBlur={() => setTimeout(() => setShowResults(false), 200)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              if (!showResults && results.length > 0) setShowResults(true);
              setHighlightedIndex((prev) =>
                prev < results.length - 1 ? prev + 1 : 0
              );
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              if (!showResults && results.length > 0) setShowResults(true);
              setHighlightedIndex((prev) =>
                prev > 0 ? prev - 1 : results.length - 1
              );
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (highlightedIndex >= 0 && highlightedIndex < results.length) {
                handleSelect(results[highlightedIndex]);
              }
            } else if (e.key === "Escape") {
              setShowResults(false);
              setHighlightedIndex(-1);
            }
          }}
        />
        {query && (
          <button className="search-clear" onClick={handleClear}>
            &times;
          </button>
        )}
        {showResults && results.length > 0 && (
          <div className="search-results" ref={resultsListRef}>
            {results.map((obj, idx) => (
              <div
                key={obj.id}
                className={`search-result-item${idx === highlightedIndex ? " highlighted" : ""}`}
                onMouseDown={() => handleSelect(obj)}
                onMouseEnter={() => setHighlightedIndex(idx)}
              >
                <span className="search-result-name">{obj.name}</span>
                <span className="search-result-type">
                  {obj.object_type.replace("_", " ")}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <FilterPanel />

      <div className="stats-badge">
        {filteredCount !== null ? (
          <>
            <span className="stats-count">{filteredCount.toLocaleString()}</span>
            <span className="stats-label"> of {totalStr} shown</span>
          </>
        ) : (
          <>
            <span className="stats-count">{totalStr}</span>
            <span className="stats-label"> objects tracked</span>
          </>
        )}
        {propagationFailed > 0 && (
          <span className="stats-failed">
            {propagationFailed.toLocaleString()} failed
            <span className="stats-failed-tooltip">
              {propagationFailed.toLocaleString()} satellites could not be positioned.
              Their TLE/OMM orbital elements are too stale or invalid
              for SGP4 propagation. These objects exist in the database
              but are hidden from the visualization.
            </span>
          </span>
        )}
      </div>
    </div>
  );
}
