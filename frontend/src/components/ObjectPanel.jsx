import React, { useEffect, useState } from "react";
import { useStore } from "../store.js";
import { getObject } from "../api/client.js";
import { getStateName, getOwnerName } from "../data/orgNames.js";

const TABS = ["Overview", "Orbit", "Details"];

const OPS_STATUS_LABELS = {
  "+": { label: "Operational", color: "#22c55e" },
  "-": { label: "Nonoperational", color: "#ef4444" },
  "P": { label: "Partially Operational", color: "#eab308" },
  "B": { label: "Backup/Standby", color: "#eab308" },
  "S": { label: "Spare", color: "#eab308" },
  "X": { label: "Extended Mission", color: "#3b82f6" },
  "D": { label: "Decayed", color: "#6b7280" },
  "?": { label: "Unknown", color: "#6b7280" },
};

export default function ObjectPanel() {
  const { selectedObjectId, selectedObject, setSelectedObjectData, clearSelection } = useStore();
  const [activeTab, setActiveTab] = useState("Overview");

  useEffect(() => {
    if (!selectedObjectId) return;
    setActiveTab("Overview");
    getObject(selectedObjectId)
      .then(setSelectedObjectData)
      .catch((e) => console.warn("Failed to load object:", e));
  }, [selectedObjectId]);

  if (!selectedObject) {
    return (
      <div className="object-panel">
        <div className="object-panel-header">
          <div>
            <h2>Loading...</h2>
          </div>
          <button className="object-panel-close" onClick={clearSelection}>&times;</button>
        </div>
        <div className="object-panel-loading">
          <div className="loading-spinner small" />
        </div>
      </div>
    );
  }

  const obj = selectedObject;
  const elem = obj.current_elements;
  const meta = obj.metadata || {};
  const hasOrbitData = !!(elem);
  const hasDetails = !!(meta.owner || meta.manufacturer || meta.state || meta.country ||
    meta.ops_status || meta.close_approaches?.length || meta.transmitters?.length ||
    meta.fireball_lat != null);

  return (
    <div className="object-panel">
      <div className="object-panel-header">
        <div>
          <h2>{obj.name}</h2>
          <div className="object-panel-type">
            <span className={`type-badge type-${obj.object_type}`}>
              {obj.object_type.replace("_", " ")}
            </span>
            {obj.is_potentially_hazardous && (
              <span className="hazardous-badge">HAZARDOUS</span>
            )}
          </div>
        </div>
        <button className="object-panel-close" onClick={clearSelection}>&times;</button>
      </div>

      <div className="object-panel-tabs">
        {TABS.map((tab) => {
          if (tab === "Orbit" && !hasOrbitData) return null;
          if (tab === "Details" && !hasDetails) return null;
          return (
            <button
              key={tab}
              className={`object-panel-tab ${activeTab === tab ? "active" : ""}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          );
        })}
      </div>

      <div className="object-panel-body">
        {activeTab === "Overview" && (
          <>
            <div className="object-panel-section">
              <h3>Identification</h3>
              {obj.norad_id && <Row label="NORAD ID" value={obj.norad_id} />}
              {obj.jpl_id && <Row label="JPL ID" value={obj.jpl_id} />}
              {obj.spkid && <Row label="SPK ID" value={obj.spkid} />}
              {obj.international_designator && (
                <Row label="Intl Designator" value={obj.international_designator} />
              )}
              <Row label="Source" value={obj.source.replace("_", " ")} />
            </div>

            {(obj.radius_km || obj.mass_kg || obj.albedo || obj.absolute_magnitude) && (
              <div className="object-panel-section">
                <h3>Physical Properties</h3>
                {obj.radius_km && <Row label="Radius" value={`${obj.radius_km.toLocaleString()} km`} />}
                {obj.mass_kg && <Row label="Mass" value={`${obj.mass_kg.toExponential(3)} kg`} />}
                {obj.albedo && <Row label="Albedo" value={obj.albedo.toFixed(3)} />}
                {obj.absolute_magnitude && <Row label="Abs. Magnitude" value={`${obj.absolute_magnitude} H`} />}
              </div>
            )}

            {(meta.torino_scale != null || meta.palermo_scale != null) && (
              <div className="object-panel-section">
                <h3>Impact Risk</h3>
                {meta.torino_scale != null && (
                  <div className="object-panel-row">
                    <span className="object-panel-label">Torino Scale</span>
                    <span style={{
                      ...TORINO_BADGE_STYLES[getTorinoColor(meta.torino_scale)],
                      borderRadius: "4px",
                      padding: "1px 8px",
                      fontSize: "0.78em",
                      fontWeight: 600,
                      letterSpacing: "0.02em",
                    }}>
                      {meta.torino_scale}
                    </span>
                  </div>
                )}
                {meta.palermo_scale != null && (
                  <Row label="Palermo Scale" value={Number(meta.palermo_scale).toFixed(2)} />
                )}
                {meta.impact_probability && (
                  <Row label="Impact Probability" value={meta.impact_probability} />
                )}
                {meta.impact_year_range && (
                  <Row label="Impact Window" value={meta.impact_year_range} />
                )}
              </div>
            )}
          </>
        )}

        {activeTab === "Orbit" && elem && (
          <>
            <div className="object-panel-section">
              <h3>Orbital Elements</h3>
              <Row label="Epoch" value={new Date(elem.epoch).toISOString().slice(0, 10)} />
              {elem.semi_major_axis_au && <Row label="Semi-major Axis" value={`${elem.semi_major_axis_au.toFixed(4)} AU`} />}
              {elem.eccentricity != null && <Row label="Eccentricity" value={elem.eccentricity.toFixed(6)} />}
              {elem.inclination_deg != null && <Row label="Inclination" value={`${elem.inclination_deg.toFixed(4)}\u00B0`} />}
              {elem.longitude_asc_node_deg != null && (
                <Row label="RAAN" value={`${elem.longitude_asc_node_deg.toFixed(4)}\u00B0`} />
              )}
              {elem.arg_perihelion_deg != null && (
                <Row label="Arg. Periapsis" value={`${elem.arg_perihelion_deg.toFixed(4)}\u00B0`} />
              )}
              {elem.mean_anomaly_deg != null && (
                <Row label="Mean Anomaly" value={`${elem.mean_anomaly_deg.toFixed(4)}\u00B0`} />
              )}
              {elem.mean_motion && <Row label="Mean Motion" value={`${elem.mean_motion.toFixed(8)} rev/day`} />}
              {elem.orbital_period_days && <Row label="Period" value={`${elem.orbital_period_days.toFixed(2)} days`} />}
              {elem.bstar != null && <Row label="B* Drag" value={elem.bstar.toExponential(4)} />}
            </div>

            {obj.derived_orbital && (
              <div className="object-panel-section">
                <h3>Derived Properties</h3>
                {obj.derived_orbital.orbit_class && (
                  <div className="object-panel-row">
                    <span className="object-panel-label">Orbit Class</span>
                    <span className={`orbit-class-badge orbit-${obj.derived_orbital.orbit_class.toLowerCase()}`}>
                      {obj.derived_orbital.orbit_class}
                    </span>
                  </div>
                )}
                {obj.derived_orbital.semi_major_axis_km && (
                  <Row label="Semi-major Axis" value={`${Math.round(obj.derived_orbital.semi_major_axis_km).toLocaleString()} km`} />
                )}
                {obj.derived_orbital.apogee_altitude_km != null && (
                  <Row label="Apogee Altitude" value={`${Math.round(obj.derived_orbital.apogee_altitude_km).toLocaleString()} km`} />
                )}
                {obj.derived_orbital.perigee_altitude_km != null && (
                  <Row label="Perigee Altitude" value={`${Math.round(obj.derived_orbital.perigee_altitude_km).toLocaleString()} km`} />
                )}
                {obj.derived_orbital.velocity_km_s && (
                  <Row label="Orbital Velocity" value={`${obj.derived_orbital.velocity_km_s.toFixed(2)} km/s`} />
                )}
              </div>
            )}

            {elem.tle_line1 && (
              <div className="object-panel-section">
                <h3>TLE</h3>
                <pre className="tle-block">
                  {elem.tle_line1}{"\n"}{elem.tle_line2}
                </pre>
              </div>
            )}
          </>
        )}

        {activeTab === "Details" && (
          <>
            {(meta.owner || meta.manufacturer || meta.state || meta.country || meta.ops_status) && (
              <div className="object-panel-section">
                <h3>Metadata</h3>
                {meta.ops_status && (() => {
                  const status = OPS_STATUS_LABELS[meta.ops_status] || { label: meta.ops_status, color: "#6b7280" };
                  return (
                    <div className="object-panel-row">
                      <span className="object-panel-label">Op Status</span>
                      <span style={{
                        background: status.color,
                        color: "#fff",
                        borderRadius: "4px",
                        padding: "1px 8px",
                        fontSize: "0.78em",
                        fontWeight: 600,
                        letterSpacing: "0.02em",
                      }}>{status.label}</span>
                    </div>
                  );
                })()}
                {meta.owner && <Row label="Owner" value={getOwnerName(meta.owner)} />}
                {meta.state && <Row label="Country" value={getStateName(meta.state)} />}
                {meta.manufacturer && <Row label="Manufacturer" value={getOwnerName(meta.manufacturer)} />}
                {meta.bus && <Row label="Bus" value={meta.bus} />}
                {meta.shape && <Row label="Shape" value={meta.shape} />}
                {meta.length_m && <Row label="Length" value={`${meta.length_m} m`} />}
                {meta.diameter_m && <Row label="Diameter" value={`${meta.diameter_m} m`} />}
                {meta.span_m && <Row label="Span" value={`${meta.span_m} m`} />}
                {meta.alt_names && <Row label="Alt Names" value={meta.alt_names} />}
                {meta.payload_name && <Row label="Payload" value={meta.payload_name} />}
                {meta.launch_year && <Row label="Launch Year" value={meta.launch_year} />}
                {meta.launch_site && <Row label="Launch Site" value={meta.launch_site} />}
                {meta.launch_vehicle && <Row label="Launch Vehicle" value={meta.launch_vehicle} />}
                {meta.rcs_size && <Row label="RCS Size" value={meta.rcs_size} />}
                {meta.decay_date && <Row label="Decay Date" value={meta.decay_date} />}
                {obj.orbit_class && <Row label="Orbit Class" value={obj.orbit_class} />}
                {meta.mission_category && <Row label="Mission Category" value={meta.mission_category} />}
                {meta.mission_discipline && <Row label="Mission Purpose" value={meta.mission_discipline} />}
                {meta.end_of_life && <Row label="End of Life" value={meta.end_of_life} />}
              </div>
            )}

            {meta.close_approaches && meta.close_approaches.length > 0 && (
              <div className="object-panel-section">
                <h3>Close Approaches</h3>
                {meta.close_approaches.slice(0, 5).map((ca, i) => (
                  <div key={i} className="close-approach-item">
                    <div className="ca-date">{ca.date}</div>
                    <div className="ca-detail">
                      Miss: {Number(ca.miss_distance_km).toLocaleString()} km
                    </div>
                    <div className="ca-detail">
                      Vel: {Number(ca.velocity_kph).toLocaleString()} km/h
                    </div>
                  </div>
                ))}
              </div>
            )}

            {meta.transmitters && meta.transmitters.length > 0 && (
              <div className="object-panel-section">
                <h3>Radio Transmitters</h3>
                {meta.transmitters.map((tx, i) => (
                  <div key={i} className="transmitter-item">
                    <div className="tx-description">{tx.description}</div>
                    {tx.downlink_low && (
                      <div className="tx-detail">
                        Downlink: {(tx.downlink_low / 1000000).toFixed(3)} MHz
                        {tx.downlink_high && tx.downlink_high !== tx.downlink_low &&
                          ` - ${(tx.downlink_high / 1000000).toFixed(3)} MHz`}
                      </div>
                    )}
                    {tx.uplink_low && (
                      <div className="tx-detail">
                        Uplink: {(tx.uplink_low / 1000000).toFixed(3)} MHz
                        {tx.uplink_high && tx.uplink_high !== tx.uplink_low &&
                          ` - ${(tx.uplink_high / 1000000).toFixed(3)} MHz`}
                      </div>
                    )}
                    {tx.mode && <div className="tx-detail">Mode: {tx.mode}</div>}
                    {tx.baud && <div className="tx-detail">Baud: {tx.baud}</div>}
                  </div>
                ))}
              </div>
            )}

            {meta.fireball_date && (
              <div className="object-panel-section">
                <h3>Fireball Event</h3>
                {meta.fireball_date && <Row label="Date" value={meta.fireball_date} />}
                {meta.fireball_lat != null && meta.fireball_lon != null && (
                  <Row label="Location" value={`${meta.fireball_lat.toFixed(1)}°, ${meta.fireball_lon.toFixed(1)}°`} />
                )}
                {meta.fireball_alt_km != null && <Row label="Altitude" value={`${meta.fireball_alt_km} km`} />}
                {meta.fireball_impact_kt != null && <Row label="Impact Energy" value={`${meta.fireball_impact_kt} kt TNT`} />}
                {meta.fireball_velocity_km_s != null && <Row label="Velocity" value={`${meta.fireball_velocity_km_s} km/s`} />}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function getTorinoColor(scale) {
  const s = Number(scale);
  if (s === 0) return "white";
  if (s <= 4) return "green";
  if (s <= 7) return "yellow";
  return "red";
}

const TORINO_BADGE_STYLES = {
  white: { background: "#f0f0f0", color: "#333" },
  green: { background: "#4caf50", color: "#fff" },
  yellow: { background: "#ff9800", color: "#fff" },
  red: { background: "#f44336", color: "#fff" },
};

function Row({ label, value }) {
  return (
    <div className="object-panel-row">
      <span className="object-panel-label">{label}</span>
      <span className="object-panel-value">{value}</span>
    </div>
  );
}
