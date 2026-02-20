import React from "react";

export default function LoadingScreen() {
  return (
    <div className="loading-screen">
      <h1>SatDB</h1>
      <div className="loading-spinner" />
      <p className="loading-text">Loading solar system data...</p>
    </div>
  );
}
