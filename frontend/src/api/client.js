const BASE = "/api";
const TIMEOUT_MS = 30_000;
const MAX_RETRIES = 3;
const BACKOFF_MS = [1000, 2000, 4000];

async function fetchJSON(path, params = {}) {
  const url = new URL(path, window.location.origin);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) url.searchParams.set(k, v);
  }

  let lastError;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const resp = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!resp.ok) {
        if (resp.status >= 400 && resp.status < 500) {
          throw new Error(`API ${resp.status}: ${resp.statusText}`);
        }
        throw new Error(`API ${resp.status}: ${resp.statusText}`);
      }
      return resp.json();
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      // Don't retry client errors (4xx) — they were thrown above and won't reach here
      // unless it's a network/timeout error, which we should retry
      if (err.message?.startsWith("API 4")) throw err;
      if (attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, BACKOFF_MS[attempt]));
      }
    }
  }
  throw lastError;
}

const SAT_BATCH_SIZE = 5000;
const ASTEROID_BATCH_SIZE = 10000;

/**
 * Merge two satellite position objects (parallel arrays).
 */
function mergeSatBatches(base, batch) {
  if (!base) return batch;
  return {
    ...base,
    count: base.count + batch.count,
    rows_fetched: (base.rows_fetched || 0) + (batch.rows_fetched || 0),
    ids: base.ids.concat(batch.ids),
    names: base.names.concat(batch.names),
    types: base.types.concat(batch.types),
    countries: base.countries.concat(batch.countries),
    launch_years: base.launch_years.concat(batch.launch_years),
    mean_motions: base.mean_motions.concat(batch.mean_motions),
    inclinations: base.inclinations.concat(batch.inclinations),
    x: base.x.concat(batch.x),
    y: base.y.concat(batch.y),
    z: base.z.concat(batch.z),
  };
}

/**
 * Merge two asteroid element objects (parallel arrays).
 */
function mergeAsteroidBatches(base, batch) {
  if (!base) return batch;
  return {
    ...base,
    count: base.count + batch.count,
    ids: base.ids.concat(batch.ids),
    names: base.names.concat(batch.names),
    types: base.types.concat(batch.types),
    hazardous: base.hazardous.concat(batch.hazardous),
    spectral_types: base.spectral_types.concat(batch.spectral_types),
    a: base.a.concat(batch.a),
    e: base.e.concat(batch.e),
    i: base.i.concat(batch.i),
    omega: base.omega.concat(batch.omega),
    Omega: base.Omega.concat(batch.Omega),
    M0: base.M0.concat(batch.M0),
    epoch: base.epoch.concat(batch.epoch),
  };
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

/**
 * Fetch satellite positions in batches, calling onBatch(merged, loaded, total)
 * after each batch so the UI can show progressive loading.
 * Returns the fully merged result when done.
 */
export async function getSatellitePositions(time, onBatch) {
  const params = { time: time ? time.toISOString() : undefined };

  // No progress callback → single unbounded request (used by periodic refresh)
  if (!onBatch) {
    return fetchJSON(`${BASE}/positions/satellites`, params);
  }

  // With callback → fetch in batches for loading screen progress
  let merged = null;
  let offset = 0;

  while (true) {
    const batch = await fetchJSON(`${BASE}/positions/satellites`, {
      ...params,
      offset,
      limit: SAT_BATCH_SIZE,
    });

    merged = mergeSatBatches(merged, batch);
    onBatch(merged);

    const fetched = batch.rows_fetched ?? batch.count;
    if (fetched < SAT_BATCH_SIZE) break;
    offset += SAT_BATCH_SIZE;
  }

  return merged;
}

/**
 * Fetch asteroid elements in batches with progress callback.
 */
export async function getAsteroidElements(onBatch) {
  // No progress callback → single unbounded request
  if (!onBatch) {
    return fetchJSON(`${BASE}/positions/asteroids`);
  }

  let merged = null;
  let offset = 0;

  while (true) {
    const batch = await fetchJSON(`${BASE}/positions/asteroids`, {
      offset,
      limit: ASTEROID_BATCH_SIZE,
    });

    merged = mergeAsteroidBatches(merged, batch);
    onBatch(merged);

    const fetched = batch.rows_fetched ?? batch.count;
    if (fetched < ASTEROID_BATCH_SIZE) break;
    offset += ASTEROID_BATCH_SIZE;
  }

  return merged;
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

export async function getProbePositions(time) {
  return fetchJSON(`${BASE}/positions/probes`, {
    time: time ? time.toISOString() : undefined,
  });
}

export async function getDsnStatus() {
  return fetchJSON(`${BASE}/dsn/status`);
}

export async function getDsnSpacecraft() {
  return fetchJSON(`${BASE}/dsn/status/spacecraft`);
}

export async function getDsnObjectStatus(objectId) {
  return fetchJSON(`${BASE}/dsn/status/object/${objectId}`);
}
