const BASE = "/api";

async function fetchJSON(path, params = {}) {
  const url = new URL(path, window.location.origin);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) url.searchParams.set(k, v);
  }
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`API ${resp.status}: ${resp.statusText}`);
  return resp.json();
}

export async function getStats() {
  return fetchJSON(`${BASE}/stats`);
}

export async function getObjects(params = {}) {
  return fetchJSON(`${BASE}/objects`, params);
}

export async function getObject(id) {
  return fetchJSON(`${BASE}/objects/${id}`);
}

export async function getPlanetPositions(time) {
  return fetchJSON(`${BASE}/positions/planets`, {
    time: time ? time.toISOString() : undefined,
  });
}

export async function getSatellitePositions(time) {
  return fetchJSON(`${BASE}/positions/satellites`, {
    time: time ? time.toISOString() : undefined,
  });
}

export async function getAsteroidElements(limit = 5000) {
  return fetchJSON(`${BASE}/positions/asteroids`, { limit });
}

export async function searchObjects(query, limit = 20, filters = {}) {
  return fetchJSON(`${BASE}/objects`, { search: query || undefined, limit, ...filters });
}

export async function getMatchingObjectIds(params = {}) {
  return fetchJSON(`${BASE}/objects/ids`, params);
}

export async function getFilterOptions(view = "all") {
  return fetchJSON(`${BASE}/filters`, { view });
}

export async function getObjectTrajectory(objectId, steps = 120) {
  return fetchJSON(`${BASE}/positions/trajectory/${objectId}`, { steps });
}

export async function getWorkerStatus() {
  return fetchJSON(`${BASE}/worker/status`);
}

export async function getInsightsActivity(limit = 20) {
  return fetchJSON(`${BASE}/insights/activity`, { limit });
}

export async function getInsightsFleet() {
  return fetchJSON(`${BASE}/insights/fleet`);
}

export async function getInsightsRisks(limit = 20) {
  return fetchJSON(`${BASE}/insights/risks`, { limit });
}

export async function getInsightsHealth() {
  return fetchJSON(`${BASE}/insights/health`);
}

export async function getInsightsTrends(weeks = 12) {
  return fetchJSON(`${BASE}/insights/trends`, { weeks });
}
