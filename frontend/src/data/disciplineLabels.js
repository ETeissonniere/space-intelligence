// JSR mission discipline codes → human-readable labels
const DISCIPLINE_LABELS = {
  PL: "Planetary Science",
  ATM: "Atmospheric Science",
  "P/F*": "Physics/Fluids (ret.)",
  "P/F": "Physics/Fluids",
  GEOD: "Geodesy",
  BIO: "Biology/Life Science",
  M: "Materials Science",
  P: "Physics",
  MG: "Microgravity",
  "P*": "Physics (ret.)",
  "ATM*": "Atmospheric (ret.)",
  ION: "Ionosphere",
  "SOL*": "Solar Physics (ret.)",
  SOL: "Solar Physics",
  "XRA*": "X-Ray Astronomy (ret.)",
  XRA: "X-Ray Astronomy",
  "MG/BIO": "Microgravity/Biology",
  F: "Fluids",
  "F*": "Fluids (ret.)",
  "UVA*": "UV Astronomy (ret.)",
  UVA: "UV Astronomy",
  GRA: "Gravity Research",
  "GRA*": "Gravity Research (ret.)",
  "ION*": "Ionosphere (ret.)",
  "SX*": "Soft X-Ray (ret.)",
  SX: "Soft X-Ray",
  ALT: "Altimetry",
  IRA: "Infrared Astronomy",
  "IRA*": "Infrared Astronomy (ret.)",
  OA: "Optical Astronomy",
  MM: "Magnetosphere",
  TECH: "Technology Demo",
  AIS: "Ship Tracking (AIS)",
  ESCI: "Earth Science",
  GEO: "Geology",
  RFA: "Radio Astronomy",
  ENV: "Environment",
  AUR: "Aurora",
};

/**
 * Convert a compound discipline code like "P/ATM*" into a human-readable label
 * by splitting on "/" and looking up each segment.
 */
export function formatDiscipline(code) {
  if (!code) return code;
  // Check for exact match first (handles compound keys like "MG/BIO")
  if (DISCIPLINE_LABELS[code]) return DISCIPLINE_LABELS[code];
  // Split and look up each segment
  const parts = code.split("/");
  const labels = parts.map((p) => DISCIPLINE_LABELS[p] || p);
  return labels.join(" / ");
}

export { DISCIPLINE_LABELS };
