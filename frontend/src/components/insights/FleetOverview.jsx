import React from "react";

// SATCAT operational status codes
const OPS_STATUS_LABELS = {
  "+": "Operational",
  "-": "Non-operational",
  "P": "Partially Operational",
  "B": "Backup/Standby",
  "S": "Spare",
  "X": "Extended Mission",
  "D": "Decayed",
};

const STATUS_COLORS = {
  "+": "#4caf82",
  "-": "#e05555",
  "P": "#ddcc44",
  "B": "#88bbff",
  "S": "#aa88ff",
  "X": "#ff9944",
  "D": "#666",
};

// JPL/MPC orbit class abbreviations
const ORBIT_CLASS_LABELS = {
  LEO: "Low Earth Orbit",
  MEO: "Medium Earth Orbit",
  GEO: "Geosynchronous",
  HEO: "Highly Elliptical",
  SSO: "Sun-Synchronous",
  MBA: "Main Belt Asteroid",
  PAR: "Parabolic Comet",
  JFc: "Jupiter-Family Comet",
  JFC: "Jupiter-Family Comet",
  OMB: "Outer Main Belt",
  COM: "Comet",
  HYP: "Hyperbolic Comet",
  TJN: "Jupiter Trojan",
  MCA: "Mars-Crossing Asteroid",
  IMB: "Inner Main Belt",
  HTC: "Halley-Type Comet",
  APO: "Apollo (NEA)",
  AMO: "Amor (NEA)",
  ETc: "Encke-Type Comet",
  CTc: "Chiron-Type Comet",
  TNO: "Trans-Neptunian Object",
  ATE: "Aten (NEA)",
  CEN: "Centaur",
  AST: "Asteroid",
};

// SATCAT/JSR owner codes
const OWNER_LABELS = {
  SPXS: "SpaceX",
  CASC: "China Aerospace (CASC)",
  RVSN: "Russian Strategic Forces",
  KVR: "Russian Space Forces",
  GSFC: "NASA Goddard",
  CNSA: "China Space Agency",
  GUKOSR: "Soviet Space Agency",
  ROSK: "Roscosmos",
  RVSNR: "Russian Strategic Forces (RF)",
  GUKOS: "Soviet Defense Ministry",
  UNKS: "Soviet Space Admin",
  AFSSD: "US Air Force Space Div",
  PVO: "Soviet Air Defense",
  AE: "Arianespace",
  VMF: "Soviet Navy",
  ISRO: "Indian Space Agency",
  JAXA: "Japan Space Agency",
  BO: "Blue Origin",
  ONEW: "OneWeb",
  USSF: "US Space Force",
  ESA: "European Space Agency",
  NASA: "NASA",
  DLR: "German Aerospace Center",
  CNES: "French Space Agency",
};

// SATCAT state/country codes
const COUNTRY_LABELS = {
  US: "United States",
  SU: "Soviet Union",
  RU: "Russia",
  CN: "China",
  F: "France",
  J: "Japan",
  UK: "United Kingdom",
  IN: "India",
  "I-ESA": "ESA (Intl)",
  NZ: "New Zealand",
  D: "Germany",
  CA: "Canada",
  I: "Italy",
  L: "Luxembourg",
  KR: "South Korea",
  IL: "Israel",
  BR: "Brazil",
  AU: "Australia",
  ES: "Spain",
  AR: "Argentina",
  TW: "Taiwan",
  SA: "Saudi Arabia",
  AE: "UAE",
  NO: "Norway",
  SE: "Sweden",
};

