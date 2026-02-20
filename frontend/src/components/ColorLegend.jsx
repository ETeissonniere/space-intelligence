import React from "react";
import { useStore } from "../store.js";
import { COLOR_MODES } from "../scene/constants.js";

function colorToCSS(rgb) {
  return `rgb(${Math.round(rgb[0] * 255)}, ${Math.round(rgb[1] * 255)}, ${Math.round(rgb[2] * 255)})`;
}

export default function ColorLegend() {
  const { colorMode, viewMode } = useStore();

  if (viewMode !== "earth_orbit") return null;

  const mode = COLOR_MODES[colorMode];
  if (!mode) return null;

  return (
    <div className="color-legend">
      {mode.entries.map((entry) => (
        <div key={entry.key} className="color-legend-item">
          <span
            className="color-legend-dot"
            style={{ background: colorToCSS(entry.color) }}
          />
          <span className="color-legend-label">{entry.label}</span>
        </div>
      ))}
    </div>
  );
}
