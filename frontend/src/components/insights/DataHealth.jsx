import React from "react";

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
};

// Expected update intervals per source (hours)
const EXPECTED_INTERVALS = {
  celestrak: 24,
  sbdb: 48,
  neows: 24,
  horizons: 168,
  jsr: 168,
  satcat_status: 24,
  orgs: 168,
  cad: 48,
  sentry: 48,
  satnogs: 24,
};

function freshnessDot(source, isoStr) {
  if (!isoStr) return "red";
  const hoursAgo = (Date.now() - new Date(isoStr).getTime()) / 3600000;
  const expected = EXPECTED_INTERVALS[source] || 48;
  if (hoursAgo < expected) return "green";
  if (hoursAgo < expected * 2) return "yellow";
  return "red";
}

function WorkerSummary({ status }) {
  if (!status || Object.keys(status).length === 0) {
    return <div className="insights-empty">No worker data</div>;
  }

  const entries = Object.entries(status);
  const completed = entries.filter(([, v]) => v.state === "completed").length;
  const running = entries.filter(([, v]) => v.state === "running").length;
  const failed = entries.filter(([, v]) => v.state === "failed").length;

  return (
    <div className="insights-worker-summary">
      <div className="insights-worker-row">
        <span className="insights-freshness-dot green" />
        <span>{completed} completed</span>
      </div>
      {running > 0 && (
        <div className="insights-worker-row">
          <span className="worker-spinner" />
          <span>{running} running</span>
        </div>
      )}
      {failed > 0 && (
        <div className="insights-worker-row">
          <span className="insights-freshness-dot red" />
          <span>{failed} failed</span>
        </div>
      )}
      <div className="insights-worker-detail">
        {entries.map(([name, info]) => (
          <div key={name} className="insights-worker-item">
            <span className={`insights-freshness-dot ${info.state === "completed" ? "green" : info.state === "failed" ? "red" : info.state === "running" ? "blue" : "gray"}`} />
            <span className="insights-worker-name">
              {INGESTER_LABELS[name] || name}
            </span>
            <span className="insights-worker-state">{info.state}</span>
            {info.message && (
              <span className="insights-worker-msg" title={info.message}>
                {info.message}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DataHealth({ data }) {
  if (!data) return null;

  return (
    <div className="insights-section">
      <h2 className="insights-section-title">Data Health</h2>

      <div className="insights-stat-cards">
        <div className="insights-stat-card">
          <span className="insights-stat-value">
            {data.total_objects.toLocaleString()}
          </span>
          <span className="insights-stat-label">Total Objects</span>
        </div>
        {Object.entries(data.by_type).map(([type, count]) => (
          <div key={type} className="insights-stat-card small">
            <span className="insights-stat-value">{count.toLocaleString()}</span>
            <span className="insights-stat-label">{type.replace("_", " ")}</span>
          </div>
        ))}
      </div>

      <div className="insights-subsection">
        <h3 className="insights-subsection-title">Source Freshness</h3>
        <table className="insights-table">
          <thead>
            <tr>
              <th></th>
              <th>Source</th>
              <th>Last Update</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(data.last_update).map(([source, ts]) => (
              <tr key={source}>
                <td>
                  <span className={`insights-freshness-dot ${freshnessDot(source, ts)}`} />
                </td>
                <td>{source}</td>
                <td>{ts ? new Date(ts).toLocaleString() : "Never"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="insights-subsection">
        <h3 className="insights-subsection-title">Worker Status</h3>
        <WorkerSummary status={data.worker_status} />
      </div>
    </div>
  );
}
