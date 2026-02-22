import React, { useState, useRef, useEffect } from "react";

export default function SearchableSelect({ value, options, placeholder, onChange, formatLabel }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const inputRef = useRef(null);
  const containerRef = useRef(null);
  const optionsListRef = useRef(null);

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

  // Reset highlight when search text changes
  useEffect(() => {
    setHighlightedIndex(-1);
  }, [search]);

  // Auto-scroll highlighted item into view
  useEffect(() => {
    if (highlightedIndex < 0 || !optionsListRef.current) return;
    // +1 to account for the placeholder option at index 0
    const items = optionsListRef.current.children;
    const targetIdx = highlightedIndex + 1;
    if (items[targetIdx]) {
      items[targetIdx].scrollIntoView({ block: "nearest" });
    }
  }, [highlightedIndex]);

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
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setHighlightedIndex((prev) =>
                  prev < filtered.length - 1 ? prev + 1 : 0
                );
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setHighlightedIndex((prev) =>
                  prev > 0 ? prev - 1 : filtered.length - 1
                );
              } else if (e.key === "Enter") {
                e.preventDefault();
                if (highlightedIndex >= 0 && highlightedIndex < filtered.length) {
                  onChange(filtered[highlightedIndex].value);
                  setOpen(false);
                  setSearch("");
                }
              } else if (e.key === "Escape") { setOpen(false); setSearch(""); }
            }}
          />
          <div className="searchable-select-options" ref={optionsListRef}>
            <div
              className={`searchable-select-option ${!value ? "selected" : ""}`}
              onClick={() => { onChange(""); setOpen(false); setSearch(""); }}
            >
              {placeholder}
            </div>
            {filtered.map((opt, idx) => (
              <div
                key={opt.value}
                className={`searchable-select-option ${opt.value === value ? "selected" : ""}${idx === highlightedIndex ? " highlighted" : ""}`}
                onClick={() => { onChange(opt.value); setOpen(false); setSearch(""); }}
                onMouseEnter={() => setHighlightedIndex(idx)}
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
