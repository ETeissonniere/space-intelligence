import React from "react";
import { useStore } from "../store.js";

export default function LoadingScreen() {
  const { stats, planetPositions, satellitePositions, asteroidElements } = useStore();

  const planets = planetPositions?.bodies?.length || 0;
  const satellites = satellitePositions?.count || 0;
  const asteroids = asteroidElements?.count || 0;

  return (
    <div className="loading-screen">
      <h1>SatDB</h1>
      <div className="loading-spinner" />
      <p className="loading-text">Loading solar system data...</p>
      <div className="loading-stats">
        <LoadingStat label="Planets" count={planets} done={planets > 0} />
        <LoadingStat label="Satellites" count={satellites} done={satellites > 0} />
        <LoadingStat label="Asteroids" count={asteroids} done={asteroids > 0} />
      </div>
      {stats && (
        <p className="loading-total">
          {stats.total_objects.toLocaleString()} objects in database
        </p>
      )}
    </div>
  );
}

function LoadingStat({ label, count, done }) {
  return (
    <div className={`loading-stat ${done ? "done" : ""}`}>
      <span className="loading-stat-label">{label}</span>
      <span className="loading-stat-count">
        {done ? count.toLocaleString() : "..."}
      </span>
    </div>
  );
}
