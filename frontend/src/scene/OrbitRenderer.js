import * as THREE from "three";
import { EARTH_SCALE, SOLAR_SCALE, AU_KM, DEG2RAD } from "./constants.js";

// Orbit line colors by object type
const ORBIT_COLORS = {
  satellite:   { selected: 0x33dd66, hover: 0x66ee88 },
  debris:      { selected: 0xff4444, hover: 0xff7777 },
  rocket_body: { selected: 0xddcc33, hover: 0xeedd66 },
  asteroid:    { selected: 0xccbb77, hover: 0xddcc99 },
  comet:       { selected: 0x55dddd, hover: 0x88eeee },
  planet:      { selected: 0x4499ff, hover: 0x77bbff },
  probe:       { selected: 0x55ff88, hover: 0x88ffaa },
  default:     { selected: 0x44aaff, hover: 0x88ccff },
};

/**
 * Renders orbit lines for selected/hovered objects.
 * Supports both ECI satellite trajectories and Keplerian orbits.
 */
export class OrbitRenderer {
  constructor(scene) {
    this.scene = scene;

    // Selected orbit (solid bright line)
    this.selectedLine = null;
    this.selectedId = null;

    // Hover orbit (dimmer dashed line)
    this.hoverLine = null;
    this.hoverId = null;
  }

  _getColor(objectType, isHover) {
    const colors = ORBIT_COLORS[objectType] || ORBIT_COLORS.default;
    return isHover ? colors.hover : colors.selected;
  }

  /**
   * Show orbit for selected satellite from ECI trajectory data.
   */
  setSelectedOrbit(trajectory, objectId, viewMode, objectType) {
    this._removeLine("selected");
    this.selectedId = objectId;

    if (!trajectory || trajectory.count === 0) return;

    const color = this._getColor(objectType, false);
    const line = this._createOrbitLine(trajectory, viewMode, {
      color,
      opacity: 0.7,
      linewidth: 2,
    });
    if (line) {
      this.selectedLine = line;
      this.scene.add(line);
    }
  }

  /**
   * Show Keplerian orbit ellipse for selected asteroid/comet.
   */
  setSelectedKeplerianOrbit(elements, viewMode, objectType) {
    this._removeLine("selected");
    this.selectedId = elements?.object_id;

    if (!elements) return;

    const color = this._getColor(objectType || "planet", false);
    const line = this._createKeplerianLine(elements, viewMode, {
      color,
      opacity: 0.7,
    });
    if (line) {
      this.selectedLine = line;
      this.scene.add(line);
    }
  }

  /**
   * Show orbit for hovered satellite from ECI trajectory data.
   */
  setHoverOrbit(trajectory, objectId, viewMode, objectType) {
    this._removeLine("hover");
    this.hoverId = objectId;

    if (!trajectory || trajectory.count === 0) return;

    const color = this._getColor(objectType, true);
    const line = this._createOrbitLine(trajectory, viewMode, {
      color,
      opacity: 0.35,
      linewidth: 1,
    });
    if (line) {
      this.hoverLine = line;
      this.scene.add(line);
    }
  }

  setHoverKeplerianOrbit(elements, viewMode, objectType) {
    this._removeLine("hover");
    this.hoverId = elements?.object_id;

    if (!elements) return;

    const color = this._getColor(objectType || "asteroid", true);
    const line = this._createKeplerianLine(elements, viewMode, {
      color,
      opacity: 0.35,
    });
    if (line) {
      this.hoverLine = line;
      this.scene.add(line);
    }
  }

  /**
   * Show ephemeris path for selected probe (heliocentric, open path - not closed).
   */
  setSelectedEphemerisPath(trajectory, objectId) {
    this._removeLine("selected");
    this.selectedId = objectId;

    if (!trajectory || trajectory.count === 0) return;

    const color = this._getColor("probe", false);
    const line = this._createEphemerisPathLine(trajectory, {
      color,
      opacity: 0.5,
    });
    if (line) {
      this.selectedLine = line;
      this.scene.add(line);
    }
  }

