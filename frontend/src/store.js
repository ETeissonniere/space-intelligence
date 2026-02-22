import { create } from "zustand";

export const useStore = create((set) => ({
  // View
  viewMode: "earth_orbit", // 'solar_system' | 'earth_orbit'
  setViewMode: (mode) => set({ viewMode: mode, filterOptions: null, activeFilters: {}, currentPage: "visualization", colorMode: "type" }),

  // Page
  currentPage: "visualization", // 'visualization' | 'insights'
  setCurrentPage: (page) => set({ currentPage: page }),

  // Timeline
  currentTime: new Date(),
  isPlaying: false,
  playSpeed: 1,
  setCurrentTime: (t) => set({ currentTime: t }),
  togglePlay: () => set((s) => ({ isPlaying: !s.isPlaying })),
  setPlaySpeed: (speed) => set({ playSpeed: speed }),

  // Selection
  selectedObjectId: null,
  selectedObject: null,
  selectedObjectHint: null, // { type, name } from search results, available immediately
  selectObject: (id, hint) => set({ selectedObjectId: id, selectedObject: null, selectedObjectHint: hint || null }),
  setSelectedObjectData: (data) => set({ selectedObject: data }),
  clearSelection: () =>
    set({ selectedObjectId: null, selectedObject: null, selectedObjectHint: null, orbitTrajectory: null }),

  // Hover
  hoveredObjectId: null,
  hoveredObjectName: null,
  hoveredObjectType: null,
  setHover: (id, name, type) =>
    set({ hoveredObjectId: id, hoveredObjectName: name, hoveredObjectType: type }),
  clearHover: () =>
    set({ hoveredObjectId: null, hoveredObjectName: null, hoveredObjectType: null }),

  // Orbit trajectory for selected/hovered object
  orbitTrajectory: null,
  hoverOrbitTrajectory: null,
  setOrbitTrajectory: (d) => set({ orbitTrajectory: d }),
  setHoverOrbitTrajectory: (d) => set({ hoverOrbitTrajectory: d }),

  // Search filter
  searchFilterIds: null, // null = show all, [] = show none, [1,2,3] = show these
  setSearchFilterIds: (ids) => set({ searchFilterIds: ids }),

  // Advanced filters
  activeFilters: {}, // { type: "satellite", source: "celestrak", owner: "SpaceX", ... }
  filterOptions: null, // cached /api/filters response
  setActiveFilters: (filters) => set({ activeFilters: filters }),
  setFilterOptions: (opts) => set({ filterOptions: opts }),

  // Color mode
  colorMode: "type", // 'type' | 'orbit_class' | 'age' | 'country'
  setColorMode: (mode) => set({ colorMode: mode }),

  // Data
  planetPositions: null,
  satellitePositions: null,
  asteroidElements: null,
  stats: null,
  setPlanetPositions: (d) => set({ planetPositions: d }),
  setSatellitePositions: (d) => set({ satellitePositions: d }),
  setAsteroidElements: (d) => set({ asteroidElements: d }),
  setStats: (d) => set({ stats: d }),

  // Probes
  probePositions: null,
  setProbePositions: (d) => set({ probePositions: d }),

  // DSN Overview
  dsnOverviewVisible: false,
  toggleDsnOverview: () => set((s) => ({ dsnOverviewVisible: !s.dsnOverviewVisible })),

  // UI
  loading: true,
  setLoading: (v) => set({ loading: v }),
  shortcutsVisible: false,
  toggleShortcutsVisible: () => set((s) => ({ shortcutsVisible: !s.shortcutsVisible })),
}));
