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
      this.raycaster.params.Points.threshold = 0.15;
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
      const type = obj.userData.type || "planet";
      if (isClick) {
        this.onSelect({ name, type, id: null, lookupByName: true });
      } else {
        this._emitHover({ name, type, id: null, lookupByName: true });
      }
      return;
    }

    // Check probe sprites
    const probeSprites = this.currentView.getProbeSprites ? this.currentView.getProbeSprites() : [];
    if (probeSprites.length > 0) {
      const probeHits = this.raycaster.intersectObjects(probeSprites, false);
      if (probeHits.length > 0) {
        // Sort by distance to ray
        probeHits.sort((a, b) => (a.distanceToRay || a.distance || 0) - (b.distanceToRay || b.distance || 0));
        const hit = probeHits[0].object;
        const id = hit.userData?.id;
        const name = hit.userData?.name;
        if (id) {
          const filterSet = this.currentView._filterSet;
          if (!filterSet || filterSet.has(id)) {
            const data = { id, name, type: "probe" };
            if (isClick) {
              this.onSelect(data);
            } else {
              this._emitHover(data);
            }
            return;
          }
        }
      }
    }

    // Check asteroid points
    const asteroidPoints = this.currentView.asteroidPoints;
    if (asteroidPoints) {
      const pointHits = this.raycaster.intersectObject(asteroidPoints, false);
      if (pointHits.length > 0) {
        // Sort by distance to ray (closest to cursor), not distance to camera
        pointHits.sort((a, b) => (a.distanceToRay || 0) - (b.distanceToRay || 0));
        // Find the first hit that passes the filter (skip hidden asteroids)
        const filterSet = this.currentView._filterSet;
        for (const hit of pointHits) {
          const index = hit.index;
          const id = this.currentView.getAsteroidIdAtIndex(index);
          if (!id) continue;
          if (filterSet && !filterSet.has(id)) continue;
          const name = this.currentView.getAsteroidNameAtIndex(index);
          const objType = this.currentView.getAsteroidTypeAtIndex(index) || "asteroid";
          const data = { id, name, type: objType };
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

    // Check satellite points (Earth is not selectable in this view)
    const points = this.currentView.satellitePoints;
    if (!points) {
      if (!isClick) this._emitHover(null);
      return;
    }

    const pointHits = this.raycaster.intersectObject(points, false);
    if (pointHits.length > 0) {
      // Sort by distance to ray (closest to cursor), not distance to camera
      pointHits.sort((a, b) => (a.distanceToRay || 0) - (b.distanceToRay || 0));
      const index = pointHits[0].index;
      const id = this.currentView.getSatelliteIdAtIndex(index);
      const name = this.currentView.getSatelliteNameAtIndex(index);
      if (id) {
        const objType = this.currentView.getSatelliteTypeAtIndex(index) || "satellite";
        const data = { id, name, type: objType };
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
