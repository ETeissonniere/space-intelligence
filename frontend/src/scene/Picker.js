import * as THREE from "three";

export class Picker {
  constructor(camera, scene, canvas, onSelect, onHover) {
    this.raycaster = new THREE.Raycaster();
    this.raycaster.params.Points.threshold = 0.3;
    this.mouse = new THREE.Vector2();
    this.camera = camera;
    this.scene = scene;
    this.canvas = canvas;
    this.onSelect = onSelect;
    this.onHover = onHover;

    this.viewMode = "solar_system";
    this.currentView = null;
    this._lastHoverId = null;
  }

  setView(mode, view) {
    this.viewMode = mode;
    this.currentView = view;

    if (mode === "earth_orbit") {
      this.raycaster.params.Points.threshold = 0.5;
    } else {
      this.raycaster.params.Points.threshold = 0.5;
    }
  }

  _updateMouse(event) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  onClick(event) {
    this._updateMouse(event);
    this.raycaster.setFromCamera(this.mouse, this.camera);

    if (this.viewMode === "solar_system") {
      this._pickSolarSystem(true);
    } else {
      this._pickEarthOrbit(true);
    }
  }

  onMouseMove(event) {
    this._updateMouse(event);
    this.raycaster.setFromCamera(this.mouse, this.camera);

    if (this.viewMode === "solar_system") {
      this._pickSolarSystem(false);
    } else {
      this._pickEarthOrbit(false);
    }
  }

  _pickSolarSystem(isClick) {
    if (!this.currentView) return;

    const meshes = this.currentView.getPlanetMeshes();
    const hits = this.raycaster.intersectObjects(meshes, false);

    if (hits.length > 0) {
      const obj = hits[0].object;
      const name = obj.userData.name;
      if (isClick) {
        this.onSelect({ name, type: "planet", id: null, lookupByName: true });
      } else {
        this._emitHover({ name, type: "planet", id: null, lookupByName: true });
      }
      return;
    }

    // Check asteroid points
    const asteroidPoints = this.currentView.asteroidPoints;
    if (asteroidPoints) {
      const pointHits = this.raycaster.intersectObject(asteroidPoints, false);
      if (pointHits.length > 0) {
        const index = pointHits[0].index;
        const id = this.currentView.getAsteroidIdAtIndex(index);
        const name = this.currentView.getAsteroidNameAtIndex(index);
        if (id) {
          const data = { id, name, type: "asteroid" };
          if (isClick) {
            this.onSelect(data);
          } else {
            this._emitHover(data);
          }
          return;
        }
      }
    }

    if (!isClick) this._emitHover(null);
  }

  _pickEarthOrbit(isClick) {
    if (!this.currentView) return;

    // Check Earth mesh
    const earthMesh = this.currentView.getEarthMesh();
    const earthHits = this.raycaster.intersectObject(earthMesh, false);
    if (earthHits.length > 0) {
      const data = { name: "Earth", type: "planet", id: null, lookupByName: true };
      if (isClick) {
        this.onSelect(data);
      } else {
        this._emitHover(data);
      }
      return;
    }

    // Check satellite points
    const points = this.currentView.satellitePoints;
    if (!points) {
      if (!isClick) this._emitHover(null);
      return;
    }

    const pointHits = this.raycaster.intersectObject(points, false);
    if (pointHits.length > 0) {
      const index = pointHits[0].index;
      const id = this.currentView.getSatelliteIdAtIndex(index);
      const name = this.currentView.getSatelliteNameAtIndex(index);
      if (id) {
        const data = { id, name, type: "satellite" };
        if (isClick) {
          this.onSelect(data);
        } else {
          this._emitHover(data);
        }
        return;
      }
    }

    if (!isClick) this._emitHover(null);
  }

  _emitHover(data) {
    const newId = data ? (data.id || data.name) : null;
    if (newId !== this._lastHoverId) {
      this._lastHoverId = newId;
      if (this.onHover) this.onHover(data);
    }
  }
}
