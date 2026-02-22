import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { SOLAR_SCALE, EARTH_SCALE } from "./constants.js";
import { SolarSystemView } from "./SolarSystemView.js";
import { EarthOrbitView } from "./EarthOrbitView.js";
import { OrbitRenderer } from "./OrbitRenderer.js";
import { Picker } from "./Picker.js";

export class SceneManager {
  constructor(canvas, onSelect, onHover) {
    this.canvas = canvas;
    this.onSelect = onSelect;
    this.onHover = onHover;
    this.activeView = "earth_orbit";

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(canvas.clientWidth, canvas.clientHeight);

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020210);

    // Camera
    this.camera = new THREE.PerspectiveCamera(
      60,
      canvas.clientWidth / canvas.clientHeight,
      0.1,
      EARTH_SCALE.farPlane,
    );
    this.camera.position.set(0, 20, EARTH_SCALE.cameraDistance);

    // Controls
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 7;
    this.controls.maxDistance = 300;

    // Ambient light
    this.scene.add(new THREE.AmbientLight(0x222244, 0.5));

    // Views
    this.solarView = new SolarSystemView(this.scene);
    this.solarView.hide();
    this.earthView = new EarthOrbitView(this.scene);

    // Orbit renderer
    this.orbitRenderer = new OrbitRenderer(this.scene);

    // No starfield — cleaner background for asteroid visibility

    // Picker (click + hover)
    this.picker = new Picker(
      this.camera,
      this.scene,
      canvas,
      (data) => {
        if (this.onSelect) this.onSelect(data);
      },
      (data) => {
        if (this.onHover) this.onHover(data);
        this._handleHover(data);
      }
    );
    this.picker.setView("earth_orbit", this.earthView);

    // Event listeners
    this._onClick = (e) => this.picker.onClick(e);
    canvas.addEventListener("click", this._onClick);
    this._throttledMouseMove = this._throttle((e) => this.picker.onMouseMove(e), 50);
    canvas.addEventListener("mousemove", this._throttledMouseMove);

