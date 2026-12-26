import * as THREE from 'three';

const DIR = new THREE.Vector3(1, Math.SQRT2 * Math.tan(THREE.MathUtils.degToRad(36)), 1).normalize();
const RIGHT = new THREE.Vector3(1, 0, -1).normalize();
const BACK = new THREE.Vector3(-1, 0, -1).normalize();
const SIN_PITCH = DIR.y;
const LIMIT = 11;
/** The harbour lies beyond the city, so the view goes further that way. */
const SOUTH = 14;

/** Orthographic isometric camera with inertia panning and anchored zoom. */
export class IsoCamera {
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 240);
  private target = new THREE.Vector3(0.5, 0, 0.5);
  private velocity = new THREE.Vector2();
  private size = 6.4;
  private goalSize = 6.4;
  private anchor = new THREE.Vector2();
  private focus: THREE.Vector3 | null = null;
  private width = 1;
  private height = 1;
  private ray = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private tmp = new THREE.Vector3();

  /** Half the visible world height. Portrait screens zoom out so the city still fits across. */
  private get halfHeight(): number {
    return this.size / Math.min(1, (this.width / this.height) * 1.15);
  }

  resize(w: number, h: number): void {
    this.width = w; this.height = h;
    this.apply();
  }

  /** Pan by a screen-space delta in CSS pixels. */
  pan(dx: number, dy: number): void {
    this.focus = null;
    const unit = (2 * this.halfHeight) / this.height;
    this.target.addScaledVector(RIGHT, -dx * unit).addScaledVector(BACK, (dy * unit) / SIN_PITCH);
    this.target.x = THREE.MathUtils.clamp(this.target.x, -LIMIT, LIMIT);
    this.target.z = THREE.MathUtils.clamp(this.target.z, -LIMIT, SOUTH);
    this.apply();
  }

  fling(vx: number, vy: number): void { this.velocity.set(vx, vy); }
  halt(): void { this.velocity.set(0, 0); this.focus = null; }

  zoomBy(factor: number, cx: number, cy: number, instant = false): void {
    this.goalSize = THREE.MathUtils.clamp(this.goalSize * factor, 2.8, 11.5);
    this.anchor.set(cx, cy);
    if (instant) this.zoomTo(this.goalSize);
  }

  focusOn(x: number, z: number): void {
    this.velocity.set(0, 0);
    this.focus = new THREE.Vector3(x, 0, z);
  }

  groundAt(cx: number, cy: number, out = new THREE.Vector3()): THREE.Vector3 {
    this.ray.setFromCamera(new THREE.Vector2((cx / this.width) * 2 - 1, 1 - (cy / this.height) * 2), this.camera);
    return this.ray.ray.intersectPlane(this.plane, out) ?? out.set(0, 0, 0);
  }

  project(x: number, y: number, z: number): { x: number; y: number } {
    this.tmp.set(x, y, z).project(this.camera);
    return { x: ((this.tmp.x + 1) / 2) * this.width, y: ((1 - this.tmp.y) / 2) * this.height };
  }

  /** CSS pixels per world unit, used to scale floating icons. */
  get pixelsPerUnit(): number { return this.height / (2 * this.halfHeight); }

  update(dt: number): void {
    if (this.velocity.lengthSq() > 4) {
      this.pan(this.velocity.x * dt, this.velocity.y * dt);
      this.velocity.multiplyScalar(Math.exp(-4.5 * dt));
    }
    if (this.focus) {
      this.target.lerp(this.focus, 1 - Math.exp(-7 * dt));
      if (this.target.distanceToSquared(this.focus) < 0.0004) this.focus = null;
      this.apply();
    }
    if (Math.abs(this.goalSize - this.size) > 0.002) {
      this.zoomTo(THREE.MathUtils.lerp(this.size, this.goalSize, 1 - Math.exp(-14 * dt)));
    }
  }

  private zoomTo(size: number): void {
    const before = this.groundAt(this.anchor.x, this.anchor.y);
    this.size = size;
    this.apply();
    if (this.focus) return;
    const after = this.groundAt(this.anchor.x, this.anchor.y);
    this.target.x = THREE.MathUtils.clamp(this.target.x + before.x - after.x, -LIMIT, LIMIT);
    this.target.z = THREE.MathUtils.clamp(this.target.z + before.z - after.z, -LIMIT, SOUTH);
    this.apply();
  }

  private apply(): void {
    const hh = this.halfHeight;
    const hw = hh * (this.width / this.height);
    Object.assign(this.camera, { left: -hw, right: hw, top: hh, bottom: -hh });
    this.camera.position.copy(this.target).addScaledVector(DIR, 90);
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }
}
