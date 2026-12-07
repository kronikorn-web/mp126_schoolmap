import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CAMPUS_LOCATIONS, OVERVIEW_CAMERA } from '../data/locations';
import { buildCampusScene, CampusSceneRefs } from './campusBuilder';
import { CampusMaterials, createCampusMaterials } from './materials';

const _vec3 = new THREE.Vector3();
const _c1 = new THREE.Color();
const _c2 = new THREE.Color();

const SKY_NIGHT = new THREE.Color(0x0b1428);
const SKY_DAWN = new THREE.Color(0xfca572);
const SKY_DAY = new THREE.Color(0x7cc8f8);
const SKY_DUSK = new THREE.Color(0xf9734f);

const SUN_DAY = new THREE.Color(0xfff4dc);
const SUN_GOLDEN = new THREE.Color(0xff9c5b);
const MOON_NIGHT = new THREE.Color(0x7da2ff);

export interface EngineCallbacks {
  onSelectLocation: (id: string | null) => void;
  onWebGLContextError?: () => void;
  onWebGLContextRestored?: () => void;
}

let cachedIsSoftwareGl: boolean | null = null;

function isSoftwareRendererString(gpu: string): boolean {
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

function detectSoftwareGl(): boolean {
  if (cachedIsSoftwareGl !== null) return cachedIsSoftwareGl;
  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    const gl =
      probeCanvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      probeCanvas.getContext('webgl', { failIfMajorPerformanceCaveat: false });
    if (!gl) {
      cachedIsSoftwareGl = false;
      return false;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    cachedIsSoftwareGl = isSoftwareRendererString(gpu);
    return cachedIsSoftwareGl;
  } catch {
    cachedIsSoftwareGl = false;
    return false;
  }
}

function createResilientRenderer(isSoftwareGl: boolean): THREE.WebGLRenderer {
  const attempts: THREE.WebGLRendererParameters[] = [
    {
      antialias: !isSoftwareGl,
      powerPreference: isSoftwareGl ? 'default' : 'high-performance',
    },
    {
      antialias: false,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    },
  ];

  let lastError: unknown = null;
  for (const params of attempts) {
    try {
      return new THREE.WebGLRenderer(params);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Unable to initialize WebGLRenderer');
}

export class SchoolMapEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private mats: CampusMaterials;
  private campus: CampusSceneRefs;
  private envMap: THREE.Texture;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;

  private isSoftwareGl: boolean;
  private frameId = 0;
  private clock = new THREE.Clock();
  private disposed = false;

  // Camera transition state
  private isFlying = false;
  private targetCamPos = new THREE.Vector3(...OVERVIEW_CAMERA.position);
  private targetLookAt = new THREE.Vector3(...OVERVIEW_CAMERA.target);

  // Day/Night state
  private currentTime = 13.5; // Default 13:30 bright daytime
  private targetTime = 13.5;

  // Label DOM elements keyed by location id
  private labelElements = new Map<string, HTMLElement>();
  private labelsVisible = true;
  private occluders: THREE.Mesh[] = [];
  private occludedIds = new Set<string>();
  private occlusionRaycaster = new THREE.Raycaster();
  private occlusionTargetVec = new THREE.Vector3();
  private occlusionDirVec = new THREE.Vector3();
  private lastOcclusionCamPos = new THREE.Vector3(Infinity, Infinity, Infinity);
  private lastOcclusionTargetPos = new THREE.Vector3(Infinity, Infinity, Infinity);
  private lastOcclusionCheckTime = 0;
  private occlusionDirty = true;

  // Raycasting
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };
  private ndc = new THREE.Vector2();
  private lastHoverCheck = 0;
  private callbacks: EngineCallbacks;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = createResilientRenderer(this.isSoftwareGl);
    try {
      const gl = this.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) ?? '');
      if (isSoftwareRendererString(gpu)) {
        this.isSoftwareGl = true;
        cachedIsSoftwareGl = true;
      }
    } catch {
      // Ignore renderer debug inspection failure
    }

    const initW = Math.max(1, container.clientWidth || window.innerWidth);
    const initH = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.setSize(initW, initH);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(this.renderer.domElement);

    // Scene & Fog
    this.scene = new THREE.Scene();
    this.scene.background = SKY_DAY.clone();
    this.fog = new THREE.FogExp2(0x7cc8f8, 0.0038);
    this.scene.fog = this.fog;

    // Studio/Outdoor PMREM Environment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 0.45;
    pmrem.dispose();

    // Camera
    const aspect = initW / initH;
    this.camera = new THREE.PerspectiveCamera(44, aspect, 0.5, 450);
    this.camera.position.set(...OVERVIEW_CAMERA.position);

    // OrbitControls (360° smooth orbit, pan, zoom)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...OVERVIEW_CAMERA.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = false;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 145;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.045;
    this.controls.minPolarAngle = 0.12;
    this.controls.rotateSpeed = 0.85;
    this.controls.zoomSpeed = 1.0;

    // Cancel camera fly-to when user grabs controls
    this.controls.addEventListener('start', () => {
      this.isFlying = false;
    });

    // Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xa5d8ff, 0x5c7c48, 0.72);
    this.hemiLight.position.set(0, 60, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4dc, 1.85);
    this.sunLight.position.set(45, 65, 38);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 190;
    const d = 62;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);

    // Materials & Campus Geometry
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.mats = createCampusMaterials(maxAniso);
    this.campus = buildCampusScene(this.scene, this.mats);

    // Collect opaque structural meshes from campus clickables for fast label occlusion checks
    const seenOccluders = new Set<THREE.Mesh>();
    const isOpaqueMat = (mat: THREE.Material): boolean => {
      if (mat.transparent && mat.alphaTest <= 0 && mat.opacity < 0.9) return false;
      return true;
    };
    this.campus.clickables.forEach((root) => {
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || seenOccluders.has(obj)) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        if (mats.some((m) => m && isOpaqueMat(m))) {
          seenOccluders.add(obj);
          this.occluders.push(obj);
        }
      });
    });

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Apply initial daytime lighting
    this.applyTimeLighting(this.currentTime);

    // Bind DOM events
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    // Start loop
    this.tick();
  }

  public registerLabelElement(id: string, el: HTMLElement | null) {
    if (el) {
      this.labelElements.set(id, el);
      this.occlusionDirty = true;
    } else {
      this.labelElements.delete(id);
    }
  }

  public setLabelsVisible(visible: boolean) {
    this.labelsVisible = visible;
    if (visible) {
      this.occlusionDirty = true;
    }
    this.labelElements.forEach((el) => {
      el.style.display = visible ? 'flex' : 'none';
    });
  }

  public setTimeOfDay(hours: number) {
    this.targetTime = Math.max(0, Math.min(24, hours));
  }

  public focusCamera(position: [number, number, number], target: [number, number, number]) {
    this.targetCamPos.set(...position);
    this.targetLookAt.set(...target);
    this.isFlying = true;
  }

  public resetOverview() {
    this.focusCamera(OVERVIEW_CAMERA.position, OVERVIEW_CAMERA.target);
    this.callbacks.onSelectLocation(null);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
  };

  private handlePointerUp = (e: PointerEvent) => {
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    if (dist > 6) return; // Ignore orbit drags

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.campus.clickables, true);
    if (hits.length > 0) {
      const locId = hits[0].object.userData.locationId as string | undefined;
      if (locId) {
        const loc = CAMPUS_LOCATIONS.find((l) => l.id === locId);
        if (loc) {
          this.focusCamera(loc.cameraPos, loc.cameraTarget);
          this.callbacks.onSelectLocation(loc.id);
        }
      }
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    const now = performance.now();
    if (now - this.lastHoverCheck < 75) return;
    this.lastHoverCheck = now;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.campus.clickables, true);
    this.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.callbacks.onWebGLContextError?.();
  };

  private handleContextRestored = () => {
    if (this.disposed) return;
    this.callbacks.onWebGLContextRestored?.();
    this.clock.getDelta();
    this.tick();
  };

  private applyTimeLighting(hour: number) {
    // Normalize 0..24
    const h = ((hour % 24) + 24) % 24;

    // Night factor: 0 during bright day (07:30 - 17:00), 1 during full night (19:30 - 05:00)
    let nightFactor = 0;
    if (h >= 17 && h < 19.5) {
      nightFactor = THREE.MathUtils.smoothstep(h, 17, 19.5);
    } else if (h >= 19.5 || h < 5) {
      nightFactor = 1;
    } else if (h >= 5 && h < 7.5) {
      nightFactor = 1 - THREE.MathUtils.smoothstep(h, 5, 7.5);
    }

    // Golden hour factor (peaks around 06:30 and 18:00)
    const dawnGlow = Math.exp(-Math.pow((h - 6.3) / 1.1, 2));
    const duskGlow = Math.exp(-Math.pow((h - 18.0) / 1.1, 2));
    const goldenFactor = Math.min(1, dawnGlow + duskGlow);

    // Sky color blending
    _c1.copy(SKY_DAY).lerp(SKY_NIGHT, nightFactor);
    if (dawnGlow > duskGlow) {
      _c2.copy(SKY_DAWN);
    } else {
      _c2.copy(SKY_DUSK);
    }
    _c1.lerp(_c2, goldenFactor * 0.68);
    (this.scene.background as THREE.Color).copy(_c1);
    this.fog.color.copy(_c1);

    // Sun / Moon trajectory
    // Daytime sun sweeps East (+Z/+X) to West (-Z/-X)
    const sunAngle = ((h - 6) / 12) * Math.PI; // 0 at 06:00, PI/2 at 12:00, PI at 18:00
    if (nightFactor < 0.85) {
      const elev = Math.max(0.18, Math.sin(sunAngle));
      const horiz = Math.cos(sunAngle);
      this.sunLight.position.set(horiz * 62, elev * 75, 42 - horiz * 18);
      _c1.copy(SUN_DAY).lerp(SUN_GOLDEN, goldenFactor * 0.85);
      this.sunLight.color.copy(_c1);
      this.sunLight.intensity = THREE.MathUtils.lerp(1.9, 0.25, nightFactor);
    } else {
      // Moonlight from above-right
      this.sunLight.position.set(-36, 58, 32);
      this.sunLight.color.copy(MOON_NIGHT);
      this.sunLight.intensity = 0.52;
    }

    // Hemisphere & Environment intensity
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.75, 0.28, nightFactor);
    this.hemiLight.color.setHex(nightFactor > 0.5 ? 0x3b5998 : 0xa5d8ff);
    this.hemiLight.groundColor.setHex(nightFactor > 0.5 ? 0x162033 : 0x5c7c48);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.45, 0.14, nightFactor);

    // Night illumination: Classroom windows, streetlights, school sign, starfield
    const lampStrength = THREE.MathUtils.smoothstep(nightFactor, 0.2, 0.9);
    this.mats.windowGlowMat.emissiveIntensity = lampStrength * 2.15;
    this.mats.lampBulbMat.emissiveIntensity = 0.08 + lampStrength * 3.4;
    this.mats.schoolSignMat.emissiveIntensity = lampStrength * 1.1;

    for (let i = 0; i < this.campus.nightPointLights.length; i++) {
      this.campus.nightPointLights[i].intensity = lampStrength * 24;
    }

    const starMat = this.campus.starsPoints.material as THREE.PointsMaterial;
    starMat.opacity = Math.max(0, (nightFactor - 0.35) / 0.65) * 0.88;
  }

  private animateFlag(elapsed: number) {
    const pos = this.campus.flagMesh.geometry.attributes.position as THREE.BufferAttribute;
    const base = this.campus.flagBasePositions;
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3];
      const by = base[i * 3 + 1];
      const pinFactor = bx / 3.2; // 0 at pole, 1 at trailing edge
      const wave =
        Math.sin(bx * 2.4 - elapsed * 4.95 + by * 0.8) * 0.22 * pinFactor;
      pos.setZ(i, wave);
    }
    pos.needsUpdate = true;

    for (let f = 0; f < this.campus.sportsFlags.length; f++) {
      const sf = this.campus.sportsFlags[f];
      const sPos = sf.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const sBase = sf.basePositions;
      for (let i = 0; i < sPos.count; i++) {
        const bx = sBase[i * 3];
        const by = sBase[i * 3 + 1];
        const pinFactor = bx / sf.width;
        const wave =
          Math.sin(bx * 3.4 - elapsed * 5.06 + by * 1.1 + sf.phase) * 0.11 * pinFactor;
        sPos.setZ(i, wave);
      }
      sPos.needsUpdate = true;
    }
  }

  private animateTraffic(delta: number) {
    const halfSpan = 86;
    const totalSpan = halfSpan * 2;
    for (let i = 0; i < this.campus.trafficCars.length; i++) {
      const car = this.campus.trafficCars[i];
      car.group.position.x += car.direction * car.speed * delta;
      if (car.direction === 1 && car.group.position.x > halfSpan) {
        car.group.position.x -= totalSpan;
      } else if (car.direction === -1 && car.group.position.x < -halfSpan) {
        car.group.position.x += totalSpan;
      }

      const wheelSpin = (car.speed * delta) / 0.3;
      for (let w = 0; w < car.wheels.length; w++) {
        car.wheels[w].rotation.z -= wheelSpin;
      }
    }
  }

  private isLabelOccluded(locId: string, anchor: [number, number, number]): boolean {
    this.occlusionTargetVec.set(anchor[0], anchor[1], anchor[2]);
    const dist = this.camera.position.distanceTo(this.occlusionTargetVec);
    if (dist <= 1.0) return false;

    this.occlusionDirVec
      .copy(this.occlusionTargetVec)
      .sub(this.camera.position)
      .divideScalar(dist);

    this.occlusionRaycaster.set(this.camera.position, this.occlusionDirVec);
    this.occlusionRaycaster.near = 0.5;
    this.occlusionRaycaster.far = Math.max(0.6, dist - 0.45);

    const hits = this.occlusionRaycaster.intersectObjects(this.occluders, false);
    for (let i = 0; i < hits.length; i++) {
      const hitLocId = hits[i].object.userData.locationId as string | undefined;
      if (hitLocId === locId) continue;
      if (
        (locId === 'luangpu' && hitLocId === 'canteen') ||
        (locId === 'canteen' && hitLocId === 'luangpu')
      ) {
        continue;
      }
      return true;
    }
    return false;
  }

  private updateLabels() {
    if (!this.labelsVisible) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;

    const now = performance.now();
    const camMoved =
      this.camera.position.distanceToSquared(this.lastOcclusionCamPos) > 0.02 ||
      this.controls.target.distanceToSquared(this.lastOcclusionTargetPos) > 0.02;
    if (camMoved) {
      this.occlusionDirty = true;
    }
    const shouldCheckOcclusion =
      this.lastOcclusionCamPos.x === Infinity ||
      (this.occlusionDirty && (!camMoved || now - this.lastOcclusionCheckTime >= 60));

    if (shouldCheckOcclusion) {
      this.lastOcclusionCamPos.copy(this.camera.position);
      this.lastOcclusionTargetPos.copy(this.controls.target);
      this.lastOcclusionCheckTime = now;
      this.occlusionDirty = false;
      this.occludedIds.clear();
    }

    for (let i = 0; i < CAMPUS_LOCATIONS.length; i++) {
      const loc = CAMPUS_LOCATIONS[i];
      const el = this.labelElements.get(loc.id);
      if (!el) continue;

      _vec3.set(...loc.labelAnchor);
      _vec3.project(this.camera);

      // Behind camera check
      if (_vec3.z > 1 || _vec3.z < -1) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }

      const sx = ((_vec3.x + 1) * 0.5) * w;
      const sy = ((-_vec3.y + 1) * 0.5) * h;

      // Hide if far off-screen
      if (sx < -80 || sx > w + 80 || sy < -50 || sy > h + 50) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }

      if (shouldCheckOcclusion && this.isLabelOccluded(loc.id, loc.labelAnchor)) {
        this.occludedIds.add(loc.id);
      }

      if (this.occludedIds.has(loc.id)) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }

      el.style.opacity = '1';
      el.style.pointerEvents = 'auto';
      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const delta = Math.min(0.1, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    // 1. Smooth Time-of-Day transition
    if (Math.abs(this.currentTime - this.targetTime) > 0.002) {
      this.currentTime = THREE.MathUtils.damp(this.currentTime, this.targetTime, 7, delta);
      this.applyTimeLighting(this.currentTime);
    }

    // 2. Smooth Camera Fly-To
    if (this.isFlying) {
      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        this.targetCamPos.x,
        5.5,
        delta
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        this.targetCamPos.y,
        5.5,
        delta
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        this.targetCamPos.z,
        5.5,
        delta
      );

      this.controls.target.x = THREE.MathUtils.damp(
        this.controls.target.x,
        this.targetLookAt.x,
        6.5,
        delta
      );
      this.controls.target.y = THREE.MathUtils.damp(
        this.controls.target.y,
        this.targetLookAt.y,
        6.5,
        delta
      );
      this.controls.target.z = THREE.MathUtils.damp(
        this.controls.target.z,
        this.targetLookAt.z,
        6.5,
        delta
      );

      if (
        this.camera.position.distanceTo(this.targetCamPos) < 0.15 &&
        this.controls.target.distanceTo(this.targetLookAt) < 0.12
      ) {
        this.isFlying = false;
      }
    }

    // 3. Flag waving & two-way front road traffic animation
    this.animateFlag(elapsed);
    this.animateTraffic(delta);

    // 4. Update controls & render
    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    // 5. Project 3D floating Thai building labels to 2D screen coordinates
    this.updateLabels();

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.controls.dispose();
    this.campus.dispose();
    this.occluders = [];
    this.occludedIds.clear();
    this.mats.disposables.forEach((d) => d.dispose());
    this.envMap.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
