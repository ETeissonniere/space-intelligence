import React from "react";
import { useStore } from "../store.js";

const SPEEDS = [1, 10, 100, 1000, 10000];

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
      <button onClick={togglePlay}>{isPlaying ? "Pause" : "Play"}</button>

      {SPEEDS.map((s) => (
        <button
          key={s}
          className={playSpeed === s ? "active" : ""}
          onClick={() => setPlaySpeed(s)}
        >
          {s}x
        </button>
      ))}

      <span className="timeline-date">{formatDate(currentTime)}</span>

      <input
        type="datetime-local"
        value={dateInputValue}
        onChange={handleDateChange}
      />

      <button onClick={handleNow}>Now</button>
    </div>
  );
}
