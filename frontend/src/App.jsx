import React, { useEffect, useRef, useCallback } from "react";
import { useStore } from "./store.js";
import {
  getStats,
  getPlanetPositions,
  getSatellitePositions,
  getAsteroidElements,
  getProbePositions,
  searchObjects,
  getObject,
  getObjectTrajectory,
} from "./api/client.js";
import { getCached, setCache } from "./api/cache.js";
import { SceneManager } from "./scene/SceneManager.js";
import Toolbar from "./components/Toolbar.jsx";
import Timeline from "./components/Timeline.jsx";
import ObjectPanel from "./components/ObjectPanel.jsx";
import HoverTooltip from "./components/HoverTooltip.jsx";
import LoadingScreen from "./components/LoadingScreen.jsx";
import ColorModeSelector from "./components/ColorModeSelector.jsx";
import ColorLegend from "./components/ColorLegend.jsx";
import KeyboardShortcuts from "./components/KeyboardShortcuts.jsx";
import WorkerStatus from "./components/WorkerStatus.jsx";
import InsightsPage from "./components/InsightsPage.jsx";
import DsnOverview from "./components/DsnOverview.jsx";
import "./App.css";

function HoverOrbitEffect({ sceneRef }) {
  const hoveredObjectId = useStore((s) => s.hoveredObjectId);
  const hoveredObjectType = useStore((s) => s.hoveredObjectType);
  const selectedObjectId = useStore((s) => s.selectedObjectId);
  const hoverTimeoutRef = useRef(null);

  useEffect(() => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);

    if (!hoveredObjectId || !sceneRef.current) {
      if (sceneRef.current) sceneRef.current.clearHoverOrbit();
      return;
    }

    if (hoveredObjectId === selectedObjectId) {
      if (sceneRef.current) sceneRef.current.clearHoverOrbit();
      return;
    }

    const hoverType = hoveredObjectType || "satellite";
    hoverTimeoutRef.current = setTimeout(() => {
      getObjectTrajectory(hoveredObjectId)
        .then((data) => {
          if (!sceneRef.current) return;
          if (data.type === "ephemeris_path") {
            sceneRef.current.setHoverEphemerisPath(data, hoveredObjectId);
          } else if (data.type === "keplerian") {
            sceneRef.current.setHoverKeplerianOrbit(data, hoverType);
          } else {
            sceneRef.current.setHoverOrbitTrajectory(data, hoveredObjectId, hoverType);
          }
        })
        .catch(() => {});
    }, 200);

    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, [hoveredObjectId, selectedObjectId, hoveredObjectType]);

  return null;
}

function ColorModeEffect({ sceneRef }) {
  const colorMode = useStore((s) => s.colorMode);

  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.setColorMode(colorMode);
    }
  }, [colorMode]);

  return null;
}

