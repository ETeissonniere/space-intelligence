import React, { useEffect, useState } from "react";
import { useStore } from "../store.js";
import { getDsnStatus } from "../api/client.js";

export default function DsnOverview() {
  const { dsnOverviewVisible, toggleDsnOverview, selectObject } = useStore();
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!dsnOverviewVisible) return;
    let active = true;

    const poll = async () => {
      try {
        const result = await getDsnStatus();
        if (active) setData(result);
      } catch (e) {
        console.warn("DSN status fetch failed:", e);
      }
    };

    poll();
    const interval = setInterval(poll, 10000);
    return () => { active = false; clearInterval(interval); };
  }, [dsnOverviewVisible]);

  if (!dsnOverviewVisible) return null;

  const stations = data?.stations || {};
  const stationOrder = ["gdscc", "mdscc", "cdscc"];
  const stationLabels = {
    gdscc: "Goldstone, CA",
    mdscc: "Madrid, Spain",
    cdscc: "Canberra, Australia",
  };

  // Build ordered station list, falling back to whatever keys exist
  const orderedStations = stationOrder
    .filter(key => stations[key])
    .map(key => ({ key, ...stations[key] }));

  // Add any stations not in our expected order
  for (const [key, station] of Object.entries(stations)) {
    if (!stationOrder.includes(key)) {
      orderedStations.push({ key, ...station });
    }
  }

  return (
    <div className="dsn-overlay" onClick={(e) => { if (e.target === e.currentTarget) toggleDsnOverview(); }}>
      <div className="dsn-modal">
        <div className="dsn-modal-header">
          <div>
            <h2 className="dsn-modal-title">Deep Space Network</h2>
            <span className="dsn-modal-subtitle">Live Status</span>
          </div>
          <div className="dsn-modal-header-right">
            {data?.updated_at && (
              <span className="dsn-updated">
                Updated: {new Date(data.updated_at).toLocaleTimeString()}
              </span>
            )}
            <button className="dsn-modal-close" onClick={toggleDsnOverview}>&times;</button>
          </div>
        </div>

        <div className="dsn-stations-grid">
          {orderedStations.map(station => (
            <div key={station.key} className="dsn-station-card">
              <div className="dsn-station-name">
                {stationLabels[station.key] || station.friendly_name || station.name}
              </div>
              {station.dishes && station.dishes.length > 0 ? (
                station.dishes.map((dish, di) => (
                  <DsnDish key={di} dish={dish} />
                ))
              ) : (
                <div className="dsn-dish-idle">No active dishes</div>
              )}
            </div>
          ))}
          {orderedStations.length === 0 && (
            <div className="dsn-no-data">
              {data ? "No station data available" : "Loading DSN status..."}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DsnDish({ dish }) {
  const hasTargets = dish.targets && dish.targets.length > 0;
  const hasSignals = (dish.down_signals?.length > 0) || (dish.up_signals?.length > 0);
  const isActive = hasTargets && hasSignals;

  return (
    <div className={`dsn-dish-card ${isActive ? "active" : "idle"}`}>
      <div className="dsn-dish-header">
        <span className="dsn-dish-name">{dish.name}</span>
        {dish.azimuth && dish.elevation && (
          <span className="dsn-dish-angles">
            Az {parseFloat(dish.azimuth).toFixed(0)}° El {parseFloat(dish.elevation).toFixed(0)}°
          </span>
        )}
      </div>

      {isActive ? (
        <>
          {dish.targets.map((target, ti) => (
            <div key={ti} className="dsn-target">
              <span className="dsn-target-name">{target.name || target.id}</span>
              {target.downleg_range && (
                <span className="dsn-target-range">{formatDsnRange(target.downleg_range)}</span>
              )}
            </div>
          ))}
          {dish.down_signals?.filter(s => s.spacecraft).map((sig, si) => (
            <div key={`d${si}`} className="dsn-signal-row">
              <span className="dsn-signal-dir">▼</span>
              <span className="dsn-signal-sc">{sig.spacecraft}</span>
              <span className="dsn-signal-type">{sig.signal_type || ""}</span>
              {sig.data_rate && sig.data_rate !== "0" && (
                <span className="dsn-signal-rate">{formatDsnRate(sig.data_rate)}</span>
              )}
            </div>
          ))}
          {dish.up_signals?.filter(s => s.spacecraft).map((sig, si) => (
            <div key={`u${si}`} className="dsn-signal-row">
              <span className="dsn-signal-dir">▲</span>
              <span className="dsn-signal-sc">{sig.spacecraft}</span>
              <span className="dsn-signal-type">{sig.signal_type || ""}</span>
              {sig.data_rate && sig.data_rate !== "0" && (
                <span className="dsn-signal-rate">{formatDsnRate(sig.data_rate)}</span>
              )}
            </div>
          ))}
        </>
      ) : (
        <div className="dsn-dish-idle-label">Idle</div>
      )}
    </div>
  );
}

function formatDsnRange(rangeStr) {
  const km = parseFloat(rangeStr);
  if (isNaN(km)) return rangeStr;
  const AU = 149597870.7;
  if (km > AU) return `${(km / AU).toFixed(2)} AU`;
  if (km > 1e9) return `${(km / 1e9).toFixed(1)}B km`;
  if (km > 1e6) return `${(km / 1e6).toFixed(0)}M km`;
  return `${Math.round(km).toLocaleString()} km`;
}

function formatDsnRate(rateStr) {
  const bps = parseFloat(rateStr);
  if (isNaN(bps)) return rateStr;
  if (bps >= 1e6) return `${(bps / 1e6).toFixed(1)} Mbps`;
  if (bps >= 1e3) return `${(bps / 1e3).toFixed(0)} kbps`;
  return `${Math.round(bps)} bps`;
}
