import * as THREE from 'three';

export interface Burst {
  x: number; y: number; z: number;
  count: number;
  colors: string[];
  speed?: number;
  up?: number;
  gravity?: number;
  life?: number;
  size?: number;
  spread?: number;
  /** Particles swell as they age instead of shrinking immediately (smoke). */
  puff?: boolean;
}

const MAX = 700;

/** One instanced mesh drives every particle effect in a scene. */
export class Particles {
  readonly mesh: THREE.InstancedMesh;
  private p = new Float32Array(MAX * 3);
  private v = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private span = new Float32Array(MAX).fill(1);
  private size = new Float32Array(MAX);
  private gravity = new Float32Array(MAX);
  private puff = new Uint8Array(MAX);
  private next = 0;
  private alive = false;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private pos = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();

  constructor() {
    this.mesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ roughness: 0.55, flatShading: true }),
      MAX,
    );
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, this.c);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX; i++) this.mesh.setMatrixAt(i, zero);
  }

  burst(b: Burst): void {
    const spread = b.spread ?? 0.2;
    for (let n = 0; n < b.count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % MAX;
      const a = Math.random() * Math.PI * 2;
      const sp = (b.speed ?? 1.5) * (0.4 + Math.random() * 0.6);
      this.p.set([b.x + (Math.random() - 0.5) * spread, b.y, b.z + (Math.random() - 0.5) * spread], i * 3);
      this.v.set([Math.cos(a) * sp, (b.up ?? 3) * (0.6 + Math.random() * 0.6), Math.sin(a) * sp], i * 3);
      this.life[i] = this.span[i] = (b.life ?? 0.9) * (0.7 + Math.random() * 0.5);
      this.size[i] = (b.size ?? 0.07) * (0.7 + Math.random() * 0.6);
      this.gravity[i] = b.gravity ?? 9;
      this.puff[i] = b.puff ? 1 : 0;
      this.mesh.setColorAt(i, this.c.set(b.colors[n % b.colors.length]));
    }
    this.mesh.instanceColor!.needsUpdate = true;
    this.alive = true;
  }

  update(dt: number): void {
    if (!this.alive) return;
    this.alive = false;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      this.alive = true;
      const j = i * 3;
      this.v[j + 1] -= this.gravity[i] * dt;
      for (let a = 0; a < 3; a++) this.p[j + a] += this.v[j + a] * dt;
      const k = Math.max(0, this.life[i] / this.span[i]);
      const s = this.size[i] * (this.puff[i] ? Math.sin(k * Math.PI) * (1.8 - k) : Math.min(1, k * 2.2));
      this.pos.set(this.p[j], this.p[j + 1], this.p[j + 2]);
      this.q.setFromEuler(this.e.set(i + this.life[i] * 5, i * 2 + this.life[i] * 4, 0));
      this.mesh.setMatrixAt(i, this.m.compose(this.pos, this.q, this.s.setScalar(s)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