export default function App() {
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const rafRef = useRef(null);
  const lastFetchRef = useRef({ planets: 0, satellites: 0, probes: 0 });

  const {
    viewMode,
    currentPage,
    loading,
    selectedObjectId,
    dsnOverviewVisible,
    searchFilterIds,
    setPlanetPositions,
    setSatellitePositions,
    setAsteroidElements,
    setProbePositions,
    setStats,
    setLoading,
    selectObject,
    setHover,
    clearHover,
    setOrbitTrajectory,
  } = useStore();

  // Initialize scene
  useEffect(() => {
    if (!canvasRef.current) return;
    const scene = new SceneManager(
      canvasRef.current,
      async (objectData) => {
        if (objectData && objectData.id) {
          selectObject(objectData.id, { type: objectData.type, name: objectData.name });
        } else if (objectData && objectData.lookupByName) {
          try {
            const results = await searchObjects(objectData.name, 1);
            if (results.items && results.items.length > 0) {
              const item = results.items[0];
              selectObject(item.id, { type: item.object_type, name: item.name });
            }
          } catch (e) {
            console.warn("Name lookup failed:", e);
          }
        }
      },
      (hoverData) => {
        if (hoverData) {
          setHover(hoverData.id || null, hoverData.name || null, hoverData.type || null);
        } else {
          clearHover();
        }
      }
    );
    sceneRef.current = scene;

    const handleResize = () => scene.resize();
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      scene.dispose();
    };
  }, []);

  // Initial data load — serve from IndexedDB cache if available, then refresh in background.
  useEffect(() => {
    async function load() {
      try {
        // Check cache first for instant restore
        const [cachedStats, cachedPlanets, cachedSats, cachedAsteroids, cachedProbes] = await Promise.all([
          getCached("stats"),
          getCached("planets"),
          getCached("satellites"),
          getCached("asteroids"),
          getCached("probes"),
        ]);

        const hasCachedCore = cachedStats?.data && cachedPlanets?.data;
        const hasCachedAll = hasCachedCore && cachedSats?.data && cachedAsteroids?.data;

        // If we have a full cache, restore immediately and skip loading screen
        if (hasCachedAll) {
          setStats(cachedStats.data);
          setPlanetPositions(cachedPlanets.data);
          setSatellitePositions(cachedSats.data);
          setAsteroidElements(cachedAsteroids.data);
          if (cachedProbes?.data) setProbePositions(cachedProbes.data);
          lastFetchRef.current.planets = Date.now();
          lastFetchRef.current.satellites = Date.now();
          lastFetchRef.current.probes = Date.now();
          setLoading(false);

          // If all cache entries are fresh, skip network fetch entirely
          if (cachedStats.fresh && cachedPlanets.fresh && cachedSats.fresh && cachedAsteroids.fresh
              && cachedProbes?.fresh) {
            return;
          }
        }

        // Fetch fresh data (foreground if no cache, background if we restored from cache)
        const [stats, planets, probes] = await Promise.all([
          getStats(),
          getPlanetPositions(),
          getProbePositions(),
        ]);
        setStats(stats);
        setPlanetPositions(planets);
        setProbePositions(probes);
        lastFetchRef.current.planets = Date.now();
        lastFetchRef.current.probes = Date.now();
        setCache("stats", stats);
        setCache("planets", planets);
        setCache("probes", probes);

        // Load satellites and asteroids in parallel with per-batch progress
        const bgLoads = [
          getAsteroidElements(hasCachedAll ? null : (merged) => setAsteroidElements(merged))
            .then((data) => {
              setAsteroidElements(data);
              setCache("asteroids", data);
            }),
        ];
        if (stats.by_type?.satellite || stats.by_type?.debris) {
          bgLoads.push(
            getSatellitePositions(undefined, hasCachedAll ? null : (merged) => setSatellitePositions(merged))
              .then((data) => {
                setSatellitePositions(data);
                setCache("satellites", data);
                lastFetchRef.current.satellites = Date.now();
              })
          );
        }
        await Promise.all(bgLoads);
        setLoading(false);
      } catch (e) {
        console.error("Initial load failed:", e);
        setLoading(false);
      }
    }
    load();
  }, []);

  // Fetch orbit trajectory when an object is selected
  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.setSelectedSatellite(selectedObjectId || null);
      if (selectedObjectId) {
        sceneRef.current.focusOnObject(selectedObjectId);
        // Set selected object immediately from hint if available
        const hint = useStore.getState().selectedObjectHint;
        if (hint) {
          sceneRef.current.setSelectedObject(selectedObjectId, hint.type, hint.name);
        }
      } else {
        sceneRef.current.setSelectedObject(null);
      }
    }
    if (!selectedObjectId || !sceneRef.current) {
      if (sceneRef.current) sceneRef.current.clearSelectedOrbit();
      return;
    }

    const fetchTrajectory = async () => {
      try {
        // Ensure object detail is loaded so we know the type for orbit coloring
        let objData = useStore.getState().selectedObject;
        if (!objData || objData.id !== selectedObjectId) {
          try {
            objData = await getObject(selectedObjectId);
          } catch { /* fall through */ }
        }
        if (sceneRef.current && objData) {
          sceneRef.current.setSelectedObject(selectedObjectId, objData.object_type, objData.name);
        }
        const data = await getObjectTrajectory(selectedObjectId);
        if (!sceneRef.current) return;
        const objectType = objData?.object_type || (data.type === "keplerian" ? "planet" : "satellite");
        if (data.type === "ephemeris_path") {
          sceneRef.current.setEphemerisPath(data, selectedObjectId);
        } else if (data.type === "keplerian") {
          sceneRef.current.setKeplerianOrbit(data, objectType);
        } else {
          sceneRef.current.setOrbitTrajectory(data, selectedObjectId, objectType);
        }
        setOrbitTrajectory(data);
      } catch (e) {
        console.warn("Trajectory fetch failed:", e);
        if (sceneRef.current) sceneRef.current.clearSelectedOrbit();
      }
    };
    fetchTrajectory();
  }, [selectedObjectId]);

  // Apply search filter to scene
  useEffect(() => {
    if (!sceneRef.current) return;
    sceneRef.current.setFilter(searchFilterIds ? new Set(searchFilterIds) : null);
  }, [searchFilterIds]);

  // Switch view in scene
  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.switchView(viewMode);
    }
  }, [viewMode]);

  // Animation loop - use refs to avoid re-creating rAF on every state change
  useEffect(() => {
    let lastFrame = performance.now();

    const animate = (now) => {
      const dtReal = (now - lastFrame) / 1000;
      lastFrame = now;

      // Read current state from store directly (no dependency array issues)
      const state = useStore.getState();

      let time = state.currentTime;
      if (state.isPlaying) {
        const dtSim = dtReal * state.playSpeed;
        time = new Date(time.getTime() + dtSim * 1000);
        state.setCurrentTime(time);
      }

      if (sceneRef.current) {
        sceneRef.current.update(time, {
          planetPositions: state.planetPositions,
          satellitePositions: state.satellitePositions,
          asteroidElements: state.asteroidElements,
          probePositions: state.probePositions,
        });
      }

      rafRef.current = requestAnimationFrame(animate);
    };

    rafRef.current = requestAnimationFrame(animate);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []); // Empty deps - loop runs forever, reads state via getState()

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;

      // Cmd+K / Ctrl+K = focus search
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        const searchInput = document.querySelector(".search-input");
        if (searchInput) searchInput.focus();
        return;
      }

      if (e.key === "Escape") {
        useStore.getState().clearSelection();
        useStore.getState().clearHover();
      } else if (e.key === " " || e.key === "Space") {
        e.preventDefault();
        useStore.getState().togglePlay();
      } else if (e.key === "1") {
        useStore.getState().setSearchFilterIds(null);
        useStore.getState().setViewMode("solar_system");
      } else if (e.key === "2") {
        useStore.getState().setSearchFilterIds(null);
        useStore.getState().setViewMode("earth_orbit");
      } else if (e.key === "3") {
        const state = useStore.getState();
        state.setCurrentPage(state.currentPage === "insights" ? "visualization" : "insights");
      } else if (e.key === "4") {
        useStore.getState().toggleDsnOverview();
      } else if (e.key === "?") {
        useStore.getState().toggleShortcutsVisible();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Periodic data refetch - use interval that reads current state
  useEffect(() => {
    const interval = setInterval(async () => {
      const now = Date.now();
      const state = useStore.getState();
      try {
        if (now - lastFetchRef.current.planets > 300_000) {
          const planets = await getPlanetPositions(state.currentTime);
          setPlanetPositions(planets);
          lastFetchRef.current.planets = now;
        }
        if (now - lastFetchRef.current.satellites > 60_000) {
          const sats = await getSatellitePositions(state.currentTime);
          setSatellitePositions(sats);
          lastFetchRef.current.satellites = now;
        }
        if (now - lastFetchRef.current.probes > 300_000) {
          const probes = await getProbePositions(state.currentTime);
          setProbePositions(probes);
          lastFetchRef.current.probes = now;
        }
      } catch (e) {
        console.warn("Refetch failed:", e);
      }
    }, 30_000);

    return () => clearInterval(interval);
  }, []);

  const isVisualization = currentPage === "visualization";

  return (
    <div className="app">
      {loading && <LoadingScreen />}
      <canvas
        ref={canvasRef}
        className="scene-canvas"
        style={{ display: isVisualization ? "block" : "none" }}
      />
      <HoverOrbitEffect sceneRef={sceneRef} />
      <ColorModeEffect sceneRef={sceneRef} />
      <Toolbar />
      <DsnOverview />
      {isVisualization && (
        <>
          <div className="footer-bar">
            <div className="footer-left">
              <div className="footer-left-stack">
                <WorkerStatus />
                <ColorModeSelector />
              </div>
            </div>
            <div className="footer-center">
              <Timeline />
              <KeyboardShortcuts />
            </div>
            <div className="footer-right">
              <ColorLegend />
            </div>
          </div>
          <HoverTooltip canvasRef={canvasRef} />
          {selectedObjectId && <ObjectPanel />}
        </>
      )}
      {currentPage === "insights" && <InsightsPage />}
    </div>
  );
}
