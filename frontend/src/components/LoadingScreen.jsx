import React from "react";
import { useStore } from "../store.js";

export default function LoadingScreen() {
  const { stats, planetPositions, satellitePositions, asteroidElements } = useStore();

  const planets = planetPositions?.bodies?.length || 0;
  const satellites = satellitePositions?.count || 0;
  const asteroids = asteroidElements?.count || 0;

  // Expected totals from stats for progress calculation
  const expectedSats = stats
    ? (stats.by_type?.satellite || 0) + (stats.by_type?.debris || 0) + (stats.by_type?.rocket_body || 0)
    : 0;
  const expectedAsteroids = stats
    ? (stats.by_type?.asteroid || 0) + (stats.by_type?.comet || 0)
    : 0;

  // Weighted progress: stats (5%) + planets (10%) + satellites (45%) + asteroids (40%)
  let progress = 0;
  if (stats) progress += 5;
  if (planets > 0) progress += 10;
  if (expectedSats > 0) progress += (Math.min(satellites / expectedSats, 1)) * 45;
  else if (satellites > 0) progress += 45;
  if (expectedAsteroids > 0) progress += (Math.min(asteroids / expectedAsteroids, 1)) * 40;
  else if (asteroids > 0) progress += 40;
  progress = Math.round(Math.min(progress, 100));

  let statusText = "Connecting to database...";
  if (progress >= 100) {
    statusText = "Ready";
  } else if (satellites > 0 || asteroids > 0) {
    const parts = [];
    if (expectedSats > 0 && satellites < expectedSats)
      parts.push(`Loading satellites... ${satellites.toLocaleString()} / ${expectedSats.toLocaleString()}`);
    if (expectedAsteroids > 0 && asteroids < expectedAsteroids)
      parts.push(`Loading asteroids... ${asteroids.toLocaleString()} / ${expectedAsteroids.toLocaleString()}`);
    statusText = parts.join("  ·  ") || "Finalizing...";
  } else if (stats) {
    statusText = "Loading planetary data...";
  }

  return (
    <div className="loading-screen">
      {/* Starfield */}
      <div className="ls-stars ls-stars-1" />
      <div className="ls-stars ls-stars-2" />

      {/* Orbital rings */}
      <div className="ls-orbits">
        <div className="ls-ring ls-ring-1">
          <div className="ls-dot" />
        </div>
        <div className="ls-ring ls-ring-2">
          <div className="ls-dot" />
        </div>
        <div className="ls-ring ls-ring-3">
          <div className="ls-dot" />
        </div>
        <div className="ls-core" />
      </div>

      {/* Title */}
      <h1 className="ls-title">Space Intelligence</h1>
      <p className="ls-tagline">Real-time orbital awareness</p>

      {/* Progress bar */}
      <div className="ls-progress-track">
        <div className="ls-progress-fill" style={{ width: `${progress}%` }} />
      </div>
      <p className="ls-progress-label">{statusText}</p>

      {/* Stats */}
      <div className="loading-stats">
        <LoadingStat label="Planets" count={planets} done={planets > 0} />
        <LoadingStat label="Satellites" count={satellites} expected={expectedSats} />
        <LoadingStat label="Asteroids" count={asteroids} expected={expectedAsteroids} />
      </div>
      {stats && (
        <p className="loading-total">
          {stats.total_objects.toLocaleString()} objects in database
        </p>
      )}
    </div>
  );
}

function LoadingStat({ label, count, done, expected }) {
  const isDone = done || (expected != null && count >= expected && count > 0);
  return (
    <div className={`loading-stat ${isDone ? "done" : count > 0 ? "loading" : ""}`}>
      <span className="loading-stat-label">{label}</span>
      <span className="loading-stat-count">
        {count > 0 ? count.toLocaleString() : "..."}
      </span>
    </div>
  );
}