  /**
   * Show ephemeris path for hovered probe.
   */
  setHoverEphemerisPath(trajectory, objectId) {
    this._removeLine("hover");
    this.hoverId = objectId;

    if (!trajectory || trajectory.count === 0) return;

    const color = this._getColor("probe", true);
    const line = this._createEphemerisPathLine(trajectory, {
      color,
      opacity: 0.25,
    });
    if (line) {
      this.hoverLine = line;
      this.scene.add(line);
    }
  }

  clearSelected() {
    this._removeLine("selected");
    this.selectedId = null;
  }

  clearHover() {
    this._removeLine("hover");
    this.hoverId = null;
  }

  dispose() {
    this.clearSelected();
    this.clearHover();
  }

  _removeLine(which) {
    const key = which === "selected" ? "selectedLine" : "hoverLine";
    if (this[key]) {
      this.scene.remove(this[key]);
      this[key].geometry.dispose();
      this[key].material.dispose();
      this[key] = null;
    }
  }

  _createOrbitLine(trajectory, viewMode, style) {
    const points = [];
    const isEarthView = viewMode === "earth_orbit";
    const scale = isEarthView ? EARTH_SCALE.distanceFactor : SOLAR_SCALE.distanceFactor;

    for (let i = 0; i < trajectory.count; i++) {
      const x = trajectory.x[i] * scale;
      const y = trajectory.z[i] * scale;  // ECI z -> scene y
      const z = -trajectory.y[i] * scale;  // ECI y -> scene -z
      points.push(new THREE.Vector3(x, y, z));
    }

    if (points.length < 2) return null;

    // Close the loop
    points.push(points[0].clone());

    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: style.color,
      transparent: true,
      opacity: style.opacity,
      depthWrite: false,
      depthTest: false,
    });

    const line = new THREE.Line(geometry, material);
    line.renderOrder = 999;
    return line;
  }

  _createKeplerianLine(elements, viewMode, style) {
    const { a, e, i: inc, omega, Omega } = elements;
    if (!a || a <= 0 || e >= 1) return null;

    const incRad = (inc || 0) * DEG2RAD;
    const omegaRad = (omega || 0) * DEG2RAD;
    const OmegaRad = (Omega || 0) * DEG2RAD;

    const cosO = Math.cos(OmegaRad);
    const sinO = Math.sin(OmegaRad);
    const cosW = Math.cos(omegaRad);
    const sinW = Math.sin(omegaRad);
    const cosI = Math.cos(incRad);
    const sinI = Math.sin(incRad);

    const steps = 180;
    const points = [];

    for (let s = 0; s <= steps; s++) {
      const nu = (s / steps) * 2 * Math.PI;
      const r = a * (1 - e * e) / (1 + e * Math.cos(nu));

      const xOrb = r * Math.cos(nu);
      const yOrb = r * Math.sin(nu);

      // Rotate to ecliptic
      const px = (cosO * cosW - sinO * sinW * cosI) * xOrb + (-cosO * sinW - sinO * cosW * cosI) * yOrb;
      const py = (sinO * cosW + cosO * sinW * cosI) * xOrb + (-sinO * sinW + cosO * cosW * cosI) * yOrb;
      const pz = (sinW * sinI) * xOrb + (cosW * sinI) * yOrb;

      // Scene coordinates (AU in solar system view)
      points.push(new THREE.Vector3(px, pz, -py));
    }

    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: style.color,
      transparent: true,
      opacity: style.opacity,
      depthWrite: false,
      depthTest: false,
    });

    const line = new THREE.Line(geometry, material);
    line.renderOrder = 999;
    return line;
  }

  _createEphemerisPathLine(trajectory, style) {
    const points = [];
    const scale = SOLAR_SCALE.distanceFactor; // km -> AU (scene units)

    for (let i = 0; i < trajectory.count; i++) {
      // Heliocentric ecliptic J2000 km -> scene coordinates
      const x = trajectory.x[i] * scale;
      const y = trajectory.z[i] * scale;  // ecliptic z -> scene y
      const z = -trajectory.y[i] * scale;  // ecliptic y -> scene -z
      points.push(new THREE.Vector3(x, y, z));
    }

    if (points.length < 2) return null;

    // Do NOT close the loop - escape trajectories are open paths

    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: style.color,
      transparent: true,
      opacity: style.opacity,
      depthWrite: false,
      depthTest: false,
    });

    const line = new THREE.Line(geometry, material);
    line.renderOrder = 999;
    return line;
  }
}
