// JSR (Jonathan's Space Report) organization code mappings
// State codes use JSR convention, not ISO 3166

export const STATE_NAMES = {
  US: "United States",
  CN: "China",
  RU: "Russia",
  UK: "United Kingdom",
  J: "Japan",
  F: "France",
  IN: "India",
  SU: "Soviet Union",
  I: "Italy",
  CA: "Canada",
  D: "Germany",
  KR: "South Korea",
  "I-EU": "European Union",
  L: "Luxembourg",
  E: "Spain",
  AU: "Australia",
  TR: "Turkey",
  FI: "Finland",
  "I-ESA": "ESA",
  BR: "Brazil",
  UAE: "United Arab Emirates",
  UY: "Uruguay",
  TW: "Taiwan",
  N: "Norway",
  SA: "Saudi Arabia",
  CH: "Switzerland",
  HK: "Hong Kong",
  IR: "Iran",
  ID: "Indonesia",
  B: "Belgium",
  PL: "Poland",
  "I-EUM": "EUMETSAT",
  SG: "Singapore",
  AR: "Argentina",
  EG: "Egypt",
  IL: "Israel",
  T: "Thailand",
  "I-ARAB": "Arabsat",
  DZ: "Algeria",
  MX: "Mexico",
  PK: "Pakistan",
  MY: "Malaysia",
  S: "Sweden",
  NL: "Netherlands",
  KZ: "Kazakhstan",
  RW: "Rwanda",
  MA: "Morocco",
  GR: "Greece",
  DK: "Denmark",
  BY: "Belarus",
  "I-INM": "INMARSAT",
  EC: "Ecuador",
  QA: "Qatar",
  NG: "Nigeria",
  BM: "Bermuda",
  HU: "Hungary",
  VN: "Vietnam",
  CZ: "Czech Republic",
  NZ: "New Zealand",
  AT: "Austria",
  P: "Portugal",
  AZ: "Azerbaijan",
  VE: "Venezuela",
  KW: "Kuwait",
  IE: "Ireland",
  CL: "Chile",
  BO: "Bolivia",
  PE: "Peru",
  BH: "Bahrain",
  BG: "Bulgaria",
  AO: "Angola",
  KP: "North Korea",
  UA: "Ukraine",
  ZA: "South Africa",
  PH: "Philippines",
};

export const OWNER_NAMES = {
  SPXS: "SpaceX",
  CASC: "CASC (China)",
  KVR: "Russian Space Forces",
  ONEWEBN: "OneWeb",
  KUIP: "Kuiper (Amazon)",
  IRIDS: "Iridium",
  ZXW: "China SatNet",
  PLAN: "Planet Labs",
  ONEWEB: "OneWeb",
  YUANX: "SpaceSail (China)",
  ZZB: "PLA Armaments Dept",
  ZLZB: "PLA Strategic Support",
  CNSA: "CNSA",
  SDA: "Space Dev. Agency (US)",
  GEESP: "GeeSpace (Geely)",
  AFSMC: "US Air Force SMC",
  CGSTL: "Chang Guang Sat. Tech.",
  ISRO: "ISRO (India)",
  SITRO: "Sitronics (Russia)",
  CAST: "CAST (China)",
  VVKOV: "Aerospace Defence (RU)",
  NOAA: "NOAA",
  HE360: "HawkEye 360",
  GSFC: "NASA Goddard",
  SPIRE: "Spire Global",
  GUOG: "Guodian HiTech (China)",
  KINEIS: "Kinéis (France)",
  ESA: "ESA",
  EUTSA: "Eutelsat",
  ICEYE: "ICEYE (Finland)",
  GONETS: "Gonets (Russia)",
  RVSN: "Strategic Rocket Forces",
  TIANMU: "Tianmu (China)",
  GSAEU: "EU GNSS Agency",
  INTELU: "Intelsat",
  URUGUS: "Satellogic",
  ONEWEBE: "Eutelsat OneWeb",
  GLOBL: "Globalstar",
  DORBIT: "D-Orbit (Italy)",
  SAST: "SAST (China)",
  PLNSST: "Plan-S (Turkey)",
  UNSEEN: "UnseenLabs (France)",
  NSMC: "NSMC (China)",
  CENTI: "Centispace (China)",
  ORBC: "Orbcomm",
  O3BS: "SES O3B",
  ASI: "Italian Space Agency",
  BSKG: "BlackSky",
  NASA: "NASA",
  JPL: "NASA JPL",
  USAF: "US Air Force",
  USN: "US Navy",
  NRO: "NRO",
  JAXA: "JAXA",
  CNES: "CNES (France)",
  DLR: "DLR (Germany)",
  KARI: "KARI (South Korea)",
  ROSCOSMOS: "Roscosmos",
};

// Dynamic data fetched from the API (overrides hardcoded fallbacks)
let _dynamicOwnerNames = {};
let _dynamicStateNames = {};

/** Fetch org data from backend and merge into dynamic lookups */
export async function initOrgNames() {
  try {
    const resp = await fetch("/api/orgs");
    if (!resp.ok) return;
    const data = await resp.json();
    for (const [code, org] of Object.entries(data)) {
      if (org.name) {
        _dynamicOwnerNames[code] = org.name;
      }
      if (org.country) {
        _dynamicStateNames[org.country] = org.country;
      }
    }
  } catch {
    // Silently fall back to hardcoded data
  }
}

// Kick off fetch on module load
initOrgNames();

/** Get a human-readable state/country name from a JSR code */
export function getStateName(code) {
  if (!code) return "Unknown";
  return _dynamicStateNames[code] || STATE_NAMES[code] || code;
}

/** Get a human-readable owner name from a JSR code */
export function getOwnerName(code) {
  if (!code) return "Unknown";
  return _dynamicOwnerNames[code] || OWNER_NAMES[code] || code;
}
