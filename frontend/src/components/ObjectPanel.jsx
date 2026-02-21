import React, { useEffect, useState } from "react";
import { useStore } from "../store.js";
import { getObject } from "../api/client.js";
import { getStateName, getOwnerName } from "../data/orgNames.js";

const TABS = ["Overview", "Orbit", "Details"];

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
    meta.close_approaches?.length);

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
            {(meta.owner || meta.manufacturer || meta.state || meta.country) && (
              <div className="object-panel-section">
                <h3>Metadata</h3>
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
                {meta.rcs_size && <Row label="RCS Size" value={meta.rcs_size} />}
                {meta.decay_date && <Row label="Decay Date" value={meta.decay_date} />}
                {obj.orbit_class && <Row label="Orbit Class" value={obj.orbit_class} />}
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
          </>
        )}
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="object-panel-row">
      <span className="object-panel-label">{label}</span>
      <span className="object-panel-value">{value}</span>
    </div>
  );
}