    // Handle WebGL context loss gracefully
    this._onContextLost = (e) => {
      e.preventDefault();
      console.warn("WebGL context lost");
    };
    this._onContextRestored = () => {
      console.info("WebGL context restored");
    };
    canvas.addEventListener("webglcontextlost", this._onContextLost);
    canvas.addEventListener("webglcontextrestored", this._onContextRestored);
  }

  _throttle(fn, ms) {
    let last = 0;
    return (...args) => {
      const now = Date.now();
      if (now - last >= ms) {
        last = now;
        fn(...args);
      }
    };
  }

  _handleHover(data) {
    // Update cursor
    this.canvas.style.cursor = data ? "pointer" : "default";

    // Highlight the hovered object in the view
    if (this.activeView === "solar_system") {
      if (data && (data.type === "planet" || data.type === "star" || data.type === "moon")) {
        this.solarView.highlightPlanet(data.name);
      } else if (data && data.type === "probe") {
        this.solarView.highlightProbeById(data.id);
      } else if (data && (data.type === "asteroid" || data.type === "comet")) {
        this.solarView.highlightAsteroidById(data.id);
      } else {
        // No hover — fall back to selected object reticle
        const selType = this._selectedObjectType;
        const selId = this._selectedObjectId;
        if (selType === "planet" || selType === "star" || selType === "moon" || selType === "dwarf_planet") {
          this.solarView.highlightProbeById(null);
          // Planet highlight uses name — look up from mesh
          this.solarView.highlightPlanet(selId ? this._selectedObjectName : null);
        } else if (selType === "probe") {
          this.solarView.highlightPlanet(null);
          this.solarView.highlightProbeById(selId);
        } else if (selType === "asteroid" || selType === "comet") {
          this.solarView.highlightPlanet(null);
          this.solarView.highlightProbeById(null);
          this.solarView.highlightAsteroidById(selId);
        } else {
          this.solarView.highlightPlanet(null);
          this.solarView.highlightProbeById(null);
        }
      }
    } else {
      if (data && data.id) {
        this.earthView.highlightById(data.id);
      } else {
        this.earthView.highlightById(null);
      }
    }
  }

  setOrbitTrajectory(trajectory, objectId, objectType) {
    this.orbitRenderer.setSelectedOrbit(trajectory, objectId, this.activeView, objectType);
  }

  setKeplerianOrbit(elements, objectType) {
    this.orbitRenderer.setSelectedKeplerianOrbit(elements, this.activeView, objectType);
  }

  setHoverOrbitTrajectory(trajectory, objectId, objectType) {
    this.orbitRenderer.setHoverOrbit(trajectory, objectId, this.activeView, objectType);
  }

  setHoverKeplerianOrbit(elements, objectType) {
    this.orbitRenderer.setHoverKeplerianOrbit(elements, this.activeView, objectType);
  }

  setEphemerisPath(trajectory, objectId) {
    this.orbitRenderer.setSelectedEphemerisPath(trajectory, objectId);
  }

  setHoverEphemerisPath(trajectory, objectId) {
    this.orbitRenderer.setHoverEphemerisPath(trajectory, objectId);
  }

  setSelectedObject(objectId, objectType, objectName) {
    this._selectedObjectId = objectId || null;
    this._selectedObjectType = objectType || null;
    this._selectedObjectName = objectName || null;

    // Immediately apply highlight so it shows without waiting for a hover event
    this._handleHover(null);
  }

  setSelectedSatellite(objectId) {
    this.earthView.setSelectedSatellite(objectId);
  }

  focusOnObject(objectId) {
    if (!objectId) return;
    if (this.activeView === "earth_orbit") {
      const pos = this.earthView.getObjectPosition(objectId);
      if (!pos) return;
      this._focusTarget = pos.clone();
      this._focusProgress = 0;
    } else if (this.activeView === "solar_system") {
      const objectType = this._selectedObjectType;
      const pos = this.solarView.getObjectPosition(objectId, objectType);
      if (!pos) return;
      this._focusTarget = pos.clone();
      this._focusProgress = 0;
    }
  }

  clearSelectedOrbit() {
    this.orbitRenderer.clearSelected();
  }

  clearHoverOrbit() {
    this.orbitRenderer.clearHover();
  }

  setFilter(idSet) {
    this.solarView.setFilter(idSet);
    this.earthView.setFilter(idSet);
  }

  setColorMode(mode) {
    this.earthView.setColorMode(mode);
    this.solarView.setColorMode(mode);
  }

  switchView(mode) {
    this.activeView = mode;
    this.orbitRenderer.clearSelected();
    this.orbitRenderer.clearHover();

    if (mode === "solar_system") {
      this.earthView.hide();
      this.solarView.show();
      this.camera.far = SOLAR_SCALE.farPlane;
      this.camera.near = 0.0001;
      this._animateCamera(new THREE.Vector3(0, 5, SOLAR_SCALE.cameraDistance));
      this.controls.minDistance = 0.01;
      this.controls.maxDistance = 500;
    } else {
      this.solarView.hide();
      this.earthView.show();
      this.camera.far = EARTH_SCALE.farPlane;
      this.camera.near = 0.1;
      this._animateCamera(new THREE.Vector3(0, 20, EARTH_SCALE.cameraDistance));
      this.controls.minDistance = 7;
      this.controls.maxDistance = 300;
    }
    this.camera.updateProjectionMatrix();
    this.picker.setView(mode, mode === "solar_system" ? this.solarView : this.earthView);
  }

  _animateCamera(target) {
    this.camera.position.copy(target);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  update(time, data) {
    this.controls.update();

    // Smooth camera pan to focused object
    if (this._focusTarget && this._focusProgress < 1) {
      this._focusProgress = Math.min(1, this._focusProgress + 1 / 30);
      const t = this._focusProgress;
      // Ease-out cubic
      const ease = 1 - Math.pow(1 - t, 3);
      this.controls.target.lerp(this._focusTarget, ease);
      if (this._focusProgress >= 1) {
        this.controls.target.copy(this._focusTarget);
        this._focusTarget = null;
      }
    }

    if (this.activeView === "solar_system") {
      this.solarView.update(time, data.planetPositions, data.asteroidElements, data.probePositions);
    } else {
      this.earthView.update(time, data.satellitePositions);
    }
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  dispose() {
    this.earthView.dispose();
    this.solarView.dispose();
    this.renderer.dispose();
    this.controls.dispose();
    this.orbitRenderer.dispose();
    this.canvas.removeEventListener("click", this._onClick);
    this.canvas.removeEventListener("mousemove", this._throttledMouseMove);
    this.canvas.removeEventListener("webglcontextlost", this._onContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this._onContextRestored);
  }
}
