import * as THREE from "three";
import { SOLAR_SCALE, PLANET_CONFIG, DEG2RAD, GAUSS_K, J2000_JD, AU_KM, getCircleTexture } from "./constants.js";

export class SolarSystemView {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);

    this.planetMeshes = {};
    this.orbitLines = {};
    this.labels = {};
    this.planetLabels = {};
    this.asteroidPoints = null;
    this.asteroidData = null;
    this.sunLight = null;

    // Highlight sprite for hovered objects
    this._highlightSprite = null;
    this._highlightedName = null;
    this._filterSet = null;

    this._initPlanets();
    this._createOrbitRings();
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
      mesh.userData = { name, type: "planet" };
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
      size: 0.015,
      map: getCircleTexture(),
      vertexColors: true,
      transparent: true,
      alphaTest: 0.5,
      opacity: 0.6,
      sizeAttenuation: true,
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
        colors[j * 3] = 0.53;
        colors[j * 3 + 1] = 0.53;
        colors[j * 3 + 2] = 0.6;
      } else {
        colors[j * 3] = 0.15;
        colors[j * 3 + 1] = 0.15;
        colors[j * 3 + 2] = 0.2;
      }
    }

    this.asteroidPoints.geometry.attributes.position.needsUpdate = true;
    this.asteroidPoints.geometry.attributes.color.needsUpdate = true;
  }

  update(time, planetData, asteroidElements) {
    this.updatePlanetPositions(planetData);

    if (asteroidElements && !this.asteroidData) {
      this._initAsteroids(asteroidElements);
    }

    if (this.asteroidData && time) {
      this._propagateAsteroids(time);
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
}

function dateToJD(date) {
  if (!date) return J2000_JD;
  const ms = date.getTime();
  return ms / 86400000 + 2440587.5;
}
