import * as THREE from 'three';

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  update(dt: number, time: number): void;
  resize(width: number, height: number): void;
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
    this.invalidateShadows();
  }

  isActive(stage: Stage): boolean { return this.stage === stage; }

  invalidateShadows(): void { this.renderer.shadowMap.needsUpdate = true; }

  onFrame(fn: () => void): void { this.afterFrame.push(fn); }

  start(): void {
    this.renderer.setAnimationLoop((ms) => {
      const dt = Math.min(0.05, (ms - this.last) / 1000);
      this.last = ms;
      if (!this.stage) return;
      this.stage.update(dt, ms / 1000);
      this.renderer.render(this.stage.scene, this.stage.camera);
      for (const fn of this.afterFrame) fn();
    });
  }

  resize(): void {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.width, this.height, false);
    this.stage?.resize(this.width, this.height);
  }

  /** Golden-hour light rig shared by the city and battle scenes. */
  addLights(scene: THREE.Scene, radius: number): THREE.DirectionalLight {
    scene.environment = this.environment;
    scene.environmentIntensity = 0.32;
    scene.add(new THREE.HemisphereLight(0xd6ebff, 0xc79a63, 1.0));
    const sun = new THREE.DirectionalLight(0xffdca6, 3.1);
    sun.position.set(-20, 27, 13);
    sun.castShadow = true;
    const size = Math.min(this.width, this.height) < 700 ? 1536 : 2048;
    sun.shadow.mapSize.set(size, size);
    Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 1, far: 80 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3;
    scene.add(sun, sun.target);
    return sun;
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
