import React, { useState, useRef, useEffect } from "react";
import { useStore } from "../store.js";
import { searchObjects } from "../api/client.js";

export default function Toolbar() {
  const { viewMode, setViewMode, stats, selectObject, setSearchFilterIds } = useStore();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [showResults, setShowResults] = useState(false);
  const debounceRef = useRef(null);

  useEffect(() => {
    if (!query || query.length < 2) {
      setResults([]);
      setShowResults(false);
      setSearchFilterIds(null);
      return;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const data = await searchObjects(query, 100);
        const items = data.items || [];
        setResults(items.slice(0, 20));
        setShowResults(true);

        if (items.length > 0) {
          setSearchFilterIds(items.map((o) => o.id));
        } else {
          setSearchFilterIds(null);
        }
      } catch (e) {
        console.warn("Search failed:", e);
      }
    }, 300);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  const handleSelect = (obj) => {
    selectObject(obj.id);
    setQuery("");
    setShowResults(false);
    setSearchFilterIds(null);
  };

  const handleClear = () => {
    setQuery("");
    setResults([]);
    setShowResults(false);
    setSearchFilterIds(null);
  };

  const totalStr = stats ? stats.total_objects.toLocaleString() : "...";

  return (
    <div className="toolbar">
      <div className="view-toggle">
        <button
          className={viewMode === "solar_system" ? "active" : ""}
          onClick={() => setViewMode("solar_system")}
        >
          Solar System
        </button>
        <button
          className={viewMode === "earth_orbit" ? "active" : ""}
          onClick={() => setViewMode("earth_orbit")}
        >
          Earth Orbit
        </button>
      </div>

      <div className="search-container">
        <input
          className="search-input"
          type="text"
          placeholder="Search objects (ISS, Mars, Hubble...)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => results.length > 0 && setShowResults(true)}
          onBlur={() => setTimeout(() => setShowResults(false), 200)}
        />
        {query && (
          <button className="search-clear" onClick={handleClear}>
            &times;
          </button>
        )}
        {showResults && results.length > 0 && (
          <div className="search-results">
            {results.map((obj) => (
              <div
                key={obj.id}
                className="search-result-item"
                onMouseDown={() => handleSelect(obj)}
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

      <div className="stats-badge">
        <span className="stats-count">{totalStr}</span>
        <span className="stats-label"> objects tracked</span>
      </div>
    </div>
  );
}
