import React from "react";
import { useStore } from "../store.js";

const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;
const mod = isMac ? "\u2318" : "Ctrl";

const SHORTCUTS = [
  { keys: `${mod}+K`, action: "Search" },
  { keys: "Space", action: "Play / Pause" },
  { keys: "1", action: "Solar System view" },
  { keys: "2", action: "Earth Orbit view" },
  { keys: "3", action: "Insights" },
  { keys: "4", action: "DSN overview" },
  { keys: "Esc", action: "Deselect" },
  { keys: "?", action: "Toggle shortcuts" },
];

export default function KeyboardShortcuts() {
  const { shortcutsVisible, toggleShortcutsVisible } = useStore();

  return (
    <>
      <button
        className="shortcuts-trigger"
        onClick={toggleShortcutsVisible}
        title="Keyboard shortcuts (?)"
      >
        ?
      </button>

      {shortcutsVisible && (
        <div className="shortcuts-overlay" onClick={toggleShortcutsVisible}>
          <div className="shortcuts-panel" onClick={(e) => e.stopPropagation()}>
            <div className="shortcuts-header">
              <h3>Keyboard Shortcuts</h3>
              <button className="shortcuts-close" onClick={toggleShortcutsVisible}>
                &times;
              </button>
            </div>
            <div className="shortcuts-list">
              {SHORTCUTS.map((s) => (
                <div key={s.keys} className="shortcut-row">
                  <kbd className="shortcut-keys">{s.keys}</kbd>
                  <span className="shortcut-action">{s.action}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
