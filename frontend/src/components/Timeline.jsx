import React from "react";
import { useStore } from "../store.js";

const SPEEDS = [1, 10, 100, 1000, 10000, 100000, 1000000];

const formatSpeed = (s) => {
  if (s >= 1000000) return `${s / 1000000}M`;
  if (s >= 1000) return `${s / 1000}k`;
  return `${s}`;
};

export default function Timeline() {
  const { currentTime, isPlaying, playSpeed, togglePlay, setPlaySpeed, setCurrentTime } = useStore();

  const handleDateChange = (e) => {
    const date = new Date(e.target.value);
    if (!isNaN(date.getTime())) {
      setCurrentTime(date);
    }
  };

  const handleNow = () => setCurrentTime(new Date());

  const formatDate = (d) => {
    return d.toISOString().replace("T", " ").slice(0, 19) + " UTC";
  };

  const dateInputValue = currentTime.toISOString().slice(0, 16);

  return (
    <div className="timeline">
      <button className="timeline-play-btn" onClick={togglePlay} title="Space">
        {isPlaying ? (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <rect x="5" y="4" width="5" height="16" rx="1" />
            <rect x="14" y="4" width="5" height="16" rx="1" />
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="6,4 20,12 6,20" />
          </svg>
        )}
      </button>

      <div className="timeline-speed-group">
        {SPEEDS.map((s) => (
          <button
            key={s}
            className={playSpeed === s ? "active" : ""}
            onClick={() => setPlaySpeed(s)}
          >
            {formatSpeed(s)}x
          </button>
        ))}
      </div>

      <div className="timeline-separator" />

      <span className="timeline-date">{formatDate(currentTime)}</span>

      <input
        type="datetime-local"
        value={dateInputValue}
        onChange={handleDateChange}
      />

      <button className="timeline-now-btn" onClick={handleNow}>Now</button>
    </div>
  );
}
