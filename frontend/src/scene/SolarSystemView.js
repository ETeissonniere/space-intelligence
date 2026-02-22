import * as THREE from "three";
import { SOLAR_SCALE, PLANET_CONFIG, DEG2RAD, GAUSS_K, J2000_JD, AU_KM, getCircleTexture, getDiamondTexture, SOLAR_TYPE_COLORS, SOLAR_ORBIT_COLORS, SOLAR_COMP_COLORS, COMP_CATEGORY_MAP } from "./constants.js";
import { getComposition } from "../data/spectralTypes.js";

// J2000 mean orbital elements for planets (a in AU, angles in degrees, M0 at J2000)
const PLANET_ORBITS = {
  Mercury:  { a: 0.387, e: 0.2056, i: 7.00,  omega: 29.12, Omega: 48.33,  M0: 174.80, n: 4.09233445 },
  Venus:    { a: 0.723, e: 0.0068, i: 3.39,  omega: 55.19, Omega: 76.68,  M0: 50.42,  n: 1.60213049 },
  Earth:    { a: 1.000, e: 0.0167, i: 0.00,  omega: 114.21, Omega: -11.26, M0: 357.52, n: 0.98560028 },
  Mars:     { a: 1.524, e: 0.0934, i: 1.85,  omega: 286.50, Omega: 49.56,  M0: 19.37,  n: 0.52402068 },
  Jupiter:  { a: 5.203, e: 0.0489, i: 1.30,  omega: 275.07, Omega: 100.46, M0: 20.02,  n: 0.08308529 },
  Saturn:   { a: 9.537, e: 0.0565, i: 2.49,  omega: 336.01, Omega: 113.66, M0: 317.02, n: 0.03349791 },
  Uranus:   { a: 19.19, e: 0.0463, i: 0.77,  omega: 96.54,  Omega: 74.01,  M0: 141.05, n: 0.01176904 },
  Neptune:  { a: 30.07, e: 0.0095, i: 1.77,  omega: 265.65, Omega: 131.78, M0: 256.23, n: 0.00601190 },
  Pluto:    { a: 39.48, e: 0.2488, i: 17.16, omega: 113.76, Omega: 110.30, M0: 14.53,  n: 0.00397422 },
};

// Moon orbital data: radius in AU (visual, exaggerated for visibility), period in days
// Radius is exaggerated so moons are visible at solar system scale
const MOON_ORBITS = {
  Moon:      { parent: "Earth",   r: 0.04,  period: 27.32,  incl: 5.14 },
  Phobos:    { parent: "Mars",    r: 0.02,  period: 0.32,   incl: 1.08 },
  Deimos:    { parent: "Mars",    r: 0.03,  period: 1.26,   incl: 1.79 },
  Io:        { parent: "Jupiter", r: 0.06,  period: 1.77,   incl: 0.04 },
  Europa:    { parent: "Jupiter", r: 0.08,  period: 3.55,   incl: 0.47 },
  Ganymede:  { parent: "Jupiter", r: 0.10,  period: 7.15,   incl: 0.18 },
  Callisto:  { parent: "Jupiter", r: 0.13,  period: 16.69,  incl: 0.19 },
  Mimas:     { parent: "Saturn",  r: 0.05,  period: 0.94,   incl: 1.57 },
  Enceladus: { parent: "Saturn",  r: 0.06,  period: 1.37,   incl: 0.02 },
  Tethys:    { parent: "Saturn",  r: 0.07,  period: 1.89,   incl: 1.09 },
  Dione:     { parent: "Saturn",  r: 0.08,  period: 2.74,   incl: 0.02 },
  Rhea:      { parent: "Saturn",  r: 0.10,  period: 4.52,   incl: 0.35 },
  Titan:     { parent: "Saturn",  r: 0.14,  period: 15.95,  incl: 0.33 },
  Iapetus:   { parent: "Saturn",  r: 0.18,  period: 79.32,  incl: 7.49 },
  Ariel:     { parent: "Uranus",  r: 0.05,  period: 2.52,   incl: 0.04 },
  Umbriel:   { parent: "Uranus",  r: 0.06,  period: 4.14,   incl: 0.13 },
  Titania:   { parent: "Uranus",  r: 0.08,  period: 8.71,   incl: 0.08 },
  Oberon:    { parent: "Uranus",  r: 0.10,  period: 13.46,  incl: 0.07 },
  Miranda:   { parent: "Uranus",  r: 0.03,  period: 1.41,   incl: 4.34 },
  Triton:    { parent: "Neptune", r: 0.06,  period: 5.88,   incl: 156.9 },
  Charon:    { parent: "Pluto",   r: 0.03,  period: 6.39,   incl: 0.08 },
};

