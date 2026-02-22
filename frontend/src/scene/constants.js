import * as THREE from "three";

// 1 AU in km
export const AU_KM = 149_597_870.7;

// Solar System View: 1 scene unit = 1 AU
export const SOLAR_SCALE = {
  distanceFactor: 1 / AU_KM, // km -> scene units (AU)
  farPlane: 500,
  cameraDistance: 8,
};

// Earth Orbit View: 1 scene unit = 1000 km
export const EARTH_SCALE = {
  distanceFactor: 1 / 1000, // km -> scene units
  earthRadius: 6.371, // scene units
  farPlane: 500,
  cameraDistance: 50,
};

export const DEG2RAD = Math.PI / 180;

// Gaussian gravitational constant k, where n = k / (a^1.5) in rad/day
export const GAUSS_K = 0.01720209895;

// J2000 epoch in Julian Date
export const J2000_JD = 2451545.0;

// Planet visual sizes (exaggerated for visibility in solar system view)
export const PLANET_CONFIG = {
  Sun:       { radius: 0.15, color: 0xffdd33, emissive: true },
  Mercury:   { radius: 0.025, color: 0xaaaaaa },
  Venus:     { radius: 0.035, color: 0xeecc77 },
  Earth:     { radius: 0.038, color: 0x4488ff },
  Moon:      { radius: 0.012, color: 0xcccccc },
  Mars:      { radius: 0.030, color: 0xcc4422 },
  Phobos:    { radius: 0.006, color: 0x888888 },
  Deimos:    { radius: 0.006, color: 0x888888 },
  Jupiter:   { radius: 0.08, color: 0xddaa77 },
  Io:        { radius: 0.012, color: 0xddcc44 },
  Europa:    { radius: 0.012, color: 0xccddee },
  Ganymede:  { radius: 0.014, color: 0xbbbbaa },
  Callisto:  { radius: 0.014, color: 0x998877 },
  Saturn:    { radius: 0.07, color: 0xddcc88, rings: true },
  Mimas:     { radius: 0.006, color: 0xcccccc },
  Enceladus: { radius: 0.006, color: 0xeeeeff },
  Tethys:    { radius: 0.008, color: 0xcccccc },
  Dione:     { radius: 0.008, color: 0xcccccc },
  Rhea:      { radius: 0.008, color: 0xcccccc },
  Titan:     { radius: 0.014, color: 0xddbb66 },
  Iapetus:   { radius: 0.008, color: 0xaabb88 },
  Uranus:    { radius: 0.05, color: 0x88ccdd },
  Ariel:     { radius: 0.008, color: 0xccddee },
  Umbriel:   { radius: 0.008, color: 0x888899 },
  Titania:   { radius: 0.008, color: 0xbbccdd },
  Oberon:    { radius: 0.008, color: 0xaabbcc },
  Miranda:   { radius: 0.006, color: 0xcccccc },
  Neptune:   { radius: 0.045, color: 0x3355cc },
  Triton:    { radius: 0.008, color: 0xddccbb },
  Pluto:     { radius: 0.015, color: 0xccbbaa },
  Charon:    { radius: 0.008, color: 0xaaaaaa },
};

// Satellite type colors
export const SAT_TYPE_COLORS = {
  satellite:   [0.2, 0.85, 0.3],
  debris:      [0.85, 0.2, 0.2],
  rocket_body: [0.85, 0.85, 0.2],
  unknown:     [0.5, 0.5, 0.5],
};

// Orbit class colors (altitude-based)
export const ORBIT_CLASS_COLORS = {
  LEO:     [0.2, 0.75, 0.95],
  MEO:     [0.2, 0.85, 0.3],
  GEO:     [0.95, 0.75, 0.2],
  HEO:     [0.85, 0.3, 0.85],
  unknown: [0.5, 0.5, 0.5],
};

// Age colors (by launch year)
export const AGE_COLORS = {
  recent:  [0.2, 0.85, 0.4],   // < 2 years
  modern:  [0.3, 0.7, 0.9],    // 2-10 years
  older:   [0.9, 0.7, 0.2],    // 10-30 years
  legacy:  [0.85, 0.3, 0.2],   // > 30 years
  unknown: [0.5, 0.5, 0.5],
};

