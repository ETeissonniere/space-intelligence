import React, { useEffect, useState } from "react";
import { useStore } from "../store.js";
import {
  getInsightsActivity,
  getInsightsFleet,
  getInsightsRisks,
  getInsightsHealth,
  getInsightsTrends,
} from "../api/client.js";
import ActivityFeed from "./insights/ActivityFeed.jsx";
import FleetOverview from "./insights/FleetOverview.jsx";
import RiskHazards from "./insights/RiskHazards.jsx";
import DataHealth from "./insights/DataHealth.jsx";
import GrowthTrends from "./insights/GrowthTrends.jsx";

export default function InsightsPage() {
  const [activity, setActivity] = useState(null);
  const [fleet, setFleet] = useState(null);
  const [risks, setRisks] = useState(null);
  const [health, setHealth] = useState(null);
  const [trends, setTrends] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const { selectObject, setCurrentPage, setViewMode } = useStore();

  useEffect(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      getInsightsActivity().catch(() => null),
      getInsightsFleet().catch(() => null),
      getInsightsRisks().catch(() => null),
      getInsightsHealth().catch(() => null),
      getInsightsTrends().catch(() => null),
    ]).then(([act, flt, rsk, hlth, trnd]) => {
      setActivity(act);
      setFleet(flt);
      setRisks(rsk);
      setHealth(hlth);
      setTrends(trnd);
      setLoading(false);
      if (!act && !flt && !rsk && !hlth && !trnd) {
        setError("Failed to load insights data");
      }
    });
  }, []);

  const handleSelectObject = (id) => {
    selectObject(id);
    setViewMode("solar_system");
    setCurrentPage("visualization");
  };

  return (
    <div className="insights-page">
      <div className="insights-header">
        <h1 className="insights-title">Insights</h1>
      </div>

      {loading && (
        <div className="insights-loading">
          <div className="loading-spinner small" />
          <span>Loading insights...</span>
        </div>
      )}

      {error && <div className="insights-error">{error}</div>}

      {!loading && (
        <div className="insights-grid">
          <GrowthTrends data={trends} />
          <ActivityFeed data={activity} onSelectObject={handleSelectObject} />
          <FleetOverview data={fleet} />
          <RiskHazards data={risks} onSelectObject={handleSelectObject} />
          <DataHealth data={health} />
        </div>
      )}
    </div>
  );
}
