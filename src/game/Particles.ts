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

const PUFFS = 160;

/** Soft round sprite for smoke and dust. */
function puffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255,255,255,.75)'); grad.addColorStop(0.45, 'rgba(255,255,255,.38)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Two instanced meshes drive every particle effect in a scene: solid bits, and soft puffs that face the camera. */
export class Particles {
  readonly mesh = new THREE.Group();
  private bits: THREE.InstancedMesh;
  private puffs: THREE.InstancedMesh;
  private fade = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS), 1);
  private nextPuff = MAX - PUFFS;
  private p = new Float32Array(MAX * 3);
  private v = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private span = new Float32Array(MAX).fill(1);
  private size = new Float32Array(MAX);
  private gravity = new Float32Array(MAX);
  private next = 0;
  private alive = false;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private pos = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();

  constructor() {
    this.bits = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ roughness: 0.55, flatShading: true }),
      MAX - PUFFS,
    );
    const soft = new THREE.MeshBasicMaterial({ map: puffTexture(), transparent: true, depthWrite: false });
    soft.onBeforeCompile = (s) => {
      s.vertexShader = `attribute float fade; varying float vFade;\n${s.vertexShader}`.replace('#include <project_vertex>', `
        vFade = fade;
        vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
        mvPosition.xy += position.xy * length(instanceMatrix[0].xyz);
        gl_Position = projectionMatrix * mvPosition;`);
      s.fragmentShader = `varying float vFade;\n${s.fragmentShader}`.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= vFade;');
    };
    this.puffs = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).setAttribute('fade', this.fade), soft, PUFFS);
    this.puffs.renderOrder = 3;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const m of [this.bits, this.puffs]) {
      m.frustumCulled = false;
      m.setColorAt(0, this.c);
      for (let i = 0; i < m.count; i++) m.setMatrixAt(i, zero);
      this.mesh.add(m);
    }
  }

  burst(b: Burst): void {
    const spread = b.spread ?? 0.2;
    for (let n = 0; n < b.count; n++) {
      // Puffs live in the last slots and are drawn by their own mesh.
      const i = b.puff ? this.nextPuff : this.next;
      if (b.puff) this.nextPuff = i + 1 < MAX ? i + 1 : MAX - PUFFS;
      else this.next = (i + 1) % (MAX - PUFFS);
      const a = Math.random() * Math.PI * 2;
      const sp = (b.speed ?? 1.5) * (0.4 + Math.random() * 0.6);
      this.p.set([b.x + (Math.random() - 0.5) * spread, b.y, b.z + (Math.random() - 0.5) * spread], i * 3);
      this.v.set([Math.cos(a) * sp, (b.up ?? 3) * (0.6 + Math.random() * 0.6), Math.sin(a) * sp], i * 3);
      this.life[i] = this.span[i] = (b.life ?? 0.9) * (0.7 + Math.random() * 0.5);
      this.size[i] = (b.size ?? 0.07) * (0.7 + Math.random() * 0.6);
      this.gravity[i] = b.gravity ?? 9;
      this.c.set(b.colors[n % b.colors.length]);
      if (b.puff) this.puffs.setColorAt(i - (MAX - PUFFS), this.c);
      else this.bits.setColorAt(i, this.c);
    }
    this.bits.instanceColor!.needsUpdate = this.puffs.instanceColor!.needsUpdate = true;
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
      const soft = i - (MAX - PUFFS);
      const s = this.size[i] * (soft >= 0 ? 1.2 + (1 - k) * 2.6 : Math.min(1, k * 2.2));
      this.pos.set(this.p[j], this.p[j + 1], this.p[j + 2]);
      this.q.setFromEuler(this.e.set(i + this.life[i] * 5, i * 2 + this.life[i] * 4, 0));
      this.m.compose(this.pos, this.q, this.s.setScalar(s));
      if (soft >= 0) { this.puffs.setMatrixAt(soft, this.m); this.fade.setX(soft, Math.min(1, (1 - k) * 6) * k); } else this.bits.setMatrixAt(i, this.m);
    }
    this.bits.instanceMatrix.needsUpdate = this.puffs.instanceMatrix.needsUpdate = true;
    this.fade.needsUpdate = true;
  }
}
