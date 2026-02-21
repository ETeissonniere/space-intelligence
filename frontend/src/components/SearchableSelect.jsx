import React, { useState, useRef, useEffect } from "react";

export default function SearchableSelect({ value, options, placeholder, onChange, formatLabel }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const inputRef = useRef(null);
  const containerRef = useRef(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handleClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setSearch("");
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  // Focus input when opened
  useEffect(() => {
    if (open && inputRef.current) inputRef.current.focus();
  }, [open]);

  const filtered = (options || []).filter((opt) => {
    if (!search) return true;
    const label = formatLabel ? formatLabel(opt.value) : opt.value;
    return label.toLowerCase().includes(search.toLowerCase()) ||
           opt.value.toLowerCase().includes(search.toLowerCase());
  });

  const selectedLabel = value
    ? (formatLabel ? formatLabel(value) : value)
    : placeholder;

  return (
    <div className="searchable-select" ref={containerRef}>
      <button
        className={`searchable-select-trigger ${value ? "has-value" : ""}`}
        onClick={() => { setOpen(!open); setSearch(""); }}
        type="button"
      >
        <span className="searchable-select-text">{selectedLabel}</span>
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <polyline points="6,9 12,15 18,9" />
        </svg>
      </button>

      {open && (
        <div className="searchable-select-dropdown">
          <input
            ref={inputRef}
            className="searchable-select-search"
            type="text"
            placeholder="Search..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") { setOpen(false); setSearch(""); }
            }}
          />
          <div className="searchable-select-options">
            <div
              className={`searchable-select-option ${!value ? "selected" : ""}`}
              onClick={() => { onChange(""); setOpen(false); setSearch(""); }}
            >
              {placeholder}
            </div>
            {filtered.map((opt) => (
              <div
                key={opt.value}
                className={`searchable-select-option ${opt.value === value ? "selected" : ""}`}
                onClick={() => { onChange(opt.value); setOpen(false); setSearch(""); }}
              >
                <span>{formatLabel ? formatLabel(opt.value) : opt.value}</span>
                <span className="searchable-select-count">{opt.count.toLocaleString()}</span>
              </div>
            ))}
            {filtered.length === 0 && (
              <div className="searchable-select-empty">No matches</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