// Country colors (JSR state codes from GCAT)
export const COUNTRY_COLORS = {
  US:      [0.2, 0.4, 0.95],   // United States
  CN:      [0.95, 0.2, 0.2],   // China
  RU:      [0.85, 0.85, 0.2],  // Russia
  SU:      [0.85, 0.85, 0.2],  // Soviet Union (same as Russia)
  UK:      [0.2, 0.85, 0.5],   // United Kingdom
  J:       [0.95, 0.6, 0.2],   // Japan
  F:       [0.3, 0.5, 0.95],   // France
  IN:      [0.95, 0.5, 0.1],   // India
  D:       [0.7, 0.7, 0.3],    // Germany
  CA:      [0.85, 0.3, 0.4],   // Canada
  KR:      [0.4, 0.8, 0.7],    // South Korea
  I:       [0.3, 0.7, 0.5],    // Italy
  "I-EU":  [0.5, 0.3, 0.9],    // ESA
  other:   [0.5, 0.5, 0.6],
  unknown: [0.35, 0.35, 0.4],
};

// Solar system object type colors
export const SOLAR_TYPE_COLORS = {
  star:       [1.0, 0.87, 0.2],
  planet:     [0.3, 0.55, 1.0],
  moon:       [0.7, 0.7, 0.75],
  asteroid:   [0.6, 0.55, 0.4],
  comet:      [0.3, 0.8, 0.8],
  hazardous:  [1.0, 0.25, 0.15],
  probe:      [0.3, 1.0, 0.5],
  unknown:    [0.5, 0.5, 0.5],
};

// Solar system orbit zone colors (semi-major axis based)
export const SOLAR_ORBIT_COLORS = {
  nea:       [1.0, 0.4, 0.2],    // Near-Earth (a < 1.3 AU)
  inner:     [0.9, 0.75, 0.3],   // Inner belt (1.3-2.5 AU)
  main:      [0.4, 0.65, 0.85],  // Main belt (2.5-3.3 AU)
  outer:     [0.55, 0.4, 0.8],   // Outer belt (3.3-5.2 AU)
  trojan:    [0.3, 0.75, 0.45],  // Jupiter Trojans / beyond (> 5.2 AU)
  unknown:   [0.5, 0.5, 0.5],
};

// Solar system composition colors (spectral type category based)
export const SOLAR_COMP_COLORS = {
  carbonaceous: [0.35, 0.6, 0.85],   // Blue — C, B, F, G, Cb, Cg, Ch types
  silicaceous:  [0.85, 0.65, 0.25],   // Gold — S, Q, Sa, Sk, Sl, Sq, Sr types
  metallic:     [0.95, 0.85, 0.3],    // Yellow — M, Xk, Xc types
  basaltic:     [0.75, 0.3, 0.6],     // Magenta — V type
  primitive:    [0.5, 0.75, 0.45],    // Green — K, P, T types
  organic:      [0.8, 0.4, 0.25],     // Orange-red — D type
  enstatite:    [0.65, 0.55, 0.85],   // Lavender — E, Xe types
  unknown:      [0.4, 0.4, 0.4],      // Gray — no spectral data
};

// Map spectral type category names → color keys
export const COMP_CATEGORY_MAP = {
  "Carbonaceous": "carbonaceous",
  "Silicaceous": "silicaceous",
  "Metallic": "metallic",
  "Metallic-carbonaceous": "metallic",
  "Basaltic": "basaltic",
  "Primitive": "primitive",
  "Organic-rich": "organic",
  "Enstatite": "enstatite",
  "Olivine-rich": "silicaceous",
  "Pyroxene-rich": "silicaceous",
  "Pyroxene-olivine": "silicaceous",
  "Anomalous": "primitive",
  "Mixed/Unknown": "unknown",
  "Degenerate": "unknown",
};

