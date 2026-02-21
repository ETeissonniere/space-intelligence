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

    // Starfield
    this._createStarfield();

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
    canvas.addEventListener("click", (e) => this.picker.onClick(e));
    this._throttledMouseMove = this._throttle((e) => this.picker.onMouseMove(e), 50);
    canvas.addEventListener("mousemove", this._throttledMouseMove);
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
      if (data && (data.type === "planet" || data.type === "star")) {
        this.solarView.highlightPlanet(data.name);
      } else if (data && data.type === "asteroid") {
        this.solarView.highlightAsteroidById(data.id);
      } else {
        this.solarView.highlightPlanet(null);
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

  setSelectedSatellite(objectId) {
    this.earthView.setSelectedSatellite(objectId);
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
  }

  _createStarfield() {
    const count = 8000;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 120 + Math.random() * 40;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
      sizes[i] = 0.3 + Math.random() * 0.7;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.08,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.8,
    });
    this.starfield = new THREE.Points(geo, mat);
    this.scene.add(this.starfield);
    this.starfield.material.opacity = 0.3;
    this.starfield.material.size = 0.04;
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
      this._animateCamera(new THREE.Vector3(0, 3, SOLAR_SCALE.cameraDistance));
      this.controls.minDistance = 0.01;
      this.controls.maxDistance = 150;
      this.starfield.material.opacity = 0.8;
      this.starfield.material.size = 0.08;
    } else {
      this.solarView.hide();
      this.earthView.show();
      this.camera.far = EARTH_SCALE.farPlane;
      this.camera.near = 0.1;
      this._animateCamera(new THREE.Vector3(0, 20, EARTH_SCALE.cameraDistance));
      this.controls.minDistance = 7;
      this.controls.maxDistance = 300;
      this.starfield.material.opacity = 0.3;
      this.starfield.material.size = 0.04;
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
    if (this.activeView === "solar_system") {
      this.solarView.update(time, data.planetPositions, data.asteroidElements);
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
    this.renderer.dispose();
    this.controls.dispose();
    this.orbitRenderer.dispose();
    this.canvas.removeEventListener("mousemove", this._throttledMouseMove);
  }
}
