import React from "react";
import { useStore } from "../store.js";
import { COLOR_MODES, SOLAR_COLOR_MODES } from "../scene/constants.js";

export default function ColorModeSelector() {
  const { colorMode, setColorMode, viewMode } = useStore();

  const modes = viewMode === "solar_system" ? SOLAR_COLOR_MODES : COLOR_MODES;

  return (
    <div className="color-mode-selector">
      <span className="color-mode-label">Color by</span>
      <div className="color-mode-buttons">
        {Object.entries(modes).map(([key, mode]) => (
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
