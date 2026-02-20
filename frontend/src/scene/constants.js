// 1 AU in km
export const AU_KM = 149_597_870.7;

// Solar System View: 1 scene unit = 1 AU
export const SOLAR_SCALE = {
  distanceFactor: 1 / AU_KM, // km -> scene units (AU)
  farPlane: 200,
  cameraDistance: 5,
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
  Sun:       { radius: 0.06, color: 0xffdd33, emissive: true },
  Mercury:   { radius: 0.006, color: 0xaaaaaa },
  Venus:     { radius: 0.010, color: 0xeecc77 },
  Earth:     { radius: 0.011, color: 0x4488ff },
  Moon:      { radius: 0.004, color: 0xcccccc },
  Mars:      { radius: 0.008, color: 0xcc4422 },
  Phobos:    { radius: 0.002, color: 0x888888 },
  Deimos:    { radius: 0.002, color: 0x888888 },
  Jupiter:   { radius: 0.030, color: 0xddaa77 },
  Io:        { radius: 0.004, color: 0xddcc44 },
  Europa:    { radius: 0.004, color: 0xccddee },
  Ganymede:  { radius: 0.005, color: 0xbbbbaa },
  Callisto:  { radius: 0.005, color: 0x998877 },
  Saturn:    { radius: 0.026, color: 0xddcc88, rings: true },
  Mimas:     { radius: 0.002, color: 0xcccccc },
  Enceladus: { radius: 0.002, color: 0xeeeeff },
  Tethys:    { radius: 0.003, color: 0xcccccc },
  Dione:     { radius: 0.003, color: 0xcccccc },
  Rhea:      { radius: 0.003, color: 0xcccccc },
  Titan:     { radius: 0.005, color: 0xddbb66 },
  Iapetus:   { radius: 0.003, color: 0xaabb88 },
  Uranus:    { radius: 0.018, color: 0x88ccdd },
  Ariel:     { radius: 0.003, color: 0xccddee },
  Umbriel:   { radius: 0.003, color: 0x888899 },
  Titania:   { radius: 0.003, color: 0xbbccdd },
  Oberon:    { radius: 0.003, color: 0xaabbcc },
  Miranda:   { radius: 0.002, color: 0xcccccc },
  Neptune:   { radius: 0.017, color: 0x3355cc },
  Triton:    { radius: 0.003, color: 0xddccbb },
  Pluto:     { radius: 0.005, color: 0xccbbaa },
  Charon:    { radius: 0.003, color: 0xaaaaaa },
};

// Satellite type colors
export const SAT_TYPE_COLORS = {
  satellite:   [0.2, 0.85, 0.3],
  debris:      [0.85, 0.2, 0.2],
  rocket_body: [0.85, 0.85, 0.2],
  unknown:     [0.5, 0.5, 0.5],
};