// JSR mission discipline codes
const DISCIPLINE_LABELS = {
  PL: "Planetary Science",
  ATM: "Atmospheric Science",
  "P/F*": "Physics/Fluids (ret.)",
  "P/F": "Physics/Fluids",
  GEOD: "Geodesy",
  BIO: "Biology/Life Science",
  M: "Materials Science",
  P: "Physics",
  MG: "Microgravity",
  "P*": "Physics (retired)",
  "ATM*": "Atmospheric (retired)",
  ION: "Ionosphere",
  "SOL*": "Solar Physics (ret.)",
  SOL: "Solar Physics",
  "XRA*": "X-Ray Astronomy (ret.)",
  XRA: "X-Ray Astronomy",
  "MG/BIO": "Microgravity/Biology",
  F: "Fluids",
  "UVA*": "UV Astronomy (ret.)",
  UVA: "UV Astronomy",
  GRA: "Gravity Research",
  "GRA*": "Gravity Research (ret.)",
  "ION*": "Ionosphere (retired)",
  "SX*": "Soft X-Ray (retired)",
  SX: "Soft X-Ray",
  ALT: "Altimetry",
  IRA: "Infrared Astronomy",
  OA: "Optical Astronomy",
  MM: "Magnetosphere",
  TECH: "Technology Demo",
  AIS: "Ship Tracking (AIS)",
  ESCI: "Earth Science",
  GEO: "Geology",
  RFA: "Radio Astronomy",
  ENV: "Environment",
  AUR: "Aurora",
};

function humanLabel(value, map) {
  return map[value] || value;
}

function DonutChart({ items, labelMap }) {
  const total = items.reduce((sum, it) => sum + it.count, 0);
  if (total === 0) return <div className="insights-empty">No data</div>;

  const colors = items.map((it) => STATUS_COLORS[it.value] || "#556688");
  let cumPct = 0;
  const segments = items.map((it, i) => {
    const pct = (it.count / total) * 100;
    const start = cumPct;
    cumPct += pct;
    return `${colors[i]} ${start}% ${cumPct}%`;
  });

  return (
    <div className="insight-donut-wrap">
      <div
        className="insight-donut"
        style={{ background: `conic-gradient(${segments.join(", ")})` }}
      >
        <div className="insight-donut-hole">
          <span className="insight-donut-total">{total.toLocaleString()}</span>
          <span className="insight-donut-label">total</span>
        </div>
      </div>
      <div className="insight-donut-legend">
        {items.map((it, i) => (
          <div key={it.value} className="insight-donut-legend-item">
            <span
              className="insight-donut-legend-dot"
              style={{ background: colors[i] }}
            />
            <span className="insight-donut-legend-label">
              {humanLabel(it.value, labelMap)}
            </span>
            <span className="insight-donut-legend-count">
              {it.count.toLocaleString()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function BarChart({ items, labelMap }) {
  if (!items || items.length === 0) return <div className="insights-empty">No data</div>;
  const max = Math.max(...items.map((it) => it.count));

  return (
    <div className="insight-bar-chart">
      {items.map((it) => {
        const label = humanLabel(it.value, labelMap);
        return (
          <div key={it.value} className="insight-bar-row">
            <span className="insight-bar-label" title={label}>
              {label}
            </span>
            <div className="insight-bar-track">
              <div
                className="insight-bar-fill"
                style={{ width: `${(it.count / max) * 100}%` }}
              />
            </div>
            <span className="insight-bar-count">{it.count.toLocaleString()}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function FleetOverview({ data }) {
  if (!data) return null;

  return (
    <div className="insights-section">
      <h2 className="insights-section-title">Fleet Overview</h2>

      <div className="insights-subsection">
        <h3 className="insights-subsection-title">Operational Status</h3>
        <DonutChart items={data.by_ops_status} labelMap={OPS_STATUS_LABELS} />
      </div>

      <div className="insights-subsection">
        <h3 className="insights-subsection-title">Orbit Class</h3>
        <BarChart items={data.by_orbit_class} labelMap={ORBIT_CLASS_LABELS} />
      </div>

      <div className="insights-subsection">
        <h3 className="insights-subsection-title">Top Owners</h3>
        <BarChart items={data.top_owners} labelMap={OWNER_LABELS} />
      </div>

      <div className="insights-subsection">
        <h3 className="insights-subsection-title">Top Countries</h3>
        <BarChart items={data.top_countries} labelMap={COUNTRY_LABELS} />
      </div>

      <div className="insights-subsection">
        <h3 className="insights-subsection-title">Mission Discipline</h3>
        <BarChart items={data.by_discipline} labelMap={DISCIPLINE_LABELS} />
      </div>
    </div>
  );
}
