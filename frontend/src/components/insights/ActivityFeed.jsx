import React from "react";

function timeAgo(isoStr) {
  if (!isoStr) return "";
  const diff = Date.now() - new Date(isoStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

function ObjectLink({ id, name, onSelect }) {
  return (
    <span className="insight-object-link" onClick={() => onSelect(id)}>
      {name}
    </span>
  );
}

export default function ActivityFeed({ data, onSelectObject }) {
  if (!data) return null;
  const { newest, decayed, upcoming_approaches } = data;

  return (
    <div className="insights-section">
      <h2 className="insights-section-title">Activity Feed</h2>

      <div className="insights-subsection">
        <h3 className="insights-subsection-title">Newest Objects</h3>
        {newest.length === 0 ? (
          <div className="insights-empty">No recent objects</div>
        ) : (
          <div className="activity-compact-list">
            {newest.map((obj) => (
              <div key={obj.id} className="activity-compact-row">
                <ObjectLink id={obj.id} name={obj.name} onSelect={onSelectObject} />
                <span className={`type-badge type-${obj.object_type}`}>
                  {obj.object_type.replace("_", " ")}
                </span>
                {obj.owner && <span className="insights-meta-tag">{obj.owner}</span>}
                {obj.orbit_class && <span className="insights-meta-tag">{obj.orbit_class}</span>}
                <span className="insights-time">{timeAgo(obj.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="insights-subsection">
        <h3 className="insights-subsection-title">Recently Decayed</h3>
        {decayed.length === 0 ? (
          <div className="insights-empty">No decayed objects</div>
        ) : (
          <div className="activity-compact-list">
            {decayed.map((obj) => (
              <div key={obj.id} className="activity-compact-row">
                <ObjectLink id={obj.id} name={obj.name} onSelect={onSelectObject} />
                <span className={`type-badge type-${obj.object_type}`}>
                  {obj.object_type.replace("_", " ")}
                </span>
                <span className="insights-time">{timeAgo(obj.updated_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {upcoming_approaches.length > 0 && (
        <div className="insights-subsection">
          <h3 className="insights-subsection-title">Upcoming Close Approaches</h3>
          <div className="activity-compact-list">
            {upcoming_approaches.map((ca, i) => (
              <div key={`${ca.id}-${i}`} className="activity-compact-row">
                <ObjectLink id={ca.id} name={ca.name} onSelect={onSelectObject} />
                <span className="insights-meta-tag">
                  {new Date(ca.date).toLocaleDateString()}
                </span>
                {ca.miss_distance_km != null && (
                  <span className="insights-meta-tag">
                    {Number(ca.miss_distance_km).toLocaleString()} km
                  </span>
                )}
                {ca.relative_velocity_kms != null && (
                  <span className="insights-meta-tag">
                    {Number(ca.relative_velocity_kms).toFixed(1)} km/s
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
