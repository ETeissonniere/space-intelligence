import React, { useState, useEffect, useRef } from "react";
import { getWorkerStatus } from "../api/client.js";

const INGESTER_LABELS = {
  celestrak: "CelesTrak",
  horizons: "Horizons",
  sbdb: "SBDB",
  neows: "NeoWs",
  jsr: "JSR GCAT",
  satcat_status: "SATCAT Status",
  orgs: "Orgs",
  cad: "Close Approach",
  sentry: "Sentry",

  satnogs: "SatNOGS",
  dsn: "DSN Feed",
};

function StateIndicator({ state }) {
  if (state === "running") {
    return <span className="worker-spinner" />;
  }
  const dot = {
    completed: { color: "#4caf82", title: "Completed" },
    failed: { color: "#e05555", title: "Failed" },
    pending: { color: "#888888", title: "Pending" },
    idle: { color: "#445566", title: "Idle" },
  }[state] || { color: "#445566", title: state };

  return (
    <span
      className="worker-state-dot"
      style={{ background: dot.color }}
      title={dot.title}
    />
  );
}

function StateLabel({ state }) {
  const styles = {
    running: { color: "#88bbff" },
    completed: { color: "#4caf82" },
    failed: { color: "#e05555" },
    pending: { color: "#888888" },
    idle: { color: "#445566" },
  };
  return (
    <span className="worker-state-label" style={styles[state] || styles.idle}>
      {state}
    </span>
  );
}

export default function WorkerStatus() {
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState({});
  const intervalRef = useRef(null);

  // Fetch status on mount and periodically (faster when expanded)
  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const data = await getWorkerStatus();
        setStatus(data);
      } catch {
        // silently ignore fetch errors
      }
    };

    fetchStatus();
    const interval = expanded ? 5000 : 30000;
    intervalRef.current = setInterval(fetchStatus, interval);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [expanded]);

  // Merge API status with known ingesters so unreported ones show as "pending"
  const merged = {};
  for (const key of Object.keys(INGESTER_LABELS)) {
    merged[key] = status[key] || { state: "pending", message: "" };
  }
  // Include any extra keys from the API not in INGESTER_LABELS
  for (const [key, val] of Object.entries(status)) {
    if (!merged[key]) merged[key] = val;
  }

  const entries = Object.entries(merged);
  const completed = entries.filter(([, v]) => v.state === "completed").length;
  const running = entries.filter(([, v]) => v.state === "running").length;
  const failed = entries.filter(([, v]) => v.state === "failed").length;
  const total = entries.length;

  let summaryColor = "#7788bb";
  if (failed > 0) summaryColor = "#e05555";
  else if (running > 0) summaryColor = "#88bbff";
  else if (total > 0 && completed === total) summaryColor = "#4caf82";

  return (
    <div className="worker-status">
      <button
        className={`worker-toggle${expanded ? " expanded" : ""}`}
        onClick={() => setExpanded((v) => !v)}
        title="Worker ingestion status"
      >
        <span className="worker-toggle-icon">
          {running > 0 ? <span className="worker-spinner small" /> : <span className="worker-icon-dot" style={{ background: summaryColor }} />}
        </span>
        <span className="worker-toggle-label">Ingesters</span>
        {total > 0 && (
          <span className="worker-toggle-count" style={{ color: summaryColor }}>
            {completed}/{total}
          </span>
        )}
        <span className="worker-toggle-chevron">{expanded ? "▲" : "▼"}</span>
      </button>

      {expanded && (
        <div className="worker-panel">
          <div className="worker-panel-header">
            <span className="worker-panel-title">Ingestion Workers</span>
            {running > 0 && (
              <span className="worker-panel-running">{running} running</span>
            )}
          </div>
          {total === 0 ? (
            <div className="worker-panel-empty">No status data yet</div>
          ) : (
            <div className="worker-panel-list">
              {entries.map(([name, info]) => (
                <div key={name} className="worker-row">
                  <StateIndicator state={info.state} />
                  <span className="worker-row-name">
                    {INGESTER_LABELS[name] || name}
                  </span>
                  <StateLabel state={info.state} />
                  {info.message ? (
                    <span className="worker-row-message" title={info.message}>
                      {info.message}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