// Solar system color modes for legend
export const SOLAR_COLOR_MODES = {
  type: {
    label: "Type",
    entries: [
      { key: "star", label: "Star", color: SOLAR_TYPE_COLORS.star },
      { key: "planet", label: "Planet", color: SOLAR_TYPE_COLORS.planet },
      { key: "moon", label: "Moon", color: SOLAR_TYPE_COLORS.moon },
      { key: "asteroid", label: "Asteroid", color: SOLAR_TYPE_COLORS.asteroid },
      { key: "hazardous", label: "Hazardous", color: SOLAR_TYPE_COLORS.hazardous },
      { key: "comet", label: "Comet", color: SOLAR_TYPE_COLORS.comet },
      { key: "probe", label: "Probe", color: SOLAR_TYPE_COLORS.probe },
    ],
  },
  composition: {
    label: "Composition",
    entries: [
      { key: "carbonaceous", label: "Carbonaceous", color: SOLAR_COMP_COLORS.carbonaceous },
      { key: "silicaceous", label: "Silicaceous", color: SOLAR_COMP_COLORS.silicaceous },
      { key: "metallic", label: "Metallic", color: SOLAR_COMP_COLORS.metallic },
      { key: "basaltic", label: "Basaltic", color: SOLAR_COMP_COLORS.basaltic },
      { key: "primitive", label: "Primitive", color: SOLAR_COMP_COLORS.primitive },
      { key: "organic", label: "Organic-rich", color: SOLAR_COMP_COLORS.organic },
      { key: "enstatite", label: "Enstatite", color: SOLAR_COMP_COLORS.enstatite },
      { key: "unknown", label: "Unknown", color: SOLAR_COMP_COLORS.unknown },
    ],
  },
  orbit_zone: {
    label: "Orbit Zone",
    entries: [
      { key: "nea", label: "Near-Earth (<1.3 AU)", color: SOLAR_ORBIT_COLORS.nea },
      { key: "inner", label: "Inner Belt (1.3-2.5 AU)", color: SOLAR_ORBIT_COLORS.inner },
      { key: "main", label: "Main Belt (2.5-3.3 AU)", color: SOLAR_ORBIT_COLORS.main },
      { key: "outer", label: "Outer Belt (3.3-5.2 AU)", color: SOLAR_ORBIT_COLORS.outer },
      { key: "trojan", label: "Beyond (>5.2 AU)", color: SOLAR_ORBIT_COLORS.trojan },
    ],
  },
};

// Color mode metadata for legend display (Earth orbit)
export const COLOR_MODES = {
  type: {
    label: "Type",
    entries: [
      { key: "satellite", label: "Satellite", color: SAT_TYPE_COLORS.satellite },
      { key: "debris", label: "Debris", color: SAT_TYPE_COLORS.debris },
      { key: "rocket_body", label: "Rocket Body", color: SAT_TYPE_COLORS.rocket_body },
      { key: "unknown", label: "Unknown", color: SAT_TYPE_COLORS.unknown },
    ],
  },
  orbit_class: {
    label: "Orbit",
    entries: [
      { key: "LEO", label: "LEO (<2,000 km)", color: ORBIT_CLASS_COLORS.LEO },
      { key: "MEO", label: "MEO (2k-35k km)", color: ORBIT_CLASS_COLORS.MEO },
      { key: "GEO", label: "GEO (~35,786 km)", color: ORBIT_CLASS_COLORS.GEO },
      { key: "HEO", label: "HEO (>36,500 km)", color: ORBIT_CLASS_COLORS.HEO },
    ],
  },
  age: {
    label: "Age",
    entries: [
      { key: "recent", label: "< 2 years", color: AGE_COLORS.recent },
      { key: "modern", label: "2-10 years", color: AGE_COLORS.modern },
      { key: "older", label: "10-30 years", color: AGE_COLORS.older },
      { key: "legacy", label: "> 30 years", color: AGE_COLORS.legacy },
      { key: "unknown", label: "Unknown", color: AGE_COLORS.unknown },
    ],
  },
  country: {
    label: "Country",
    entries: [
      { key: "US", label: "USA", color: COUNTRY_COLORS.US },
      { key: "CN", label: "China", color: COUNTRY_COLORS.CN },
      { key: "RU", label: "Russia", color: COUNTRY_COLORS.RU },
      { key: "UK", label: "UK", color: COUNTRY_COLORS.UK },
      { key: "J", label: "Japan", color: COUNTRY_COLORS.J },
      { key: "F", label: "France", color: COUNTRY_COLORS.F },
      { key: "IN", label: "India", color: COUNTRY_COLORS.IN },
      { key: "other", label: "Other", color: COUNTRY_COLORS.other },
    ],
  },
};

// Shared circle point texture (renders points as circles instead of squares)
let _circleTexture = null;
export function getCircleTexture() {
  if (_circleTexture) return _circleTexture;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const center = size / 2;
  const radius = size / 2 - 2;
  ctx.beginPath();
  ctx.arc(center, center, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  _circleTexture = new THREE.CanvasTexture(canvas);
  return _circleTexture;
}

let _diamondTexture = null;
export function getDiamondTexture() {
  if (_diamondTexture) return _diamondTexture;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 4;

  // Diamond shape (rotated square)
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();

  // Green glow gradient
  const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  gradient.addColorStop(0, "rgba(80, 255, 130, 1.0)");
  gradient.addColorStop(0.5, "rgba(60, 220, 100, 0.8)");
  gradient.addColorStop(1, "rgba(40, 180, 80, 0.0)");
  ctx.fillStyle = gradient;
  ctx.fill();

  _diamondTexture = new THREE.CanvasTexture(canvas);
  return _diamondTexture;
}
