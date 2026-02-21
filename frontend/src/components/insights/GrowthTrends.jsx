import React from "react";

const TYPE_COLORS = {
  satellite: "#5dd77a",
  debris: "#ff6666",
  rocket_body: "#ddcc44",
  asteroid: "#ccbb88",
  comet: "#88dddd",
  planet: "#88aaff",
  moon: "#88aaff",
  star: "#ffdd44",
  dwarf_planet: "#aa88ff",
};

function AreaChart({ weeks }) {
  if (!weeks || weeks.length === 0) return <div className="insights-empty">No trend data</div>;

  const max = Math.max(...weeks.map((w) => w.total), 1);
  const height = 120;
  const width = 100; // percentage-based

  // Build SVG path for the area chart
  const points = weeks.map((w, i) => ({
    x: (i / Math.max(weeks.length - 1, 1)) * width,
    y: height - (w.total / max) * (height - 10),
  }));

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  return (
    <div className="insight-area-chart">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="insight-area-svg">
        <defs>
          <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(60,100,255,0.4)" />
            <stop offset="100%" stopColor="rgba(60,100,255,0)" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#areaGrad)" />
        <path d={linePath} fill="none" stroke="#4488ff" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        {points.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="2" fill="#4488ff" vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      <div className="insight-area-labels">
        <span>{weeks[0]?.week?.slice(5) || ""}</span>
        <span>{weeks[weeks.length - 1]?.week?.slice(5) || ""}</span>
      </div>
    </div>
  );
}

function TypeBreakdown({ weeks }) {
  if (!weeks || weeks.length === 0) return null;

  // Aggregate by type across all weeks
  const totals = {};
  for (const w of weeks) {
    for (const [type, count] of Object.entries(w.by_type || {})) {
      totals[type] = (totals[type] || 0) + count;
    }
  }

  const sorted = Object.entries(totals)
    .sort((a, b) => b[1] - a[1])
    .filter(([, count]) => count > 0);

  if (sorted.length === 0) return null;

  const max = sorted[0][1];

  return (
    <div className="insight-bar-chart">
      {sorted.map(([type, count]) => (
        <div key={type} className="insight-bar-row">
          <span className="insight-bar-label" title={type}>
            {type.replace("_", " ")}
          </span>
          <div className="insight-bar-track">
            <div
              className="insight-bar-fill"
              style={{
                width: `${(count / max) * 100}%`,
                background: TYPE_COLORS[type] || "rgba(60,100,255,0.5)",
              }}
            />
          </div>
          <span className="insight-bar-count">{count.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}

export default function GrowthTrends({ data }) {
  if (!data) return null;

  const avgPerWeek = data.weeks.length > 0
    ? Math.round(data.added_in_period / data.weeks.length)
    : 0;

  return (
    <div className="insights-section">
      <h2 className="insights-section-title">Growth Trends</h2>

      <div className="insights-stat-cards">
        <div className="insights-stat-card">
          <span className="insights-stat-value">
            {data.added_in_period.toLocaleString()}
          </span>
          <span className="insights-stat-label">
            Added ({data.period_weeks}w)
          </span>
        </div>
        <div className="insights-stat-card small">
          <span className="insights-stat-value">
            {avgPerWeek.toLocaleString()}
          </span>
          <span className="insights-stat-label">Avg/week</span>
        </div>
        <div className="insights-stat-card small">
          <span className="insights-stat-value">
            {data.total_objects.toLocaleString()}
          </span>
          <span className="insights-stat-label">Total tracked</span>
        </div>
      </div>

      <div className="insights-subsection">
        <h3 className="insights-subsection-title">Objects Added Per Week</h3>
        <AreaChart weeks={data.weeks} />
      </div>

      <div className="insights-subsection">
        <h3 className="insights-subsection-title">Added by Type ({data.period_weeks}w)</h3>
        <TypeBreakdown weeks={data.weeks} />
      </div>
    </div>
  );
}
