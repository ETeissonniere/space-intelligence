import React, { useEffect, useState } from "react";
import { useStore } from "../store.js";
import { getFilterOptions } from "../api/client.js";
import { getStateName, getOwnerName } from "../data/orgNames.js";
import { formatDiscipline } from "../data/disciplineLabels.js";
import { getComposition } from "../data/spectralTypes.js";
import SearchableSelect from "./SearchableSelect.jsx";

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
    Object.keys(next).forEach((k) => {
      if (!next[k]) delete next[k];
    });
    setActiveFilters(next);
  };

  const clearAll = () => {
    setActiveFilters({});
  };

  const formatType = (v) => v.replace("_", " ");
  const formatOwner = (v) => getOwnerName(v);
  const formatCountry = (v) => getStateName(v);
  const OPS_STATUS_LABELS = {
    "+": "Operational",
    "-": "Nonoperational",
    "P": "Partially Operational",
    "B": "Backup/Standby",
    "S": "Spare",
    "X": "Extended Mission",
    "D": "Decayed",
    "?": "Unknown",
  };
  const formatOpsStatus = (v) => OPS_STATUS_LABELS[v] || v;
  const formatSpectral = (v) => {
    const comp = getComposition(v);
    return comp ? `${v} — ${comp.category}` : v;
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
            <SearchableSelect
              value={activeFilters.type || ""}
              options={filterOptions?.types}
              placeholder="All types"
              onChange={(v) => updateFilter("type", v)}
              formatLabel={formatType}
            />
          </div>

          <div className="filter-row">
            <label>Source</label>
            <SearchableSelect
              value={activeFilters.source || ""}
              options={filterOptions?.sources}
              placeholder="All sources"
              onChange={(v) => updateFilter("source", v)}
            />
          </div>

          <div className="filter-row">
            <label>Owner</label>
            <SearchableSelect
              value={activeFilters.owner || ""}
              options={filterOptions?.owners}
              placeholder="All owners"
              onChange={(v) => updateFilter("owner", v)}
              formatLabel={formatOwner}
            />
          </div>

          <div className="filter-row">
            <label>Country</label>
            <SearchableSelect
              value={activeFilters.country || ""}
              options={filterOptions?.countries}
              placeholder="All countries"
              onChange={(v) => updateFilter("country", v)}
              formatLabel={formatCountry}
            />
          </div>

          <div className="filter-row">
            <label>Mission</label>
            <SearchableSelect
              value={activeFilters.discipline || ""}
              options={filterOptions?.disciplines}
              placeholder="All missions"
              onChange={(v) => updateFilter("discipline", v)}
              formatLabel={formatDiscipline}
            />
          </div>

          <div className="filter-row">
            <label>Op Status</label>
            <SearchableSelect
              value={activeFilters.ops_status || ""}
              options={filterOptions?.ops_statuses}
              placeholder="All statuses"
              onChange={(v) => updateFilter("ops_status", v)}
              formatLabel={formatOpsStatus}
            />
          </div>

          <div className="filter-row">
            <label>Composition</label>
            <SearchableSelect
              value={activeFilters.spectral_type || ""}
              options={filterOptions?.spectral_types}
              placeholder="All compositions"
              onChange={(v) => updateFilter("spectral_type", v)}
              formatLabel={formatSpectral}
            />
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
