import React from "react";
import { useStore } from "../store.js";
import { COLOR_MODES } from "../scene/constants.js";

export default function ColorModeSelector() {
  const { colorMode, setColorMode, viewMode } = useStore();

  // Only show in Earth orbit view (satellites have meaningful color modes)
  if (viewMode !== "earth_orbit") return null;

  return (
    <div className="color-mode-selector">
      <span className="color-mode-label">Color by</span>
      <div className="color-mode-buttons">
        {Object.entries(COLOR_MODES).map(([key, mode]) => (
          <button
            key={key}
            className={colorMode === key ? "active" : ""}
            onClick={() => setColorMode(key)}
          >
            {mode.label}
          </button>
        ))}
      </div>
    </div>
  );
}
