// Asteroid spectral/taxonomic type → composition profiles
// Based on Tholen (1984), Bus/SMASS (2002), Bus-DeMeo (2009) taxonomies
// and established meteorite-asteroid linkages.

const SPECTRAL_COMPOSITIONS = {
  A: {
    category: "Olivine-rich",
    description:
      "Dominated by olivine, likely fragments of differentiated mantles. Very strong 1-micron absorption feature.",
    minerals: ["Olivine", "Fe-Ni metal", "Pyroxene"],
    resources: { water: 0, carbon: 0, metals: 4, silicates: 9 },
  },
  B: {
    category: "Carbonaceous",
    description:
      "Primitive, volatile-rich body with hydrated silicates. Linked to CI/CM carbonaceous chondrite meteorites.",
    minerals: ["Phyllosilicates", "Magnetite", "Organic compounds", "Hydrated minerals"],
    resources: { water: 8, carbon: 7, metals: 2, silicates: 4 },
  },
  C: {
    category: "Carbonaceous",
    description:
      "The most common asteroid type — primitive and carbon-rich with water-bearing clays. Associated with carbonaceous chondrite meteorites.",
    minerals: ["Phyllosilicates", "Carbon polymers", "Magnetite", "Water ice", "Organic compounds"],
    resources: { water: 7, carbon: 8, metals: 2, silicates: 3 },
  },
  Cb: {
    category: "Carbonaceous",
    description:
      "Transitional between C and B types. Primitive composition with hydrated minerals and moderate carbon content.",
    minerals: ["Phyllosilicates", "Magnetite", "Organic compounds", "Carbon polymers"],
    resources: { water: 7, carbon: 7, metals: 2, silicates: 3 },
  },
  Cg: {
    category: "Carbonaceous",
    description:
      "C-type variant similar to Ceres. Heavily aqueously altered with abundant clays, iron-bearing phyllosilicates, and brucite.",
    minerals: ["Iron-rich phyllosilicates", "Brucite", "Magnetite", "Carbonates", "Water ice"],
    resources: { water: 8, carbon: 6, metals: 2, silicates: 4 },
  },
  Ch: {
    category: "Carbonaceous",
    description:
      "C-type with strong hydration signature indicating Fe-bearing phyllosilicates from aqueous alteration. Linked to CM chondrites.",
    minerals: ["Serpentine", "Cronstedtite", "Tochilinite", "Magnetite", "Organic compounds"],
    resources: { water: 9, carbon: 7, metals: 2, silicates: 4 },
  },
  D: {
    category: "Organic-rich",
    description:
      "Very red, low-albedo body common among Trojans. Surface likely coated in complex organic tholins and anhydrous silicates.",
    minerals: ["Organic tholins", "Anhydrous silicates", "Carbon compounds", "Water ice"],
    resources: { water: 5, carbon: 9, metals: 1, silicates: 2 },
  },
  E: {
    category: "Enstatite",
    description:
      "High-albedo body of iron-free enstatite pyroxene. Linked to aubrite meteorites from highly reduced differentiated parent bodies.",
    minerals: ["Enstatite", "Oldhamite", "Fe-Ni metal", "Troilite", "Plagioclase"],
    resources: { water: 0, carbon: 0, metals: 5, silicates: 8 },
  },
  F: {
    category: "Carbonaceous",
    description:
      "Flat, featureless spectra with low albedo. Similar to B-types, lacking UV absorption seen in other C-complex types.",
    minerals: ["Anhydrous silicates", "Magnetite", "Organic compounds", "Carbon"],
    resources: { water: 5, carbon: 7, metals: 2, silicates: 3 },
  },
  G: {
    category: "Carbonaceous",
    description:
      "Similar to Ceres. Heavily aqueously altered with abundant clays, carbonates, and possible subsurface water ice.",
    minerals: ["Phyllosilicates", "Carbonates", "Brucite", "Magnetite", "Water ice"],
    resources: { water: 9, carbon: 6, metals: 2, silicates: 4 },
  },
  K: {
    category: "Primitive",
    description:
      "Intermediate between C and S types. Linked to CV/CO carbonaceous chondrites; the Eos family is the principal source.",
    minerals: ["Olivine", "Pyroxene", "Fe-Ni metal", "CAIs", "Organic matrix"],
    resources: { water: 3, carbon: 4, metals: 4, silicates: 6 },
  },
  L: {
    category: "Anomalous",
    description:
      "Unusual spectra possibly indicating spinel-rich or CAI-enriched material. May contain thermally metamorphosed silicates.",
    minerals: ["Spinel", "CAIs", "Pyroxene", "Fe-Ni metal", "Hibonite"],
    resources: { water: 1, carbon: 1, metals: 5, silicates: 7 },
  },
  M: {
    category: "Metallic",
    description:
      "Primarily Fe-Ni metal — likely an exposed core of a differentiated parent body. High concentrations of platinum-group elements.",
    minerals: ["Fe-Ni metal", "Troilite", "Enstatite", "Platinum-group elements"],
    resources: { water: 1, carbon: 0, metals: 10, silicates: 2 },
  },
  O: {
    category: "Pyroxene-rich",
    description:
      "Very rare type with strong pyroxene absorption. Possibly linked to L/LL chondrites.",
    minerals: ["Pyroxene", "Olivine", "Fe-Ni metal", "Plagioclase"],
    resources: { water: 0, carbon: 0, metals: 4, silicates: 8 },
  },
  P: {
    category: "Primitive",
    description:
      "Very low albedo, found in outer belt and among Trojans. Likely composed of anhydrous organics and opaque silicates.",
    minerals: ["Organic compounds", "Anhydrous silicates", "Carbon", "Magnetite"],
    resources: { water: 3, carbon: 7, metals: 1, silicates: 2 },
  },
  Q: {
    category: "Silicaceous",
    description:
      "Closest spectral match to ordinary chondrite meteorites. Mostly near-Earth asteroids with fresh, unweathered surfaces.",
    minerals: ["Olivine", "Orthopyroxene", "Fe-Ni metal", "Plagioclase", "Troilite"],
    resources: { water: 1, carbon: 0, metals: 5, silicates: 8 },
  },
  R: {
    category: "Pyroxene-olivine",
    description:
      "Pyroxene-olivine mixture richer in pyroxene than A-types. Extremely rare; possibly linked to R-chondrites.",
    minerals: ["Pyroxene", "Olivine", "Plagioclase", "Fe-Ni metal"],
    resources: { water: 0, carbon: 0, metals: 3, silicates: 9 },
  },
  S: {
    category: "Silicaceous",
    description:
      "Second most common type. Surfaces of olivine, pyroxene, and Fe-Ni metal, linked to ordinary chondrites via space weathering.",
    minerals: ["Olivine", "Orthopyroxene", "Fe-Ni metal", "Plagioclase", "Troilite"],
    resources: { water: 1, carbon: 0, metals: 5, silicates: 8 },
  },
  Sa: {
    category: "Silicaceous",
    description:
      "Transitional S/A type with enhanced olivine. More olivine-dominated, suggesting mantle-derived material.",
    minerals: ["Olivine", "Pyroxene", "Fe-Ni metal", "Plagioclase"],
    resources: { water: 0, carbon: 0, metals: 4, silicates: 9 },
  },
  Sk: {
    category: "Silicaceous",
    description:
      "Transitional S/K type with subdued absorption features. Intermediate composition linking ordinary and carbonaceous chondrite parent bodies.",
    minerals: ["Olivine", "Pyroxene", "Fe-Ni metal", "Organic matrix"],
    resources: { water: 2, carbon: 2, metals: 4, silicates: 7 },
  },
  Sl: {
    category: "Silicaceous",
    description:
      "Transitional S/L type. May contain spinel-bearing or thermally processed silicate assemblages.",
    minerals: ["Pyroxene", "Olivine", "Spinel", "Fe-Ni metal"],
    resources: { water: 1, carbon: 1, metals: 5, silicates: 7 },
  },
  Sq: {
    category: "Silicaceous",
    description:
      "Transitional S/Q type representing moderately space-weathered ordinary chondrite surfaces.",
    minerals: ["Olivine", "Orthopyroxene", "Fe-Ni metal", "Plagioclase", "Troilite"],
    resources: { water: 1, carbon: 0, metals: 5, silicates: 8 },
  },
  Sr: {
    category: "Silicaceous",
    description:
      "Transitional S/R type with enhanced pyroxene. Higher pyroxene-to-olivine ratio than standard S-types.",
    minerals: ["Pyroxene", "Olivine", "Fe-Ni metal", "Plagioclase"],
    resources: { water: 0, carbon: 0, metals: 4, silicates: 9 },
  },
  T: {
    category: "Primitive",
    description:
      "Very low albedo with featureless spectra. Possibly highly altered or thermally metamorphosed carbonaceous material.",
    minerals: ["Troilite", "Altered silicates", "Magnetite", "Carbon", "Metallic iron"],
    resources: { water: 2, carbon: 5, metals: 3, silicates: 3 },
  },
  V: {
    category: "Basaltic",
    description:
      "Basaltic composition linked to 4 Vesta and HED meteorites. Products of igneous differentiation.",
    minerals: ["Clinopyroxene", "Plagioclase feldspar", "Pigeonite", "Chromite"],
    resources: { water: 0, carbon: 0, metals: 3, silicates: 9 },
  },
  X: {
    category: "Mixed/Unknown",
    description:
      "Spectrally degenerate group encompassing E, M, and P types. Composition ranges from enstatite to metallic to organic-rich depending on albedo.",
    minerals: ["Fe-Ni metal", "Enstatite", "Organic compounds", "Troilite"],
    resources: { water: 2, carbon: 3, metals: 6, silicates: 4 },
  },
  Xc: {
    category: "Metallic-carbonaceous",
    description:
      "X-type variant suggesting a mixture of metallic and carbonaceous material. May represent partially differentiated bodies.",
    minerals: ["Fe-Ni metal", "Troilite", "Carbon compounds", "Enstatite"],
    resources: { water: 2, carbon: 4, metals: 7, silicates: 3 },
  },
  Xe: {
    category: "Enstatite",
    description:
      "X-type variant associated with enstatite-rich compositions. High albedo members are aubrite-linked.",
    minerals: ["Enstatite", "Oldhamite", "Fe-Ni metal", "Troilite", "Plagioclase"],
    resources: { water: 0, carbon: 0, metals: 6, silicates: 8 },
  },
  Xk: {
    category: "Metallic",
    description:
      "X-type variant with pyroxene or metal-silicate mixtures. Compositionally intermediate between M and S types.",
    minerals: ["Fe-Ni metal", "Orthopyroxene", "Troilite", "Olivine"],
    resources: { water: 1, carbon: 1, metals: 8, silicates: 5 },
  },
};

/**
 * Look up composition data for a spectral type code.
 * Handles multi-letter codes by trying exact match first,
 * then falling back to the first character.
 */
export function getComposition(spectralType) {
  if (!spectralType) return null;
  const code = spectralType.trim();
  if (SPECTRAL_COMPOSITIONS[code]) return SPECTRAL_COMPOSITIONS[code];
  // Try first character as fallback (e.g., "Cgh" → "C")
  const base = code.charAt(0).toUpperCase();
  return SPECTRAL_COMPOSITIONS[base] || null;
}

export { SPECTRAL_COMPOSITIONS };
