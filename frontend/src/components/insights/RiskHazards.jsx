import React from "react";

const ORBIT_CLASS_LABELS = {
  APO: "Apollo",
  AMO: "Amor",
  ATE: "Aten",
  IEO: "Atira",
};

function ObjectLink({ id, name, onSelect }) {
  return (
    <span className="insight-object-link" onClick={() => onSelect(id)}>
      {name}
    </span>
  );
}

export default function RiskHazards({ data, onSelectObject }) {
  if (!data) return null;

  const phas = data.pha_objects || [];

  return (
    <div className="insights-section">
      <h2 className="insights-section-title">Risk & Hazards</h2>

      <div className="insights-stat-cards">
        <div className="insights-stat-card">
          <span className="insights-stat-value hazardous">
            {data.pha_count.toLocaleString()}
          </span>
          <span className="insights-stat-label">
            Potentially Hazardous Asteroids
          </span>
        </div>
      </div>

      <div className="insights-subsection">
        <h3 className="insights-subsection-title">Largest PHAs (by brightness)</h3>
        {phas.length === 0 ? (
          <div className="insights-empty">No PHA data</div>
        ) : (
          <table className="insights-table">
            <thead>
              <tr>
                <th>Object</th>
                <th>Class</th>
                <th>H (mag)</th>
                <th>Radius</th>
              </tr>
            </thead>
            <tbody>
              {phas.map((obj) => (
                <tr key={obj.id}>
                  <td>
                    <ObjectLink id={obj.id} name={obj.name} onSelect={onSelectObject} />
                  </td>
                  <td>{ORBIT_CLASS_LABELS[obj.orbit_class] || obj.orbit_class || "—"}</td>
                  <td>{obj.absolute_magnitude != null ? obj.absolute_magnitude.toFixed(1) : "—"}</td>
                  <td>{obj.radius_km != null ? `${obj.radius_km.toFixed(1)} km` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {data.impact_risk.length > 0 && (
        <div className="insights-subsection">
          <h3 className="insights-subsection-title">Impact Risk (Torino Scale)</h3>
          <table className="insights-table">
            <thead>
              <tr>
                <th>Object</th>
                <th>Torino</th>
                <th>Palermo</th>
              </tr>
            </thead>
            <tbody>
              {data.impact_risk.map((obj) => (
                <tr key={obj.id}>
                  <td>
                    <ObjectLink id={obj.id} name={obj.name} onSelect={onSelectObject} />
                  </td>
                  <td>{obj.torino_scale}</td>
                  <td>{obj.palermo_scale ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data.closest_approaches.length > 0 && (
        <div className="insights-subsection">
          <h3 className="insights-subsection-title">Closest Approaches</h3>
          <table className="insights-table">
            <thead>
              <tr>
                <th>Object</th>
                <th>Date</th>
                <th>Distance (km)</th>
                <th>Velocity (km/s)</th>
              </tr>
            </thead>
            <tbody>
              {data.closest_approaches.map((ca, i) => (
                <tr key={`${ca.id}-${i}`}>
                  <td>
                    <ObjectLink id={ca.id} name={ca.name} onSelect={onSelectObject} />
                  </td>
                  <td>{ca.date ? new Date(ca.date).toLocaleDateString() : "—"}</td>
                  <td>{ca.miss_distance_km != null ? Number(ca.miss_distance_km).toLocaleString() : "—"}</td>
                  <td>{ca.relative_velocity_kms != null ? Number(ca.relative_velocity_kms).toFixed(1) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
