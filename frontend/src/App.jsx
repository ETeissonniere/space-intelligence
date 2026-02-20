import React, { useEffect, useRef } from "react";
import { useStore } from "./store.js";
import {
  getStats,
  getPlanetPositions,
  getSatellitePositions,
  getAsteroidElements,
  searchObjects,
  getObjectTrajectory,
} from "./api/client.js";
import { SceneManager } from "./scene/SceneManager.js";
import Toolbar from "./components/Toolbar.jsx";
import Timeline from "./components/Timeline.jsx";
import ObjectPanel from "./components/ObjectPanel.jsx";
import HoverTooltip from "./components/HoverTooltip.jsx";
import LoadingScreen from "./components/LoadingScreen.jsx";
import ColorModeSelector from "./components/ColorModeSelector.jsx";
import ColorLegend from "./components/ColorLegend.jsx";
import "./App.css";

export default function App() {
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const rafRef = useRef(null);
  const lastFetchRef = useRef({ planets: 0, satellites: 0 });

  const {
    viewMode,
    currentTime,
    isPlaying,
    playSpeed,
    loading,
    planetPositions,
    satellitePositions,
    asteroidElements,
    selectedObjectId,
    searchFilterIds,
    setPlanetPositions,
    setSatellitePositions,
    setAsteroidElements,
    setStats,
    setLoading,
    setCurrentTime,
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
      // onClick handler
      async (objectData) => {
        if (objectData && objectData.id) {
          selectObject(objectData.id);
        } else if (objectData && objectData.lookupByName) {
          try {
            const results = await searchObjects(objectData.name, 1);
            if (results.items && results.items.length > 0) {
              selectObject(results.items[0].id);
            }
          } catch (e) {
            console.warn("Name lookup failed:", e);
          }
        }
      },
      // onHover handler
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

  // Initial data load
  useEffect(() => {
    async function load() {
      try {
        const [stats, planets, asteroids] = await Promise.all([
          getStats(),
          getPlanetPositions(),
          getAsteroidElements(10000),
        ]);
        setStats(stats);
        setPlanetPositions(planets);
        setAsteroidElements(asteroids);
        lastFetchRef.current.planets = Date.now();

        if (stats.by_type?.satellite || stats.by_type?.debris) {
          const sats = await getSatellitePositions();
          setSatellitePositions(sats);
          lastFetchRef.current.satellites = Date.now();
        }
      } catch (e) {
        console.error("Initial load failed:", e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // Fetch orbit trajectory when an object is selected
  useEffect(() => {
    if (!selectedObjectId || !sceneRef.current) {
      if (sceneRef.current) sceneRef.current.clearSelectedOrbit();
      return;
    }

    // Get object type from detail once fetched
    const fetchTrajectory = async () => {
      try {
        const data = await getObjectTrajectory(selectedObjectId);
        if (!sceneRef.current) return;
        const objData = useStore.getState().selectedObject;
        const objectType = objData?.object_type || (data.type === "keplerian" ? "planet" : "satellite");
        if (data.type === "keplerian") {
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

  // Fetch orbit trajectory on hover (debounced)
  const hoverTimeoutRef = useRef(null);
  const { hoveredObjectId, hoveredObjectType } = useStore();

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
          if (data.type === "keplerian") {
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

  // Apply color mode to scene
  const { colorMode } = useStore();
  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.setColorMode(colorMode);
    }
  }, [colorMode]);

  // Animation loop
  useEffect(() => {
    let lastFrame = performance.now();

    const animate = (now) => {
      const dtReal = (now - lastFrame) / 1000;
      lastFrame = now;

      if (isPlaying) {
        const dtSim = dtReal * playSpeed;
        const newTime = new Date(currentTime.getTime() + dtSim * 1000);
        setCurrentTime(newTime);
      }

      if (sceneRef.current) {
        sceneRef.current.update(currentTime, {
          planetPositions,
          satellitePositions,
          asteroidElements,
        });
      }

      rafRef.current = requestAnimationFrame(animate);
    };

    rafRef.current = requestAnimationFrame(animate);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, playSpeed, currentTime, planetPositions, satellitePositions, asteroidElements]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target.tagName === "INPUT") return; // don't capture when typing in search
      if (e.key === "Escape") {
        useStore.getState().clearSelection();
        useStore.getState().clearHover();
      } else if (e.key === " " || e.key === "Space") {
        e.preventDefault();
        useStore.getState().togglePlay();
      } else if (e.key === "1") {
        useStore.getState().setViewMode("solar_system");
      } else if (e.key === "2") {
        useStore.getState().setViewMode("earth_orbit");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Periodic data refetch
  useEffect(() => {
    const interval = setInterval(async () => {
      const now = Date.now();
      try {
        if (now - lastFetchRef.current.planets > 300_000) {
          const planets = await getPlanetPositions(currentTime);
          setPlanetPositions(planets);
          lastFetchRef.current.planets = now;
        }
        if (now - lastFetchRef.current.satellites > 60_000) {
          const sats = await getSatellitePositions(currentTime);
          setSatellitePositions(sats);
          lastFetchRef.current.satellites = now;
        }
      } catch (e) {
        console.warn("Refetch failed:", e);
      }
    }, 30_000);

    return () => clearInterval(interval);
  }, [currentTime]);

  return (
    <div className="app">
      {loading && <LoadingScreen />}
      <canvas ref={canvasRef} className="scene-canvas" />
      <Toolbar />
      <ColorModeSelector />
      <ColorLegend />
      <Timeline />
      <HoverTooltip canvasRef={canvasRef} />
      {selectedObjectId && <ObjectPanel />}
    </div>
  );
}
