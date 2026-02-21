import React, { useEffect, useState } from "react";
import { useStore } from "../store.js";
import { getFilterOptions } from "../api/client.js";

export default function FilterPanel() {
  const { viewMode, filterOptions, setFilterOptions, activeFilters, setActiveFilters } =
    useStore();
  const [open, setOpen] = useState(false);
  const lastViewRef = React.useRef(null);

  useEffect(() => {
    const viewParam = viewMode === "earth_orbit" ? "earth" : "all";
    if (!filterOptions || lastViewRef.current !== viewParam) {
      lastViewRef.current = viewParam;
      getFilterOptions(viewParam)
        .then(setFilterOptions)
        .catch((e) => console.warn("Failed to load filters:", e));
    }
  }, [viewMode]);

  const hasFilters = Object.values(activeFilters).some((v) => v);
  const filterCount = Object.values(activeFilters).filter((v) => v).length;

  const updateFilter = (key, value) => {
    const next = { ...activeFilters, [key]: value || undefined };
    // Remove undefined keys
    Object.keys(next).forEach((k) => {
      if (!next[k]) delete next[k];
    });
    setActiveFilters(next);
  };

  const clearAll = () => {
    setActiveFilters({});
  };

  return (
    <div className="filter-panel-wrapper">
      <button
        className={`filter-toggle ${hasFilters ? "has-filters" : ""}`}
        onClick={() => setOpen(!open)}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polygon points="22,3 2,3 10,12.46 10,19 14,21 14,12.46" />
        </svg>
        Filters
        {filterCount > 0 && (
          <span className="filter-count">{filterCount}</span>
        )}
      </button>

      {open && (
        <div className="filter-dropdown">
          <div className="filter-row">
            <label>Type</label>
            <select
              value={activeFilters.type || ""}
              onChange={(e) => updateFilter("type", e.target.value)}
            >
              <option value="">All types</option>
              {filterOptions?.types?.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.value.replace("_", " ")} ({t.count.toLocaleString()})
                </option>
              ))}
            </select>
          </div>

          <div className="filter-row">
            <label>Source</label>
            <select
              value={activeFilters.source || ""}
              onChange={(e) => updateFilter("source", e.target.value)}
            >
              <option value="">All sources</option>
              {filterOptions?.sources?.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.value} ({s.count.toLocaleString()})
                </option>
              ))}
            </select>
          </div>

          <div className="filter-row">
            <label>Owner</label>
            <select
              value={activeFilters.owner || ""}
              onChange={(e) => updateFilter("owner", e.target.value)}
            >
              <option value="">All owners</option>
              {filterOptions?.owners?.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.value} ({o.count.toLocaleString()})
                </option>
              ))}
            </select>
          </div>

          <div className="filter-row">
            <label>Country</label>
            <select
              value={activeFilters.country || ""}
              onChange={(e) => updateFilter("country", e.target.value)}
            >
              <option value="">All countries</option>
              {filterOptions?.countries?.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.value} ({c.count.toLocaleString()})
                </option>
              ))}
            </select>
          </div>

          <div className="filter-row">
            <label className="filter-checkbox-label">
              <input
                type="checkbox"
                checked={activeFilters.hazardous === "true"}
                onChange={(e) =>
                  updateFilter("hazardous", e.target.checked ? "true" : undefined)
                }
              />
              Hazardous only
            </label>
          </div>

          {hasFilters && (
            <button className="filter-clear-btn" onClick={clearAll}>
              Clear all filters
            </button>
          )}
        </div>
      )}
    </div>
  );
}
