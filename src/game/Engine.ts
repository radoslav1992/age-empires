import * as THREE from 'three';
import { SKIES, type Sky } from '../assets/skies';

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  update(dt: number, time: number): void;
  resize(width: number, height: number): void;
  /** Hides what is only there for the player while a picture is taken. */
  pose?(on: boolean): void;
}

/** Owns the WebGL renderer and the frame loop; draws whichever stage is active. */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly environment: THREE.Texture;
  width = 1;
  height = 1;
  private stage: Stage | null = null;
  private last = 0;
  private afterFrame: (() => void)[] = [];
  /** Share of the full resolution that is drawn. Drops only when that makes a slow device faster. */
  private detail = 1;
  private pace = { frames: -60, ms: 0, before: 0, settled: false };

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Shadows are re-rendered only on frames where something that casts them moved.
    this.renderer.shadowMap.autoUpdate = false;
    this.environment = this.buildEnvironment();
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  setStage(stage: Stage): void {
    this.stage = stage;
    stage.resize(this.width, this.height);
    this.pace.frames = -60;
    this.invalidateShadows();
  }

  isActive(stage: Stage): boolean { return this.stage === stage; }

  invalidateShadows(): void { this.renderer.shadowMap.needsUpdate = true; }

  onFrame(fn: () => void): void { this.afterFrame.push(fn); }

  start(): void {
    this.renderer.setAnimationLoop((ms) => {
      const dt = Math.min(0.05, (ms - this.last) / 1000);
      this.keepPace(ms - this.last);
      this.last = ms;
      if (!this.stage) return;
      this.stage.update(dt, ms / 1000);
      this.renderer.render(this.stage.scene, this.stage.camera);
      for (const fn of this.afterFrame) fn();
    });
  }

  /** Draws the scene once more and copies it, without the interface on top. */
  snapshot(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.canvas.width; c.height = this.canvas.height;
    this.stage?.pose?.(true);
    if (this.stage) this.renderer.render(this.stage.scene, this.stage.camera);
    c.getContext('2d')!.drawImage(this.canvas, 0, 0);
    this.stage?.pose?.(false);
    return c;
  }

  /** Judges speed over 45 frames at a time. A step down that gains nothing is undone, because the limit is then not the drawing. */
  private keepPace(ms: number): void {
    const p = this.pace;
    if (p.settled || ms > 500 || p.frames++ < 0) { if (p.frames <= 0) p.ms = 0; return; }
    p.ms += ms;
    if (p.frames < 45) return;
    const mean = p.ms / p.frames;
    p.frames = p.ms = 0;
    if (p.before && mean > p.before * 0.92) { this.detail /= 0.8; p.settled = true; this.resize(); }
    else if (mean > 24 && this.detail > 0.55) { p.before = mean; this.detail *= 0.8; this.resize(); }
    else p.before = 0;
  }

  resize(): void {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.renderer.setPixelRatio(Math.max(0.75, Math.min(window.devicePixelRatio, 2) * this.detail));
    this.renderer.setSize(this.width, this.height, false);
    this.stage?.resize(this.width, this.height);
  }

  /** Light rig shared by the city and battle scenes. Returns what changes the time of day. */
  addLights(scene: THREE.Scene, radius: number): (sky: Sky) => void {
    scene.environment = this.environment;
    const sky = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
    sun.castShadow = true;
    const size = Math.min(this.width, this.height) < 700 ? 1536 : 2048;
    sun.shadow.mapSize.set(size, size);
    Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 1, far: 80 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 2.4;
    scene.add(sky, sun, sun.target);
    const set = (s: Sky) => {
      sun.color.set(s.sun); sun.intensity = s.power; sun.position.set(...s.from);
      sky.color.set(s.above); sky.groundColor.set(s.below); sky.intensity = s.ambient;
      scene.environmentIntensity = s.mirror;
      this.invalidateShadows();
    };
    set(SKIES.day);
    return set;
  }

  /** Small gradient sky so metal surfaces have something warm to reflect. */
  private buildEnvironment(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 32;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 0, 32);
    grad.addColorStop(0, '#9fd0f0'); grad.addColorStop(0.42, '#fff1d0'); grad.addColorStop(0.5, '#ffd79a'); grad.addColorStop(0.54, '#8a7a52'); grad.addColorStop(1, '#4d5a36');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 32);
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = pmrem.fromEquirectangular(tex).texture;
    pmrem.dispose();
    tex.dispose();
    return env;
  }
}
