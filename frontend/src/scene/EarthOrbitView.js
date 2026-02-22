import * as THREE from "three";
import { EARTH_SCALE, SAT_TYPE_COLORS, ORBIT_CLASS_COLORS, AGE_COLORS, COUNTRY_COLORS, getCircleTexture } from "./constants.js";

const EARTH_TEXTURE_URL = "https://upload.wikimedia.org/wikipedia/commons/thumb/2/23/Blue_Marble_2002.png/1280px-Blue_Marble_2002.png";

export class EarthOrbitView {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);

    this.satellitePoints = null;
    this.satelliteIds = null;
    this.satelliteNames = null;
    this.satelliteTypes = null;

    // Filtered arrays (compacted to match draw buffer indices)
    this._filteredIds = null;
    this._filteredNames = null;
    this._filteredTypes = null;

    // Highlight state
    this._highlightedIndex = -1;
    this._highlightSprite = null;
    this._selectedSatId = null; // persists across hover changes
    this._filterSet = null; // Set of object IDs to show, or null for all
    this._colorMode = "type";
    this._dirty = true;
    this._lastSatData = null;
    this._referenceTime = null; // epoch time when positions were fetched
    this._lastTime = null; // last update time for incremental rotation

    this._initEarth();
  }

  _initEarth() {
    const earthGeo = new THREE.SphereGeometry(EARTH_SCALE.earthRadius, 64, 64);

    // Load Earth texture
    const loader = new THREE.TextureLoader();
    const earthMat = new THREE.MeshStandardMaterial({
      color: 0x2244aa,
      roughness: 0.8,
      metalness: 0.1,
    });
    this.earthMesh = new THREE.Mesh(earthGeo, earthMat);
    this.earthMesh.userData = { name: "Earth", type: "planet" };
    this.group.add(this.earthMesh);

    // Load texture async
    loader.load(
      EARTH_TEXTURE_URL,
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        earthMat.map = texture;
        earthMat.color.set(0xffffff);
        earthMat.needsUpdate = true;
      },
      undefined,
      () => {
        // Fallback: keep blue color
      }
    );

    // Grid lines on earth (latitude/longitude wireframe)
    const wireGeo = new THREE.SphereGeometry(EARTH_SCALE.earthRadius * 1.001, 24, 18);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x3366aa,
      wireframe: true,
      transparent: true,
      opacity: 0.08,
    });
    const wireframe = new THREE.Mesh(wireGeo, wireMat);
    this.group.add(wireframe);

    // Light for Earth view
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
    dirLight.position.set(50, 30, 50);
    this.group.add(dirLight);
    this.group.add(new THREE.AmbientLight(0x334466, 0.6));

    // Atmosphere glow
    const atmosGeo = new THREE.SphereGeometry(EARTH_SCALE.earthRadius * 1.02, 64, 64);
    const atmosMat = new THREE.MeshBasicMaterial({
      color: 0x4488ff,
      transparent: true,
      opacity: 0.08,
      side: THREE.BackSide,
    });
    this.group.add(new THREE.Mesh(atmosGeo, atmosMat));

    // Orbit altitude rings (LEO, MEO, GEO)
    this._addOrbitRing(EARTH_SCALE.earthRadius + 0.4, 0x335577, "LEO ~400km");
    this._addOrbitRing(EARTH_SCALE.earthRadius + 20.2, 0x335555, "MEO ~20200km");
    this._addOrbitRing(EARTH_SCALE.earthRadius + 35.786, 0x553355, "GEO ~35786km");

    // Create highlight indicator sprite
    this._createHighlightSprite();

    // Create coverage cone (visibility footprint)
    this._createCoverageCone();
  }

  _createHighlightSprite() {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");

    // Draw a ring
    ctx.strokeStyle = "#44aaff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(32, 32, 24, 0, Math.PI * 2);
    ctx.stroke();

    // Draw crosshair
    ctx.strokeStyle = "#44aaff";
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
    this._highlightSprite.scale.set(1.5, 1.5, 1);
    this._highlightSprite.visible = false;
    this.group.add(this._highlightSprite);
  }

  _createCoverageCone() {
    // Selected satellite cone
    this._selectedConeMat = new THREE.MeshBasicMaterial({
      color: 0x44aaff,
      transparent: true,
      opacity: 0.06,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this._selectedCone = new THREE.Mesh(
      new THREE.BufferGeometry(),
      this._selectedConeMat
    );
    this._selectedCone.visible = false;
    this.group.add(this._selectedCone);

    // Hover satellite cone (lighter blue, dimmer)
    this._hoverConeMat = new THREE.MeshBasicMaterial({
      color: 0x88ccff,
      transparent: true,
      opacity: 0.04,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this._hoverCone = new THREE.Mesh(
      new THREE.BufferGeometry(),
      this._hoverConeMat
    );
    this._hoverCone.visible = false;
    this.group.add(this._hoverCone);
  }

  _updateCone(cone, mat, x, y, z, opacityMultiplier = 1.0) {
    const R = EARTH_SCALE.earthRadius;
    const satDist = Math.sqrt(x * x + y * y + z * z);

    if (satDist <= R) {
      cone.visible = false;
      return;
    }

    // Geometric horizon half-angle
    const cosHalf = R / satDist;
    const sinHalf = Math.sqrt(1 - cosHalf * cosHalf);

    // Cone tip at satellite, base tangent to Earth surface
    const baseRadius = R * sinHalf;
    const tangentDist = R * cosHalf;
    const coneHeight = satDist - tangentDist;

    // Rebuild geometry (ConeGeometry: radiusBottom, height, segments, open)
    if (cone.geometry) {
      cone.geometry.dispose();
    }
    cone.geometry = new THREE.ConeGeometry(
      baseRadius, coneHeight, 64, 1, true
    );

    // Dynamic opacity: higher for small cones (LEO), lower for large cones (GEO)
    const altScene = satDist - R;
    const baseOpacity = Math.max(0.05, Math.min(0.15, 0.18 - altScene * 0.003));
    mat.opacity = baseOpacity * opacityMultiplier;

    // Position: center of cone (midpoint between tip and base)
    const dir = new THREE.Vector3(x, y, z).normalize();
    const midDist = tangentDist + coneHeight / 2;
    cone.position.copy(dir.clone().multiplyScalar(midDist));

    // Orient: cone +Y axis should point from Earth toward satellite (along dir)
    const up = new THREE.Vector3(0, 1, 0);
    cone.quaternion.setFromUnitVectors(up, dir);

    cone.visible = true;
  }

  _addOrbitRing(radiusScene, color, label) {
    const ringGeo = new THREE.RingGeometry(radiusScene - 0.02, radiusScene + 0.02, 128);
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.15,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    this.group.add(ring);
  }

  setFilter(idSet) {
    this._filterSet = idSet;
    this._dirty = true;
  }

  highlightSatellite(index) {
    if (index === this._highlightedIndex) return;
    this._highlightedIndex = index;

    if (index < 0 || !this.satellitePoints) {
      this._highlightSprite.visible = false;
      this._hoverCone.visible = false;
      return;
    }

    const positions = this.satellitePoints.geometry.attributes.position.array;
    const x = positions[index * 3];
    const y = positions[index * 3 + 1];
    const z = positions[index * 3 + 2];

    this._highlightSprite.position.set(x, y, z);
    this._highlightSprite.visible = true;

    // Update hover cone (only for satellites, not debris/rocket bodies)
    // Hide hover cone if hovering the same satellite that is selected
    const hoveredId = this._filteredIds ? this._filteredIds[index] : null;
    const satType = this._filteredTypes ? this._filteredTypes[index] : null;
    if (satType === "satellite" && hoveredId !== this._selectedSatId) {
      this._updateCone(this._hoverCone, this._hoverConeMat, x, y, z, 0.6);
    } else {
      this._hoverCone.visible = false;
    }
  }

  setSelectedSatellite(objectId) {
    this._selectedSatId = objectId || null;
    if (objectId && this._filteredIds) {
      const selIdx = this._filteredIds.indexOf(objectId);
      if (selIdx >= 0) {
        const selType = this._filteredTypes ? this._filteredTypes[selIdx] : null;
        if (selType === "satellite") {
          const positions = this.satellitePoints.geometry.attributes.position.array;
          const x = positions[selIdx * 3];
          const y = positions[selIdx * 3 + 1];
          const z = positions[selIdx * 3 + 2];
          this._updateCone(this._selectedCone, this._selectedConeMat, x, y, z, 1.0);
        } else {
          this._selectedCone.visible = false;
        }
        // Also highlight it
        this.highlightById(objectId);
      }
    } else {
      this._selectedCone.visible = false;
    }
  }

  highlightById(objectId) {
    if (!this._filteredIds || !objectId) {
      // No hover target — fall back to selected satellite reticle if one exists
      if (this._selectedSatId) {
        const selIdx = this._filteredIds ? this._filteredIds.indexOf(this._selectedSatId) : -1;
        this.highlightSatellite(selIdx);
      } else {
        this.highlightSatellite(-1);
      }
      return;
    }
    const idx = this._filteredIds.indexOf(objectId);
    this.highlightSatellite(idx);
  }

  _updateConeOnly(index) {
    if (index < 0 || !this.satellitePoints) return;
    const positions = this.satellitePoints.geometry.attributes.position.array;
    const x = positions[index * 3];
    const y = positions[index * 3 + 1];
    const z = positions[index * 3 + 2];
    this._updateCone(this._selectedCone, this._selectedConeMat, x, y, z, 1.0);
  }

  update(time, satData) {
    if (!satData || satData.count === 0) return;

    // Rotate Earth based on sidereal day (23h 56m 4s = 86164s)
    if (this.earthMesh && time) {
      const hours = time.getUTCHours() + time.getUTCMinutes() / 60 + time.getUTCSeconds() / 3600;
      this.earthMesh.rotation.y = (hours / 24) * Math.PI * 2;
    }

    if (!this.satellitePoints) {
      this._initSatellitePoints(satData);
      this._dirty = true;
    }

    if (this._dirty || satData !== this._lastSatData) {
      this._lastSatData = satData;
      this._dirty = false;
      this._referenceTime = satData.time ? new Date(satData.time) : new Date();
      this._lastTime = null;
      this._updatePositions(satData);
    }

    // Propagate satellite positions forward from reference epoch
    if (time && this._referenceTime && this.satellitePoints && satData.mean_motions) {
      this._propagatePositions(time, satData);
    }
  }

  _initSatellitePoints(data) {
    const maxCount = 120000;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(maxCount * 3);
    const colors = new Float32Array(maxCount * 3);
    const sizes = new Float32Array(maxCount);

    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.setAttribute("size", new THREE.BufferAttribute(sizes, 1));

    const mat = new THREE.PointsMaterial({
      size: 0.15,
      map: getCircleTexture(),
      vertexColors: true,
      sizeAttenuation: true,
      transparent: true,
      alphaTest: 0.5,
      opacity: 0.85,
    });

    this.satellitePoints = new THREE.Points(geo, mat);
    this.group.add(this.satellitePoints);
  }

  setColorMode(mode) {
    if (mode !== this._colorMode) {
      this._colorMode = mode;
      this._dirty = true;
    }
  }

  _updatePositions(data) {
    const positions = this.satellitePoints.geometry.attributes.position.array;
    const colors = this.satellitePoints.geometry.attributes.color.array;

    // Keep raw data for reference
    this.satelliteIds = data.ids;
    this.satelliteNames = data.names;
    this.satelliteTypes = data.types;

    const filterSet = this._filterSet;
    const colorMode = this._colorMode || "type";
    const currentYear = new Date().getFullYear();
    const filteredIds = [];
    const filteredNames = [];
    const filteredTypes = [];
    let drawCount = 0;

    for (let i = 0; i < data.count; i++) {
      // Apply search filter
      if (filterSet && !filterSet.has(data.ids[i])) {
        continue;
      }

      // Convert km to scene units (1 unit = 1000 km)
      const sx = data.x[i] * EARTH_SCALE.distanceFactor;
      const sy = data.z[i] * EARTH_SCALE.distanceFactor; // ECI z -> scene y
      const sz = -data.y[i] * EARTH_SCALE.distanceFactor; // ECI y -> scene -z

      positions[drawCount * 3] = sx;
      positions[drawCount * 3 + 1] = sy;
      positions[drawCount * 3 + 2] = sz;

      // Dynamic coloring based on color mode
      let color;
      switch (colorMode) {
        case "orbit_class": {
          const dist = Math.sqrt(data.x[i] ** 2 + data.y[i] ** 2 + data.z[i] ** 2);
          const altKm = dist - 6371;
          if (altKm < 2000) color = ORBIT_CLASS_COLORS.LEO;
          else if (altKm < 35000) color = ORBIT_CLASS_COLORS.MEO;
          else if (altKm < 36500) color = ORBIT_CLASS_COLORS.GEO;
          else color = ORBIT_CLASS_COLORS.HEO;
          break;
        }
        case "age": {
          const year = data.launch_years ? data.launch_years[i] : 0;
          if (!year) color = AGE_COLORS.unknown;
          else if (currentYear - year < 2) color = AGE_COLORS.recent;
          else if (currentYear - year < 10) color = AGE_COLORS.modern;
          else if (currentYear - year < 30) color = AGE_COLORS.older;
          else color = AGE_COLORS.legacy;
          break;
        }
        case "country": {
          const country = data.countries ? data.countries[i] : "";
          if (!country) color = COUNTRY_COLORS.unknown;
          else color = COUNTRY_COLORS[country] || COUNTRY_COLORS.other;
          break;
        }
        default: // "type"
          color = SAT_TYPE_COLORS[data.types[i]] || SAT_TYPE_COLORS.unknown;
      }

      colors[drawCount * 3] = color[0];
      colors[drawCount * 3 + 1] = color[1];
      colors[drawCount * 3 + 2] = color[2];

      filteredIds.push(data.ids[i]);
      filteredNames.push(data.names[i]);
      filteredTypes.push(data.types[i]);
      drawCount++;
    }

    this._filteredIds = filteredIds;
    this._filteredNames = filteredNames;
    this._filteredTypes = filteredTypes;

    this.satellitePoints.geometry.setDrawRange(0, drawCount);
    this.satellitePoints.geometry.attributes.position.needsUpdate = true;
    this.satellitePoints.geometry.attributes.color.needsUpdate = true;

    // Re-sync highlight sprite to selected satellite's new buffer index
    if (this._selectedSatId) {
      const newIdx = filteredIds.indexOf(this._selectedSatId);
      this._highlightedIndex = -1; // force update
      this.highlightSatellite(newIdx);
    }
  }

  _propagatePositions(time, data) {
    // Approximate satellite motion by rotating each position vector
    // around its orbital plane normal based on mean_motion (rev/day)
    const dtDays = (time.getTime() - this._referenceTime.getTime()) / 86400000;
    if (Math.abs(dtDays) < 0.00001) return; // no meaningful change

    const positions = this.satellitePoints.geometry.attributes.position.array;
    const drawCount = this.satellitePoints.geometry.drawRange.count;
    const TWO_PI = Math.PI * 2;
    const distFactor = EARTH_SCALE.distanceFactor;

    // For each visible satellite, rotate its reference position
    // We use the filteredIds to map back to original indices
    const filterSet = this._filterSet;
    let drawIdx = 0;

    for (let i = 0; i < data.count && drawIdx < drawCount; i++) {
      if (filterSet && !filterSet.has(data.ids[i])) continue;

      const mm = data.mean_motions[i]; // rev/day
      if (!mm || mm <= 0) { drawIdx++; continue; }

      // Original ECI position (km)
      const ox = data.x[i];
      const oy = data.y[i];
      const oz = data.z[i];

      // Angle to rotate (radians) = mean_motion * dt * 2π
      const angle = mm * dtDays * TWO_PI;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      // Rotate in the ECI x-y plane (approximate for near-circular orbits)
      // For inclined orbits, the actual rotation is around the angular momentum vector,
      // but rotating in the orbital plane gives a reasonable visual approximation
      const rx = ox * cosA - oy * sinA;
      const ry = ox * sinA + oy * cosA;
      const rz = oz; // z-component stays same for this approximation

      // Convert to scene coords (ECI -> Three.js)
      positions[drawIdx * 3]     = rx * distFactor;
      positions[drawIdx * 3 + 1] = rz * distFactor;  // ECI z -> scene y
      positions[drawIdx * 3 + 2] = -ry * distFactor;  // ECI y -> scene -z

      drawIdx++;
    }

    this.satellitePoints.geometry.attributes.position.needsUpdate = true;

    // Update highlight sprite position
    if (this._highlightedIndex >= 0) {
      const idx = this._highlightedIndex;
      const x = positions[idx * 3];
      const y = positions[idx * 3 + 1];
      const z = positions[idx * 3 + 2];
      this._highlightSprite.position.set(x, y, z);

      // Update hover cone if visible
      if (this._hoverCone.visible) {
        const satType = this._filteredTypes ? this._filteredTypes[idx] : null;
        if (satType === "satellite") {
          this._updateCone(this._hoverCone, this._hoverConeMat, x, y, z, 0.6);
        }
      }
    }

    // Update selected cone if visible
    if (this._selectedCone.visible && this._selectedSatId && this._filteredIds) {
      const selIdx = this._filteredIds.indexOf(this._selectedSatId);
      if (selIdx >= 0) {
        const sx = positions[selIdx * 3];
        const sy = positions[selIdx * 3 + 1];
        const sz = positions[selIdx * 3 + 2];
        this._updateCone(this._selectedCone, this._selectedConeMat, sx, sy, sz, 1.0);
      }
    }
  }

  show() {
    this.group.visible = true;
  }

  hide() {
    this.group.visible = false;
  }

  getObjectPosition(objectId) {
    if (!this._filteredIds || !this.satellitePoints) return null;
    const idx = this._filteredIds.indexOf(objectId);
    if (idx < 0) return null;
    const positions = this.satellitePoints.geometry.attributes.position.array;
    return new THREE.Vector3(
      positions[idx * 3],
      positions[idx * 3 + 1],
      positions[idx * 3 + 2]
    );
  }

  getEarthMesh() {
    return this.earthMesh;
  }

  getSatelliteIdAtIndex(index) {
    return this._filteredIds ? this._filteredIds[index] : null;
  }

  getSatelliteNameAtIndex(index) {
    return this._filteredNames ? this._filteredNames[index] : null;
  }

  getSatelliteTypeAtIndex(index) {
    return this._filteredTypes ? this._filteredTypes[index] : null;
  }

  dispose() {
    // Dispose all children geometries and materials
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