export class SolarSystemView {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this._scene = scene;

    this.planetMeshes = {};
    this.orbitLines = {};
    this.labels = {};
    this.planetLabels = {};
    this.asteroidPoints = null;
    this.asteroidData = null;
    this.sunLight = null;

    // Probe sprites (individual sprites, not point cloud)
    this.probeSprites = new Map(); // id -> sprite
    this.probeLabels = new Map(); // id -> label sprite
    this.probeData = null;
    this._probeGroup = new THREE.Group();

    // Highlight sprite for hovered objects
    this._highlightSprite = null;
    this._highlightedName = null;
    this._filterSet = null;
    this._colorMode = "type";

    this._initPlanets();
    this._createOrbitRings();
    this._createReferenceRings();
    this._createHighlightSprite();
  }

  _initPlanets() {
    // Sun + point light
    const sunCfg = PLANET_CONFIG.Sun;
    const sunGeo = new THREE.SphereGeometry(sunCfg.radius, 32, 32);
    const sunMat = new THREE.MeshBasicMaterial({ color: sunCfg.color });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.userData = { name: "Sun", type: "star" };
    this.planetMeshes["Sun"] = sunMesh;
    this.group.add(sunMesh);

    // Sun glow
    const glowGeo = new THREE.SphereGeometry(sunCfg.radius * 1.5, 32, 32);
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xffaa00,
      transparent: true,
      opacity: 0.15,
    });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    sunMesh.add(glow);

    this.sunLight = new THREE.PointLight(0xffffff, 2, 200);
    this.group.add(this.sunLight);

    // Main planets to show labels for
    const labeledPlanets = new Set([
      "Mercury", "Venus", "Earth", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"
    ]);

    // Create mesh for each planet/moon
    for (const [name, cfg] of Object.entries(PLANET_CONFIG)) {
      if (name === "Sun") continue;
      const geo = new THREE.SphereGeometry(cfg.radius, 24, 24);
      const mat = new THREE.MeshStandardMaterial({
        color: cfg.color,
        roughness: 0.8,
        metalness: 0.1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const bodyType = MOON_ORBITS[name] ? "moon" : "planet";
      mesh.userData = { name, type: bodyType };
      this.planetMeshes[name] = mesh;
      this.group.add(mesh);

      // Saturn rings
      if (cfg.rings) {
        const ringGeo = new THREE.RingGeometry(cfg.radius * 1.4, cfg.radius * 2.4, 64);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xccbb88,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.5,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = -Math.PI * 0.4;
        mesh.add(ring);
      }

      // Label sprite for main planets
      if (labeledPlanets.has(name)) {
        const label = this._createLabelSprite(name, cfg.color);
        label.position.set(0, cfg.radius * 3 + 0.015, 0);
        mesh.add(label);
        this.planetLabels[name] = label;
      }
    }
  }

  _createOrbitRings() {
    // Semi-major axes in AU for main planets
    const orbits = [
      { name: "Mercury", a: 0.387, color: 0x666666 },
      { name: "Venus",   a: 0.723, color: 0x777755 },
      { name: "Earth",   a: 1.000, color: 0x335588 },
      { name: "Mars",    a: 1.524, color: 0x664433 },
      { name: "Jupiter", a: 5.203, color: 0x665544 },
      { name: "Saturn",  a: 9.537, color: 0x666655 },
      { name: "Uranus",  a: 19.19, color: 0x446666 },
      { name: "Neptune", a: 30.07, color: 0x334466 },
    ];

    for (const orbit of orbits) {
      const segments = 128;
      const points = [];
      for (let i = 0; i <= segments; i++) {
        const angle = (i / segments) * Math.PI * 2;
        points.push(new THREE.Vector3(
          Math.cos(angle) * orbit.a,
          0,
          Math.sin(angle) * orbit.a
        ));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      const mat = new THREE.LineBasicMaterial({
        color: orbit.color,
        transparent: true,
        opacity: 0.2,
      });
      const line = new THREE.Line(geo, mat);
      this.group.add(line);
    }
  }

  _createReferenceRings() {
    // Reference rings at 50 AU and 100 AU for deep space scale
    const refs = [
      { a: 50, opacity: 0.08 },
      { a: 100, opacity: 0.05 },
    ];
    for (const ref of refs) {
      const segments = 128;
      const points = [];
      for (let i = 0; i <= segments; i++) {
        const angle = (i / segments) * Math.PI * 2;
        points.push(new THREE.Vector3(
          Math.cos(angle) * ref.a,
          0,
          Math.sin(angle) * ref.a
        ));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      const mat = new THREE.LineBasicMaterial({
        color: 0x445566,
        transparent: true,
        opacity: ref.opacity,
      });
      const line = new THREE.Line(geo, mat);
      this.group.add(line);
    }
  }

  _initProbes(probeData) {
    // Clear existing probes
    for (const sprite of this.probeSprites.values()) {
      this._probeGroup.remove(sprite);
      sprite.material.dispose();
    }
    for (const label of this.probeLabels.values()) {
      this._probeGroup.remove(label);
      label.material.dispose();
    }
    this.probeSprites.clear();
    this.probeLabels.clear();

    if (!this._probeGroup.parent) {
      this.group.add(this._probeGroup);
    }

    this.probeData = probeData;
    const texture = getDiamondTexture();

    for (const probe of probeData.probes) {
      // Diamond sprite with constant screen size
      const mat = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        opacity: 0.9,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(0.08, 0.08, 1);
      sprite.renderOrder = 50;
      sprite.userData = { id: probe.id, name: probe.name, type: "probe", jpl_id: probe.jpl_id };

      // Position from heliocentric km to scene AU
      const x = probe.x * SOLAR_SCALE.distanceFactor;
      const y = probe.z * SOLAR_SCALE.distanceFactor;
      const z = -probe.y * SOLAR_SCALE.distanceFactor;
      sprite.position.set(x, y, z);

      this._probeGroup.add(sprite);
      this.probeSprites.set(probe.id, sprite);

      // Label (initially hidden, shown on hover)
      const label = this._createLabelSprite(probe.name, 0x55ff88);
      label.position.set(0, 0.06, 0);
      label.visible = false;
      sprite.add(label);
      this.probeLabels.set(probe.id, label);
    }
  }

  _updateProbes(probeData) {
    if (!probeData || !probeData.probes) return;

    // Re-init if count changed
    if (!this.probeData || this.probeData.probes.length !== probeData.probes.length) {
      this._initProbes(probeData);
      return;
    }

    this.probeData = probeData;
    for (const probe of probeData.probes) {
      const sprite = this.probeSprites.get(probe.id);
      if (!sprite) continue;
      const x = probe.x * SOLAR_SCALE.distanceFactor;
      const y = probe.z * SOLAR_SCALE.distanceFactor;
      const z = -probe.y * SOLAR_SCALE.distanceFactor;
      sprite.position.set(x, y, z);

      // Apply filter visibility
      const visible = !this._filterSet || this._filterSet.has(probe.id);
      sprite.visible = visible;
    }
  }

  highlightProbeById(objectId) {
    if (!objectId) {
      // Hide all probe labels
      for (const label of this.probeLabels.values()) {
        label.visible = false;
      }
      this._highlightSprite.visible = false;
      this._highlightedName = null;
      return;
    }

    const sprite = this.probeSprites.get(objectId);
    if (sprite) {
      // Show label for this probe
      for (const [id, label] of this.probeLabels) {
        label.visible = id === objectId;
      }
      this._highlightSprite.position.copy(sprite.position);
      this._highlightSprite.scale.set(0.3, 0.3, 1);
      this._highlightSprite.visible = true;
      this._highlightedName = "probe_" + objectId;
    }
  }

  getObjectPosition(objectId, objectType) {
    if (objectType === "probe") {
      const sprite = this.probeSprites.get(objectId);
      if (sprite) return sprite.position.clone();
    } else if (objectType === "planet" || objectType === "star" || objectType === "moon" || objectType === "dwarf_planet") {
      // Try to find by name in planetMeshes
      for (const [name, mesh] of Object.entries(this.planetMeshes)) {
        if (mesh.userData?.id === objectId) return mesh.position.clone();
      }
    }
    return null;
  }

  getProbeSprites() {
    return Array.from(this.probeSprites.values());
  }

  getProbeIdFromSprite(sprite) {
    return sprite.userData?.id || null;
  }

  getProbeNameFromSprite(sprite) {
    return sprite.userData?.name || null;
  }

  _createLabelSprite(text, color) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");

    ctx.font = "bold 28px Inter, -apple-system, sans-serif";
    ctx.fillStyle = "#" + new THREE.Color(color).getHexString();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 32);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    const mat = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      opacity: 0.85,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(0.12, 0.03, 1);
    sprite.renderOrder = 100;
    return sprite;
  }

  _createHighlightSprite() {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");

    ctx.strokeStyle = "#44aaff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(32, 32, 24, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(32, 4);
    ctx.lineTo(32, 18);
    ctx.moveTo(32, 46);
    ctx.lineTo(32, 60);
    ctx.moveTo(4, 32);
    ctx.lineTo(18, 32);
    ctx.moveTo(46, 32);
    ctx.lineTo(60, 32);
    ctx.stroke();

    const texture = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
    });
    this._highlightSprite = new THREE.Sprite(mat);
    this._highlightSprite.scale.set(0.15, 0.15, 1);
    this._highlightSprite.visible = false;
    this.group.add(this._highlightSprite);
  }

  highlightPlanet(name) {
    if (name === this._highlightedName) return;
    this._highlightedName = name;

    if (!name) {
      this._highlightSprite.visible = false;
      return;
    }

    const mesh = this.planetMeshes[name];
    if (mesh) {
      const cfg = PLANET_CONFIG[name];
      const scale = cfg ? cfg.radius * 4 : 0.06;
      this._highlightSprite.scale.set(scale, scale, 1);
      this._highlightSprite.position.copy(mesh.position);
      this._highlightSprite.visible = true;
    }
  }

  highlightAsteroidById(objectId) {
    if (!this.asteroidData || !objectId) {
      this._highlightSprite.visible = false;
      this._highlightedName = null;
      return;
    }
    const idx = this.asteroidData.ids.indexOf(objectId);
    if (idx >= 0 && this.asteroidPoints) {
      const positions = this.asteroidPoints.geometry.attributes.position.array;
      this._highlightSprite.position.set(
        positions[idx * 3],
        positions[idx * 3 + 1],
        positions[idx * 3 + 2]
      );
      this._highlightSprite.scale.set(0.12, 0.12, 1);
      this._highlightSprite.visible = true;
      this._highlightedName = "asteroid_" + objectId;
    }
  }

  setFilter(idSet) {
    this._filterSet = idSet;
  }

  setColorMode(mode) {
    this._colorMode = mode;
  }

  updatePlanetPositions(planetData) {
    if (!planetData || !planetData.bodies) return;

    for (const body of planetData.bodies) {
      const mesh = this.planetMeshes[body.name];
      if (!mesh) continue;

      // Convert km to scene units (AU)
      const x = body.x * SOLAR_SCALE.distanceFactor;
      const y = body.z * SOLAR_SCALE.distanceFactor; // z->y (ecliptic to scene Y-up)
      const z = -body.y * SOLAR_SCALE.distanceFactor; // y->-z
      mesh.position.set(x, y, z);
    }
  }

  _initAsteroids(elements) {
    if (this.asteroidPoints) {
      this.group.remove(this.asteroidPoints);
      this.asteroidPoints.geometry.dispose();
      this.asteroidPoints.material.dispose();
    }

    this.asteroidData = elements;
    const count = elements.count;

    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.035,
      sizeAttenuation: true,
      map: getCircleTexture(),
      vertexColors: true,
      transparent: true,
      alphaTest: 0.5,
      opacity: 0.6,
    });

    this.asteroidPoints = new THREE.Points(geo, mat);
    this.group.add(this.asteroidPoints);
  }

  _propagateAsteroids(time) {
    if (!this.asteroidPoints || !this.asteroidData) return;

    const T = dateToJD(time);
    const data = this.asteroidData;
    const positions = this.asteroidPoints.geometry.attributes.position.array;
    const colors = this.asteroidPoints.geometry.attributes.color.array;
    const filterSet = this._filterSet;

    for (let j = 0; j < data.count; j++) {
      const visible = !filterSet || filterSet.has(data.ids[j]);

      const a = data.a[j];
      const e = data.e[j];
      const inc = data.i[j] * DEG2RAD;
      const omega = data.omega[j] * DEG2RAD;
      const Omega = data.Omega[j] * DEG2RAD;
      const M0 = data.M0[j] * DEG2RAD;
      const epochJD = data.epoch[j];

      if (!a || a <= 0 || e >= 1 || e < 0) {
        positions[j * 3] = 0;
        positions[j * 3 + 1] = 0;
        positions[j * 3 + 2] = 0;
        colors[j * 3] = 0;
        colors[j * 3 + 1] = 0;
        colors[j * 3 + 2] = 0;
        continue;
      }

      const n = GAUSS_K / (a * Math.sqrt(a));
      const dt = T - epochJD;
      let M = (M0 + n * dt) % (2 * Math.PI);
      if (M < 0) M += 2 * Math.PI;

      let E = M;
      for (let k = 0; k < 8; k++) {
        E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
      }

      const cosE = Math.cos(E);
      const sinE = Math.sin(E);
      const nu = Math.atan2(Math.sqrt(1 - e * e) * sinE, cosE - e);
      const r = a * (1 - e * cosE);
      const xOrb = r * Math.cos(nu);
      const yOrb = r * Math.sin(nu);

      const cosO = Math.cos(Omega);
      const sinO = Math.sin(Omega);
      const cosW = Math.cos(omega);
      const sinW = Math.sin(omega);
      const cosI = Math.cos(inc);
      const sinI = Math.sin(inc);

      const px = (cosO * cosW - sinO * sinW * cosI) * xOrb + (-cosO * sinW - sinO * cosW * cosI) * yOrb;
      const py = (sinO * cosW + cosO * sinW * cosI) * xOrb + (-sinO * sinW + cosO * cosW * cosI) * yOrb;
      const pz = (sinW * sinI) * xOrb + (cosW * sinI) * yOrb;

      positions[j * 3] = px;
      positions[j * 3 + 1] = pz;
      positions[j * 3 + 2] = -py;

      if (visible) {
        let color;
        const colorMode = this._colorMode || "type";
        switch (colorMode) {
          case "orbit_zone": {
            if (a < 1.3) color = SOLAR_ORBIT_COLORS.nea;
            else if (a < 2.5) color = SOLAR_ORBIT_COLORS.inner;
            else if (a < 3.3) color = SOLAR_ORBIT_COLORS.main;
            else if (a < 5.2) color = SOLAR_ORBIT_COLORS.outer;
            else color = SOLAR_ORBIT_COLORS.trojan;
            break;
          }
          case "composition": {
            const spec = data.spectral_types && data.spectral_types[j];
            if (spec) {
              const comp = getComposition(spec);
              const catKey = comp ? (COMP_CATEGORY_MAP[comp.category] || "unknown") : "unknown";
              color = SOLAR_COMP_COLORS[catKey] || SOLAR_COMP_COLORS.unknown;
            } else {
              color = SOLAR_COMP_COLORS.unknown;
            }
            break;
          }
          default: { // "type"
            if (data.hazardous && data.hazardous[j]) color = SOLAR_TYPE_COLORS.hazardous;
            else if (data.types && data.types[j] === "comet") color = SOLAR_TYPE_COLORS.comet;
            else color = SOLAR_TYPE_COLORS.asteroid;
          }
        }
        colors[j * 3] = color[0];
        colors[j * 3 + 1] = color[1];
        colors[j * 3 + 2] = color[2];
      } else {
        colors[j * 3] = 0;
        colors[j * 3 + 1] = 0;
        colors[j * 3 + 2] = 0;
      }
    }

    this.asteroidPoints.geometry.attributes.position.needsUpdate = true;
    this.asteroidPoints.geometry.attributes.color.needsUpdate = true;
  }

  update(time, planetData, asteroidElements, probePositions) {
    // Use client-side Keplerian propagation for planets if we have time
    if (time) {
      this._propagatePlanets(time);
    } else {
      this.updatePlanetPositions(planetData);
    }

    if (asteroidElements && !this.asteroidData) {
      this._initAsteroids(asteroidElements);
    }

    if (this.asteroidData && time) {
      this._propagateAsteroids(time);
    }

    // Update probes (server-side positions, no client propagation)
    if (probePositions) {
      this._updateProbes(probePositions);
    }
  }

  _propagatePlanets(time) {
    const T = dateToJD(time);

    for (const [name, orb] of Object.entries(PLANET_ORBITS)) {
      const mesh = this.planetMeshes[name];
      if (!mesh) continue;

      // Days since J2000
      const dt = T - J2000_JD;

      // Mean anomaly (degrees -> radians)
      let M = ((orb.M0 + orb.n * dt) % 360) * DEG2RAD;
      if (M < 0) M += Math.PI * 2;

      // Solve Kepler equation (Newton-Raphson)
      let E = M;
      for (let iter = 0; iter < 10; iter++) {
        const dE = (E - orb.e * Math.sin(E) - M) / (1 - orb.e * Math.cos(E));
        E -= dE;
        if (Math.abs(dE) < 1e-8) break;
      }

      // True anomaly
      const nu = 2 * Math.atan2(
        Math.sqrt(1 + orb.e) * Math.sin(E / 2),
        Math.sqrt(1 - orb.e) * Math.cos(E / 2)
      );

      // Distance from Sun
      const r = orb.a * (1 - orb.e * Math.cos(E));

      // Position in orbital plane
      const xOrb = r * Math.cos(nu);
      const yOrb = r * Math.sin(nu);

      // Rotate to heliocentric ecliptic
      const cosO = Math.cos(orb.Omega * DEG2RAD);
      const sinO = Math.sin(orb.Omega * DEG2RAD);
      const cosI = Math.cos(orb.i * DEG2RAD);
      const sinI = Math.sin(orb.i * DEG2RAD);
      const cosW = Math.cos(orb.omega * DEG2RAD);
      const sinW = Math.sin(orb.omega * DEG2RAD);

      const x = (cosO * cosW - sinO * sinW * cosI) * xOrb +
                (-cosO * sinW - sinO * cosW * cosI) * yOrb;
      const y = (sinO * cosW + cosO * sinW * cosI) * xOrb +
                (-sinO * sinW + cosO * cosW * cosI) * yOrb;
      const z = (sinW * sinI) * xOrb + (cosW * sinI) * yOrb;

      // x,y are ecliptic plane, z is ecliptic normal
      // Scene: x=ecliptic x, y=ecliptic z (up), z=-ecliptic y
      mesh.position.set(x, z, -y);
    }

    // Sun stays at origin
    if (this.planetMeshes.Sun) {
      this.planetMeshes.Sun.position.set(0, 0, 0);
    }

    // Propagate moons around their parent planets
    const dt = T - J2000_JD;
    for (const [name, orb] of Object.entries(MOON_ORBITS)) {
      const mesh = this.planetMeshes[name];
      const parentMesh = this.planetMeshes[orb.parent];
      if (!mesh || !parentMesh) continue;

      const angle = ((dt / orb.period) * Math.PI * 2) % (Math.PI * 2);
      const inclRad = orb.incl * DEG2RAD;
      const x = Math.cos(angle) * orb.r;
      const y = Math.sin(angle) * Math.sin(inclRad) * orb.r;
      const z = Math.sin(angle) * Math.cos(inclRad) * orb.r;

      mesh.position.set(
        parentMesh.position.x + x,
        parentMesh.position.y + y,
        parentMesh.position.z + z
      );
    }
  }

  show() {
    this.group.visible = true;
  }

  hide() {
    this.group.visible = false;
  }

  getPlanetMeshes() {
    return Object.values(this.planetMeshes);
  }

  getAsteroidIdAtIndex(index) {
    return this.asteroidData ? this.asteroidData.ids[index] : null;
  }

  getAsteroidNameAtIndex(index) {
    return this.asteroidData ? this.asteroidData.names[index] : null;
  }

  getAsteroidTypeAtIndex(index) {
    return this.asteroidData && this.asteroidData.types ? this.asteroidData.types[index] : "asteroid";
  }

  dispose() {
    // Dispose probe sprites and labels
    for (const sprite of this.probeSprites.values()) {
      sprite.material.dispose();
    }
    for (const label of this.probeLabels.values()) {
      if (label.material.map) label.material.map.dispose();
      label.material.dispose();
    }

    // Dispose all children geometries and materials (planets, orbits, asteroids, etc.)
    this.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (obj.material.map) obj.material.map.dispose();
        obj.material.dispose();
      }
    });
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}

function dateToJD(date) {
  if (!date) return J2000_JD;
  const ms = date.getTime();
  return ms / 86400000 + 2440587.5;
}
