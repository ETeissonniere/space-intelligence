import React, { useEffect, useState } from "react";
import { useStore } from "../store.js";
import { getObject, getDsnObjectStatus } from "../api/client.js";
import { getStateName, getOwnerName } from "../data/orgNames.js";
import { formatDiscipline } from "../data/disciplineLabels.js";
import { getComposition } from "../data/spectralTypes.js";

const TABS = ["Overview", "Orbit", "DSN", "Details"];

const SOURCE_LABELS = {
  celestrak: "CelesTrak",
  jpl_horizons: "JPL Horizons",
  jpl_sbdb: "JPL SBDB",
  nasa_neows: "NeoWs",
  jsr: "GCAT",
};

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

const WIKI_ENRICHABLE_TYPES = new Set([
  "probe", "planet", "moon", "dwarf_planet", "satellite", "comet", "asteroid", "star",
]);

export default function ObjectPanel() {
  const { selectedObjectId, selectedObject, setSelectedObjectData, clearSelection } = useStore();
  const [activeTab, setActiveTab] = useState("Overview");
  const [dsnStatus, setDsnStatus] = useState(null);

  useEffect(() => {
    if (!selectedObjectId) return;
    setActiveTab("Overview");
    setDsnStatus(null);
    getObject(selectedObjectId)
      .then(setSelectedObjectData)
      .catch((e) => console.warn("Failed to load object:", e));
  }, [selectedObjectId]);

  // Re-fetch after a delay to pick up on-demand Wikipedia data
  useEffect(() => {
    if (!selectedObject) return;
    const meta = selectedObject.metadata || {};
    if (meta.wiki_description) return; // already have it
    if (meta.wiki_not_found) return; // already tried, not available
    if (!WIKI_ENRICHABLE_TYPES.has(selectedObject.object_type)) return;

    const timer = setTimeout(() => {
      getObject(selectedObject.id)
        .then(setSelectedObjectData)
        .catch(() => {});
    }, 3000);
    return () => clearTimeout(timer);
  }, [selectedObject]);

  useEffect(() => {
    if (!selectedObject || selectedObject.object_type !== "probe") return;
    if (activeTab !== "DSN") return;

    let cancelled = false;
    const fetchDsn = () => {
      getDsnObjectStatus(selectedObject.id)
        .then((d) => { if (!cancelled) setDsnStatus(d); })
        .catch(() => {});
    };
    fetchDsn();
    const interval = setInterval(fetchDsn, 10000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [selectedObject, activeTab]);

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
  const isProbe = obj.object_type === "probe";
  const isSatType = ["satellite", "rocket_body", "debris"].includes(obj.object_type);
  const opsStatus = meta.ops_status || (isSatType ? "?" : null);
  const hasOrbitData = !!(elem);
  const hasDetails = !!(meta.owner || meta.manufacturer || meta.state || meta.country ||
    opsStatus || meta.close_approaches?.length || meta.transmitters?.length);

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
          if (tab === "DSN" && !isProbe) return null;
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
            {meta.wiki_description ? (
              <div className="object-panel-section">
                <p className="wiki-description">{meta.wiki_description}</p>
                {meta.wikipedia_url && (
                  <a
                    className="wiki-link"
                    href={meta.wikipedia_url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Read more on Wikipedia
                  </a>
                )}
              </div>
            ) : meta.wiki_not_found ? (
              <div className="object-panel-section">
                <p className="wiki-not-found">No Wikipedia description available for this object.</p>
              </div>
            ) : WIKI_ENRICHABLE_TYPES.has(obj.object_type) ? (
              <div className="object-panel-section wiki-loading">
                <span className="worker-spinner small" />
                <span className="wiki-loading-text">Loading description...</span>
              </div>
            ) : null}

            <div className="object-panel-section">
              <h3>Identification <SourceBadge name={SOURCE_LABELS[obj.source] || obj.source} /></h3>
              {obj.norad_id && <Row label="NORAD ID" value={obj.norad_id} />}
              {obj.jpl_id && <Row label="JPL ID" value={obj.jpl_id} />}
              {obj.spkid && <Row label="SPK ID" value={obj.spkid} />}
              {obj.international_designator && (
                <Row label="Intl Designator" value={obj.international_designator} />
              )}

            </div>

            {(obj.radius_km || obj.mass_kg || obj.albedo || obj.absolute_magnitude ||
              meta.spectral_type || meta.rotation_period_h || meta.density) && (
              <div className="object-panel-section">
                <h3>Physical Properties <SourceBadge name={SOURCE_LABELS[obj.source] || obj.source} /></h3>
                {obj.radius_km && <Row label="Radius" value={`${obj.radius_km.toLocaleString()} km`} />}
                {obj.mass_kg && <Row label="Mass" value={`${obj.mass_kg.toExponential(3)} kg`} />}
                {obj.albedo && <Row label="Albedo" value={obj.albedo.toFixed(3)} />}
                {obj.absolute_magnitude && <Row label="Abs. Magnitude" value={`${obj.absolute_magnitude} H`} />}
                {meta.spectral_type && <Row label="Spectral Type" value={meta.spectral_type} />}
                {meta.rotation_period_h && <Row label="Rotation Period" value={`${meta.rotation_period_h} h`} />}
                {meta.density && <Row label="Density" value={`${meta.density} g/cm³`} />}
              </div>
            )}

            {meta.spectral_type && (() => {
              const comp = getComposition(meta.spectral_type);
              if (!comp) return null;
              return (
                <div className="object-panel-section">
                  <h3>Composition</h3>
                  <div className="composition-card">
                    <div className="composition-category">{comp.category}</div>
                    <div className="composition-desc">{comp.description}</div>
                  </div>
                  <div className="composition-minerals">
                    <span className="composition-minerals-label">Likely minerals:</span>
                    {comp.minerals.map((m) => (
                      <span key={m} className="composition-mineral-tag">{m}</span>
                    ))}
                  </div>
                  <div className="composition-resources">
                    <span className="composition-resources-label">Resource interest:</span>
                    <ResourceBar label="Water & Volatiles" value={comp.resources.water} color="#4fc3f7" />
                    <ResourceBar label="Carbon compounds" value={comp.resources.carbon} color="#a1887f" />
                    <ResourceBar label="Metals" value={comp.resources.metals} color="#ffd54f" />
                    <ResourceBar label="Silicates" value={comp.resources.silicates} color="#ce93d8" />
                  </div>
                </div>
              );
            })()}

            {(meta.torino_scale != null || meta.palermo_scale != null) && (
              <div className="object-panel-section">
                <h3>Impact Risk <SourceBadge name="CNEOS Sentry" /></h3>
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
              <h3>Orbital Elements <SourceBadge name={SOURCE_LABELS[obj.source] || obj.source} /></h3>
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
                <h3>Derived Properties <SourceBadge name="Computed" /></h3>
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
            {(meta.owner || meta.manufacturer || meta.state || meta.country || opsStatus) && (
              <div className="object-panel-section">
                <h3>Metadata <SourceBadge name="GCAT" /></h3>
                {opsStatus && (() => {
                  const status = OPS_STATUS_LABELS[opsStatus] || { label: opsStatus, color: "#6b7280" };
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
                {meta.mission_discipline && <Row label="Mission Purpose" value={formatDiscipline(meta.mission_discipline)} />}
                {meta.end_of_life && <Row label="End of Life" value={meta.end_of_life} />}
              </div>
            )}

            {meta.close_approaches && meta.close_approaches.length > 0 && (
              <div className="object-panel-section">
                <h3>Close Approaches <SourceBadge name="CNEOS" /></h3>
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
                <h3>Radio Transmitters <SourceBadge name="SatNOGS" /></h3>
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

            {isProbe && dsnStatus && dsnStatus.active && (
              <div className="object-panel-section">
                <h3>Radio Communications <SourceBadge name="DSN Now" /></h3>
                {dsnStatus.signals && dsnStatus.signals.map((sig, i) => (
                  <div key={i} className="transmitter-item">
                    <div className="tx-description">
                      {sig.direction === "down" ? "\u2193" : "\u2191"} {sig.band || "Unknown"}-band
                    </div>
                    {sig.data_rate && <div className="tx-detail">Data rate: {formatDataRate(sig.data_rate)}</div>}
                    {sig.frequency && <div className="tx-detail">Frequency: {(sig.frequency / 1e6).toFixed(3)} MHz</div>}
                  </div>
                ))}
              </div>
            )}

          </>
        )}

        {activeTab === "DSN" && isProbe && (
          <DsnTab status={dsnStatus} />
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

function SourceBadge({ name }) {
  return (
    <span className="source-badge">{name}</span>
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

function DsnTab({ status }) {
  if (!status) {
    return (
      <div className="object-panel-section">
        <div className="loading-spinner small" style={{ margin: "20px auto" }} />
      </div>
    );
  }

  const contact = status.status;
  const isActive = contact && contact.active;

  return (
    <>
      <div className="object-panel-section">
        <div className={`dsn-contact-badge ${isActive ? "active" : "inactive"}`}>
          <span className={`dsn-contact-dot ${isActive ? "active" : ""}`} />
          {isActive ? "ACTIVE CONTACT" : "NO ACTIVE CONTACT"}
        </div>
      </div>

      {isActive && (
        <div className="object-panel-section">
          <h3>Station <SourceBadge name="DSN Now" /></h3>
          <Row label="Station" value={contact.friendly_name || contact.station} />
          <Row label="Dish" value={contact.dish} />
          {contact.azimuth && <Row label="Azimuth" value={`${parseFloat(contact.azimuth).toFixed(1)}\u00B0`} />}
          {contact.elevation && <Row label="Elevation" value={`${parseFloat(contact.elevation).toFixed(1)}\u00B0`} />}
          {contact.downleg_range && <Row label="Downleg Range" value={formatRange(contact.downleg_range)} />}
          {contact.upleg_range && <Row label="Upleg Range" value={formatRange(contact.upleg_range)} />}
          {contact.rtlt && <Row label="Round-Trip Light" value={formatRTLT(contact.rtlt)} />}
        </div>
      )}

      {isActive && (contact.down_signals?.length > 0 || contact.up_signals?.length > 0) && (
        <div className="object-panel-section">
          <h3>Signals <SourceBadge name="DSN Now" /></h3>
          {contact.down_signals?.filter(s => s.spacecraft).map((sig, i) => (
            <div key={`d${i}`} className="transmitter-item">
              <div className="tx-description">{"\u25BC"} Downlink — {sig.signal_type || "Unknown"}</div>
              {sig.data_rate && sig.data_rate !== "0" && (
                <div className="tx-detail">Data Rate: {formatDataRate(sig.data_rate)}</div>
              )}
              {sig.frequency && sig.frequency !== "0" && (
                <div className="tx-detail">Frequency: {(parseFloat(sig.frequency) / 1e9).toFixed(3)} GHz</div>
              )}
              {sig.power && sig.power !== "0" && (
                <div className="tx-detail">Power: {sig.power} dBm</div>
              )}
            </div>
          ))}
          {contact.up_signals?.filter(s => s.spacecraft).map((sig, i) => (
            <div key={`u${i}`} className="transmitter-item">
              <div className="tx-description">{"\u25B2"} Uplink — {sig.signal_type || "Unknown"}</div>
              {sig.data_rate && sig.data_rate !== "0" && (
                <div className="tx-detail">Data Rate: {formatDataRate(sig.data_rate)}</div>
              )}
              {sig.frequency && sig.frequency !== "0" && (
                <div className="tx-detail">Frequency: {(parseFloat(sig.frequency) / 1e9).toFixed(3)} GHz</div>
              )}
            </div>
          ))}
        </div>
      )}

      {!isActive && (
        <div className="object-panel-section">
          <p style={{ color: "#667799", fontSize: "12px", lineHeight: 1.5 }}>
            Not currently communicating with DSN ground stations.
          </p>
        </div>
      )}

      {status.updated_at && (
        <div className="object-panel-section" style={{ paddingTop: 6 }}>
          <div style={{ fontSize: "10px", color: "#556688" }}>
            Updated: {new Date(status.updated_at).toLocaleTimeString()}
          </div>
        </div>
      )}
    </>
  );
}

function formatRange(rangeStr) {
  const km = parseFloat(rangeStr);
  if (isNaN(km)) return rangeStr;
  const AU = 149597870.7;
  if (km > AU) return `${(km / AU).toFixed(2)} AU`;
  if (km > 1e6) return `${(km / 1e6).toFixed(1)}M km`;
  return `${Math.round(km).toLocaleString()} km`;
}

function formatRTLT(seconds) {
  const s = parseFloat(seconds);
  if (isNaN(s)) return seconds;
  if (s > 3600) {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = Math.floor(s % 60);
    return `${h}h ${m}m ${sec}s`;
  }
  if (s > 60) {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}m ${sec}s`;
  }
  return `${s.toFixed(1)}s`;
}

function formatDataRate(rateStr) {
  const bps = parseFloat(rateStr);
  if (isNaN(bps)) return rateStr;
  if (bps >= 1e6) return `${(bps / 1e6).toFixed(1)} Mbps`;
  if (bps >= 1e3) return `${(bps / 1e3).toFixed(1)} kbps`;
  return `${Math.round(bps)} bps`;
}

function ResourceBar({ label, value, color }) {
  return (
    <div className="resource-bar-row">
      <span className="resource-bar-label">{label}</span>
      <div className="resource-bar-track">
        <div
          className="resource-bar-fill"
          style={{ width: `${value * 10}%`, background: color }}
        />
      </div>
    </div>
  );
}
