import * as THREE from 'three';
import { CampusMaterials } from './materials';

export interface AnimatedFlagRef {
  mesh: THREE.Mesh;
  basePositions: Float32Array;
  width: number;
  phase: number;
}

export interface TrafficCarRef {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  direction: 1 | -1;
  speed: number;
}

export interface CampusSceneRefs {
  campusGroup: THREE.Group;
  flagMesh: THREE.Mesh;
  flagBasePositions: Float32Array;
  sportsFlags: AnimatedFlagRef[];
  trafficCars: TrafficCarRef[];
  nightPointLights: THREE.PointLight[];
  clickables: THREE.Object3D[];
  starsPoints: THREE.Points;
  dispose: () => void;
}

function tagClickable(obj: THREE.Object3D, locationId: string, clickables: THREE.Object3D[]) {
  obj.userData.locationId = locationId;
  obj.traverse((child) => {
    child.userData.locationId = locationId;
  });
  clickables.push(obj);
}

// Helper to create a clean low-poly hipped roof using Extrude/Cone-like custom BufferGeometry
function createHipRoof(
  width: number,
  depth: number,
  height: number,
  overhang = 0.6,
  material: THREE.Material
): THREE.Mesh {
  const hw = width / 2 + overhang;
  const hd = depth / 2 + overhang;
  const ridgeHalf = Math.max(0.2, Math.abs(hw - hd));
  const xAligned = hw >= hd;

  // 4 bottom corners
  const p0 = [-hw, 0, hd];  // front-left
  const p1 = [hw, 0, hd];   // front-right
  const p2 = [hw, 0, -hd];  // back-right
  const p3 = [-hw, 0, -hd]; // back-left

  let vertices: Float32Array;
  if (xAligned) {
    const r0 = [-ridgeHalf, height, 0];
    const r1 = [ridgeHalf, height, 0];
    vertices = new Float32Array([
      // Front slope (+Z)
      ...p0, ...p1, ...r1,
      ...p0, ...r1, ...r0,
      // Right hip (+X)
      ...p1, ...p2, ...r1,
      // Back slope (-Z)
      ...p2, ...p3, ...r0,
      ...p2, ...r0, ...r1,
      // Left hip (-X)
      ...p3, ...p0, ...r0,
      // Bottom cap
      ...p0, ...p3, ...p2,
      ...p0, ...p2, ...p1,
    ]);
  } else {
    const r0 = [0, height, -ridgeHalf]; // back ridge
    const r1 = [0, height, ridgeHalf];  // front ridge
    vertices = new Float32Array([
      // Front hip (+Z)
      ...p0, ...p1, ...r1,
      // Right slope (+X)
      ...p1, ...p2, ...r0,
      ...p1, ...r0, ...r1,
      // Back hip (-Z)
      ...p2, ...p3, ...r0,
      // Left slope (-X)
      ...p3, ...p0, ...r1,
      ...p3, ...r1, ...r0,
      // Bottom cap
      ...p0, ...p3, ...p2,
      ...p0, ...p2, ...p1,
    ]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createGableRoof(
  width: number,
  depth: number,
  height: number,
  overhang = 0.5,
  material: THREE.Material
): THREE.Mesh {
  const hw = width / 2 + overhang;
  const hd = depth / 2 + overhang;
  const shape = new THREE.Shape();
  shape.moveTo(-hd, 0);
  shape.lineTo(0, height);
  shape.lineTo(hd, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: hw * 2,
    bevelEnabled: false,
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(-hw, 0, 0);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildCampusScene(
  scene: THREE.Scene,
  mats: CampusMaterials
): CampusSceneRefs {
  const campusGroup = new THREE.Group();
  scene.add(campusGroup);

  const clickables: THREE.Object3D[] = [];
  const nightPointLights: THREE.PointLight[] = [];
  const localGeometries: THREE.BufferGeometry[] = [];
  const localMaterials: THREE.Material[] = [];
  const localTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMaterials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    localTextures.push(t);
    return t;
  };

  // =========================================================================
  // 1. GROUND TERRAIN & SURROUNDING COUNTRYSIDE (No floating void!)
  // =========================================================================
  const outerGround = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(420, 420)),
    mats.outerField
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.08;
  outerGround.receiveShadow = true;
  campusGroup.add(outerGround);

  // Subtle low-poly rural rice paddies & distant hills outside school fence
  const paddyColors = [0x93d46a, 0x7bc257, 0xa8d97c, 0x6fb352];
  const paddyConfigs = [
    { x: -75, z: -74, w: 50, d: 34 },
    { x: -20, z: -77, w: 54, d: 36 },
    { x: 40, z: -75, w: 56, d: 34 },
    { x: -116, z: 5, w: 44, d: 64 },
    { x: 78, z: -10, w: 48, d: 68 },
    { x: -65, z: 68, w: 58, d: 36 },
    { x: 55, z: 66, w: 60, d: 36 },
  ];
  paddyConfigs.forEach((p, idx) => {
    const pMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: paddyColors[idx % paddyColors.length],
        roughness: 0.94,
        flatShading: true,
      })
    );
    const patch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(p.w, 0.08, p.d)), pMat);
    patch.position.set(p.x, -0.05, p.z);
    patch.receiveShadow = true;
    campusGroup.add(patch);
  });

  // Distant low-poly hills along far horizon
  const hillMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5ca450, roughness: 0.92, flatShading: true })
  );
  const hillSpecs = [
    [-120, -135, 36, 14, 24],
    [-40, -145, 44, 18, 28],
    [45, -140, 42, 16, 26],
    [125, -130, 38, 13, 25],
    [-145, -40, 30, 11, 38],
    [145, -30, 32, 12, 36],
  ];
  hillSpecs.forEach(([x, z, sx, sy, sz]) => {
    const hill = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1, 1, 6)), hillMat);
    hill.position.set(x, sy * 0.45 - 0.1, z);
    hill.scale.set(sx, sy, sz);
    campusGroup.add(hill);
  });

  // Main School Campus Ground Pad
  const schoolGrass = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(104, 0.12, 82)),
    mats.grass
  );
  schoolGrass.position.set(1.5, -0.04, -13.0);
  schoolGrass.receiveShadow = true;
  campusGroup.add(schoolGrass);

  // =========================================================================
  // 2. EAST FRONT: MAIN ROAD, FENCE, MAIN GATE & ILLUMINATED SCHOOL SIGN
  // =========================================================================
  // Main Asphalt Road (ทิศตะวันออก +Z)
  const mainRoad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(180, 0.12, 9.5)),
    mats.asphaltRoad
  );
  mainRoad.position.set(0, -0.01, 36.5);
  mainRoad.receiveShadow = true;
  campusGroup.add(mainRoad);

  // Dashed yellow center divider along the main front road (separating two-way lanes)
  const centerDashGeo = trackGeo(new THREE.BoxGeometry(2.8, 0.014, 0.18));
  for (let dx = -87; dx <= 87; dx += 6.0) {
    const dash = new THREE.Mesh(centerDashGeo, mats.roofGold);
    dash.position.set(dx, 0.058, 36.5);
    campusGroup.add(dash);
  }

  // Two-way moving supercars on the main front road (Thai left-hand traffic: +X on z=34.2, -X on z=38.8)
  const trafficCars: TrafficCarRef[] = [];

  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-1.96, 0.2);
  bodyShape.lineTo(2.04, 0.2);
  bodyShape.lineTo(2.08, 0.3);
  bodyShape.lineTo(1.46, 0.48);
  bodyShape.lineTo(0.84, 0.56);
  bodyShape.lineTo(-1.05, 0.68);
  bodyShape.lineTo(-1.92, 0.64);
  bodyShape.lineTo(-2.0, 0.36);
  bodyShape.closePath();

  const superBodyGeo = trackGeo(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: 1.88,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.035,
      bevelSegments: 1,
    })
  );
  superBodyGeo.translate(0, 0, -0.94);
  superBodyGeo.computeVertexNormals();

  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-1.14, 0.58);
  canopyShape.lineTo(0.88, 0.52);
  canopyShape.lineTo(0.16, 0.99);
  canopyShape.lineTo(-0.46, 0.97);
  canopyShape.lineTo(-1.14, 0.65);
  canopyShape.closePath();

  const superCanopyGeo = trackGeo(
    new THREE.ExtrudeGeometry(canopyShape, {
      depth: 1.3,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 1,
    })
  );
  superCanopyGeo.translate(0, 0, -0.65);
  superCanopyGeo.computeVertexNormals();

  const superRoofGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.04, 1.16));
  const splitterGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.06, 1.94));
  const diffuserGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.14, 1.78));
  const intakeGeo = trackGeo(new THREE.BoxGeometry(0.75, 0.22, 0.08));
  const wingPylonGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.34, 0.06));
  const wingBladeGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.05, 1.92));
  const wingEndplateGeo = trackGeo(new THREE.BoxGeometry(0.4, 0.14, 0.04));
  const superHeadlightGeo = trackGeo(new THREE.BoxGeometry(0.34, 0.06, 0.3));
  const superTaillightGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.08, 1.54));
  const exhaustGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 8));
  exhaustGeo.rotateZ(Math.PI / 2);

  const trafficWheelGeo = trackGeo(new THREE.CylinderGeometry(0.3, 0.3, 0.28, 12));
  trafficWheelGeo.rotateX(Math.PI / 2);
  const trafficRimGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.3, 8));
  trafficRimGeo.rotateX(Math.PI / 2);

  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: new THREE.Color(0xe0f2fe),
      emissiveIntensity: 1.0,
      roughness: 0.2,
    })
  );
  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: new THREE.Color(0xef4444),
      emissiveIntensity: 0.95,
      roughness: 0.25,
    })
  );

  const trafficSpecs: {
    x: number;
    direction: 1 | -1;
    color: number;
    speed: number;
  }[] = [
    // Inner lane (school side z = 34.2) moving +X (-30% speed)
    { x: -72, direction: 1, color: 0xdc2626, speed: 8.96 }, // Rosso Corsa Red
    { x: -28, direction: 1, color: 0xf8fafc, speed: 8.96 }, // Pearl White
    { x: 16, direction: 1, color: 0x2563eb, speed: 8.96 },  // Electric Blue
    { x: 60, direction: 1, color: 0xfacc15, speed: 8.96 },  // Giallo Yellow
    // Outer lane (z = 38.8) moving -X (-30% speed)
    { x: 74, direction: -1, color: 0xf97316, speed: 9.94 }, // Lamborghini Orange
    { x: 30, direction: -1, color: 0x84cc16, speed: 9.94 }, // Mantis Lime Green
    { x: -14, direction: -1, color: 0x9333ea, speed: 9.94 }, // Metallic Purple
    { x: -58, direction: -1, color: 0x38bdf8, speed: 9.94 }, // Sky Cyan
  ];

  trafficSpecs.forEach(({ x, direction, color, speed }) => {
    const carGroup = new THREE.Group();
    const laneZ = direction === 1 ? 34.2 : 38.8;
    carGroup.position.set(x, 0.05, laneZ);
    carGroup.rotation.y = direction === 1 ? 0 : Math.PI;

    const bodyMat = trackMat(
      new THREE.MeshStandardMaterial({ color, roughness: 0.22, metalness: 0.35 })
    );

    const body = new THREE.Mesh(superBodyGeo, bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    carGroup.add(body);

    const canopy = new THREE.Mesh(superCanopyGeo, mats.windowGlass);
    canopy.castShadow = true;
    carGroup.add(canopy);

    const roofCap = new THREE.Mesh(superRoofGeo, bodyMat);
    roofCap.position.set(-0.15, 1.0, 0);
    roofCap.castShadow = true;
    carGroup.add(roofCap);

    // Carbon front splitter & rear diffuser
    const splitter = new THREE.Mesh(splitterGeo, mats.darkSteel);
    splitter.position.set(1.98, 0.19, 0);
    carGroup.add(splitter);

    const diffuser = new THREE.Mesh(diffuserGeo, mats.darkSteel);
    diffuser.position.set(-1.94, 0.25, 0);
    carGroup.add(diffuser);

    // Sculpted side air intakes & rear wing uprights
    [-0.95, 0.95].forEach((sz) => {
      const intake = new THREE.Mesh(intakeGeo, mats.darkSteel);
      intake.position.set(-0.42, 0.42, sz);
      carGroup.add(intake);
    });

    [-0.52, 0.52].forEach((pz) => {
      const pylon = new THREE.Mesh(wingPylonGeo, mats.darkSteel);
      pylon.position.set(-1.7, 0.79, pz);
      carGroup.add(pylon);
    });

    const wingBlade = new THREE.Mesh(wingBladeGeo, mats.darkSteel);
    wingBlade.position.set(-1.76, 0.96, 0);
    wingBlade.rotation.z = -0.1;
    wingBlade.castShadow = true;
    carGroup.add(wingBlade);

    [-0.96, 0.96].forEach((ez) => {
      const endplate = new THREE.Mesh(wingEndplateGeo, bodyMat);
      endplate.position.set(-1.76, 0.96, ez);
      carGroup.add(endplate);
    });

    // Sharp LED headlights (+X) & full-width rear LED tailbar + twin exhausts (-X)
    [-0.64, 0.64].forEach((lz) => {
      const head = new THREE.Mesh(superHeadlightGeo, headlightMat);
      head.position.set(1.88, 0.36, lz);
      head.rotation.z = -0.22;
      carGroup.add(head);

      const exhaust = new THREE.Mesh(exhaustGeo, mats.poleSilver);
      exhaust.position.set(-2.02, 0.26, lz * 0.42);
      carGroup.add(exhaust);
    });

    const tailBar = new THREE.Mesh(superTaillightGeo, taillightMat);
    tailBar.position.set(-2.01, 0.52, 0);
    carGroup.add(tailBar);

    const wheels: THREE.Mesh[] = [];
    [-1.24, 1.24].forEach((wx) => {
      [-0.86, 0.86].forEach((wz) => {
        const wheel = new THREE.Mesh(trafficWheelGeo, mats.darkSteel);
        wheel.position.set(wx, 0.3, wz);
        wheel.castShadow = true;

        const rim = new THREE.Mesh(trafficRimGeo, mats.poleSilver);
        wheel.add(rim);

        carGroup.add(wheel);
        wheels.push(wheel);
      });
    });

    campusGroup.add(carGroup);
    trafficCars.push({ group: carGroup, wheels, direction, speed });
  });

  // Sidewalk / Grass shoulder between fence and road
  const shoulder = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(114, 0.08, 4.2)),
    mats.concrete
  );
  shoulder.position.set(1.5, -0.01, 29.8);
  shoulder.receiveShadow = true;
  campusGroup.add(shoulder);

  // Concrete side roads: right (+X) runs full length, left (-X / South) ends at the 2nd pillar of Gate 2 (z = -22.5)
  const sideRoadRight = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6, 0.1, 86)),
    mats.concrete
  );
  sideRoadRight.position.set(56.5, -0.03, -10.5);
  sideRoadRight.receiveShadow = true;
  campusGroup.add(sideRoadRight);

  const sideRoadLeft = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6, 0.1, 55.0)),
    mats.concrete
  );
  sideRoadLeft.position.set(-53.0, -0.03, 5.0);
  sideRoadLeft.receiveShadow = true;
  campusGroup.add(sideRoadLeft);

  // South Pond (สระน้ำขนาดใหญ่ข้างถนนคอนกรีตทิศใต้: ยาวจากถนนด้านหน้า x=-57 ถึงสุดแนวถนนหน้าโรงเรียน x=-90,
  // และความกว้างระยะจากขอบถนนหน้าโรงเรียน z=31.2 ถึงเสาแรกของประตู 2 z=-16.0)
  const southPondGroup = new THREE.Group();
  southPondGroup.position.set(-73.5, 0, 7.6);

  const sPondW = 33.0; // x: -90.0 .. -57.0
  const sPondD = 47.2; // z: -16.0 .. +31.2
  const sRimT = 0.85;

  // 4 Concrete rim walls around the pond perimeter (top y = 0.20)
  const sRimTBGeo = trackGeo(new THREE.BoxGeometry(sPondW, 0.28, sRimT));
  const sRimLRGeo = trackGeo(new THREE.BoxGeometry(sRimT, 0.28, sPondD - sRimT * 2));
  [-1, 1].forEach((sz) => {
    const rim = new THREE.Mesh(sRimTBGeo, mats.concrete);
    rim.position.set(0, 0.06, sz * (sPondD / 2 - sRimT / 2));
    rim.castShadow = true;
    rim.receiveShadow = true;
    southPondGroup.add(rim);
  });
  [-1, 1].forEach((sx) => {
    const rim = new THREE.Mesh(sRimLRGeo, mats.concrete);
    rim.position.set(sx * (sPondW / 2 - sRimT / 2), 0.06, 0);
    rim.castShadow = true;
    rim.receiveShadow = true;
    southPondGroup.add(rim);
  });

  // Recessed clear sky-blue pond water matching the main school pond
  const southPondWater = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(sPondW - sRimT * 2, 0.16, sPondD - sRimT * 2)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.16,
        metalness: 0.25,
      })
    )
  );
  southPondWater.position.y = 0.04;
  southPondWater.receiveShadow = true;
  southPondGroup.add(southPondWater);

  // Small wooden viewing deck along the road-facing (+X) rim
  const southPier = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.2, 0.16, 4.2)),
    mats.woodWarm
  );
  southPier.position.set(sPondW / 2 - sRimT - 0.8, 0.22, 0);
  southPier.castShadow = true;
  southPondGroup.add(southPier);

  // Lily pads & lotus blooms distributed across the pond
  const southLilyGeo = trackGeo(new THREE.CylinderGeometry(0.6, 0.6, 0.04, 8));
  const southLilyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.7 }));
  const southLotusGeo = trackGeo(new THREE.ConeGeometry(0.2, 0.28, 5));
  const southLotusMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.5 }));

  [
    [-10.5, 16.5],
    [-4.0, 12.0],
    [6.5, 15.0],
    [-9.5, 4.5],
    [2.5, 2.0],
    [9.5, -5.0],
    [-7.5, -8.5],
    [1.5, -14.5],
    [-11.0, -16.0],
    [8.0, -17.0],
  ].forEach(([lx, lz], idx) => {
    const pad = new THREE.Mesh(southLilyGeo, southLilyMat);
    pad.position.set(lx, 0.135, lz);
    southPondGroup.add(pad);

    if (idx % 2 === 0) {
      const lotus = new THREE.Mesh(southLotusGeo, southLotusMat);
      lotus.position.set(lx, 0.26, lz);
      southPondGroup.add(lotus);
    }
  });

  campusGroup.add(southPondGroup);
  tagClickable(southPondGroup, 'south_pond', clickables);

  // Perimeter Fence Builder
  const buildFenceSegment = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);

    const group = new THREE.Group();
    group.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    group.rotation.y = angle;

    const wall = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 1.35, len)),
      mats.fenceWhite
    );
    wall.position.y = 0.68;
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    const topTrim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.42, 0.18, len)),
      mats.roofOrange
    );
    topTrim.position.y = 1.42;
    group.add(topTrim);

    // Fence pillars every 5m
    const count = Math.max(2, Math.floor(len / 5));
    for (let i = 0; i <= count; i++) {
      const t = -len / 2 + (len * i) / count;
      const post = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.5, 1.65, 0.5)),
        mats.fenceWhite
      );
      post.position.set(0, 0.82, t);
      post.castShadow = true;
      group.add(post);
      const cap = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.58, 0.15, 0.58)),
        mats.roofOrange
      );
      cap.position.set(0, 1.7, t);
      group.add(cap);
    }

    campusGroup.add(group);
  };

  // Front fence (gap at main gate x: 5.4 .. 17.8 for Left Entry + Center Guard Booth + Right Exit)
  buildFenceSegment(-49, 27.8, 5.4, 27.8);
  buildFenceSegment(17.8, 27.8, 52.5, 27.8);
  // Left/South fence split at Gate 2 (z: -22.0 .. -16.0), Back, and Right perimeter fences
  buildFenceSegment(-49, 27.8, -49, -16.0);
  buildFenceSegment(-49, -22.0, -49, -52.5);
  buildFenceSegment(-49, -52.5, 52.5, -52.5);
  buildFenceSegment(52.5, -52.5, 52.5, 27.8);

  // Gate 2 (ประตู 2) on the South perimeter fence (-X) connecting campus road to left concrete side road
  const gate2Group = new THREE.Group();
  const gate2Apron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.4, 0.1, 6.2)),
    mats.concrete
  );
  gate2Apron.position.set(-50.2, 0.01, -19.0);
  gate2Apron.receiveShadow = true;
  gate2Group.add(gate2Apron);

  [-22.0, -16.0].forEach((gz) => {
    const pillar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.0, 3.1, 1.0)),
      mats.wallCream
    );
    pillar.position.set(-49.0, 1.55, gz);
    pillar.castShadow = true;
    gate2Group.add(pillar);

    const cap = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.85, 0.8, 4)),
      mats.roofOrange
    );
    cap.rotation.y = Math.PI / 4;
    cap.position.set(-49.0, 3.5, gz);
    cap.castShadow = true;
    gate2Group.add(cap);

    const globe = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.26, 10, 10)),
      mats.lampBulbMat
    );
    globe.position.set(-49.0, 3.98, gz);
    gate2Group.add(globe);
  });

  [-21.1, -16.9].forEach((gz) => {
    const leaf = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 1.5, 1.65)),
      mats.darkSteel
    );
    leaf.position.set(-49.0, 0.8, gz);
    leaf.castShadow = true;
    gate2Group.add(leaf);
  });

  campusGroup.add(gate2Group);
  tagClickable(gate2Group, 'gate2', clickables);

  // Main Gate + School Sign + Guard Booth Group (Clickable 'gate')
  const gateGroup = new THREE.Group();

  // Entry & exit driveway apron connecting main road cleanly at z = 31.8 to internal lanes
  const gateApron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(13.8, 0.11, 5.4)),
    mats.concrete
  );
  gateApron.position.set(11.6, 0.01, 29.1);
  gateApron.receiveShadow = true;
  gateGroup.add(gateApron);

  // Two outer Gate Pillars flanking Left Entry (x = 5.4) and Right Exit (x = 17.8)
  [5.4, 17.8].forEach((gx) => {
    const pillar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.1, 3.3, 1.1)),
      mats.wallCream
    );
    pillar.position.set(gx, 1.65, 27.8);
    pillar.castShadow = true;
    gateGroup.add(pillar);

    const cap = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.95, 0.85, 4)),
      mats.roofOrange
    );
    cap.rotation.y = Math.PI / 4;
    cap.position.set(gx, 3.7, 27.8);
    cap.castShadow = true;
    gateGroup.add(cap);

    const globe = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.28, 10, 10)),
      mats.lampBulbMat
    );
    globe.position.set(gx, 4.22, 27.8);
    gateGroup.add(globe);
  });

  // Open sliding steel gate leaves tucked neatly behind the fence pillars so both lanes stay unobstructed
  [4.3, 18.9].forEach((gx) => {
    const leaf = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.8, 1.55, 0.14)),
      mats.darkSteel
    );
    leaf.position.set(gx, 0.82, 27.45);
    leaf.castShadow = true;
    gateGroup.add(leaf);
  });

  // Center Island & Guard Booth (ป้อมยามอยู่ตรงกลาง ระหว่างทางเข้าด้านซ้าย x=8.4 และทางออกด้านขวา x=14.8)
  const islandCurb = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.4, 0.24, 5.0)),
    mats.concrete
  );
  islandCurb.position.set(11.6, 0.12, 27.6);
  islandCurb.castShadow = true;
  islandCurb.receiveShadow = true;
  gateGroup.add(islandCurb);

  // Yellow safety bollards at front and back tips of the center island
  [25.35, 29.85].forEach((bz) => {
    [-0.65, 0.65].forEach((bx) => {
      const bollard = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.1, 0.11, 0.65, 8)),
        mats.roofGold
      );
      bollard.position.set(11.6 + bx, 0.56, bz);
      bollard.castShadow = true;
      gateGroup.add(bollard);
    });
  });

  const boothBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.9, 2.1, 2.2)),
    mats.wallWhite
  );
  boothBase.position.set(11.6, 1.29, 27.6);
  boothBase.castShadow = true;
  gateGroup.add(boothBase);

  const boothWin = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.98, 0.85, 1.75)),
    mats.windowGlowMat
  );
  boothWin.position.set(11.6, 1.59, 27.6);
  gateGroup.add(boothWin);

  const boothRoof = createHipRoof(2.0, 2.3, 1.0, 0.42, mats.roofRedOrange);
  boothRoof.position.set(11.6, 2.34, 27.6);
  gateGroup.add(boothRoof);

  // Raised red/orange barrier arms mounted on each side of the center guard booth
  [-1, 1].forEach((side) => {
    const barrierPedestal = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, 0.9, 0.28)),
      mats.roofOrange
    );
    barrierPedestal.position.set(11.6 + side * 1.05, 0.69, 27.8);
    barrierPedestal.castShadow = true;
    gateGroup.add(barrierPedestal);

    const arm = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.4, 0.09, 0.09)),
      mats.wallWhite
    );
    arm.position.set(11.6 + side * 1.55, 2.1, 27.8);
    arm.rotation.z = side * 1.15;
    arm.castShadow = true;
    gateGroup.add(arm);
  });

  // Grand School Sign Monument (ป้ายชื่อโรงเรียนบ้านง่อนหนองพะเนาว์มิตรภาพที่ 126)
  const signBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.8, 0.7, 1.5)),
    mats.trimPeach
  );
  signBase.position.set(-1.5, 0.35, 28.9);
  signBase.castShadow = true;
  gateGroup.add(signBase);

  const signWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.2, 2.5, 0.55)),
    mats.wallCream
  );
  signWall.position.set(-1.5, 1.95, 28.9);
  signWall.castShadow = true;
  gateGroup.add(signWall);

  const signBoard = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(9.6, 2.1)),
    mats.schoolSignMat
  );
  signBoard.position.set(-1.5, 1.95, 29.19);
  gateGroup.add(signBoard);

  const signCrown = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.5, 0.25, 0.75)),
    mats.roofGold
  );
  signCrown.position.set(-1.5, 3.3, 28.9);
  gateGroup.add(signCrown);

  campusGroup.add(gateGroup);
  tagClickable(gateGroup, 'gate', clickables);

  // =========================================================================
  // 3. CENTER ZONE: CONCRETE PLAZA, FLAGPOLE & 4-STORY MAIN BUILDING (จตุพิทย์)
  // =========================================================================
  // Concrete Plaza (ลานคอนกรีต)
  const plaza = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(16, 0.14, 53)),
    mats.plazaSurface
  );
  plaza.position.set(10.5, 0.02, 1.0);
  plaza.receiveShadow = true;
  campusGroup.add(plaza);

  // Connector concrete paths along front of 3-story/2-story buildings & right zone
  const leftWalkway = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(49, 0.1, 4.2)),
    mats.concrete
  );
  leftWalkway.position.set(-22.5, 0.01, -24.2);
  leftWalkway.receiveShadow = true;
  campusGroup.add(leftWalkway);

  const rightWalkway = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(30, 0.1, 5.2)),
    mats.concrete
  );
  rightWalkway.position.set(27, 0.01, -10.5);
  rightWalkway.receiveShadow = true;
  campusGroup.add(rightWalkway);

  // Internal Campus Road:
  // 1) Left Entry Lane (x = 8.4) straight in from main gate past center guard booth, turning 90-deg south (-X) through Gate 2
  // 2) Right Exit Lane (x = 14.8) straight out past right side of center guard booth to main road
  // 3) Branches 90-deg north (+X) beside the 4-story building to the female restrooms, then turns 90-deg west (-Z) past co-op to male restrooms
  const roadGroup = new THREE.Group();
  const roadSegments: [number, number, number, number][] = [
    [8.4, 7.35, 3.1, 48.9],       // Left Entry Lane straight from main road edge (z: -17.1 .. +31.8)
    [14.8, 26.35, 3.1, 10.9],     // Right Exit Lane from N-branch road out to main road edge (z: +20.9 .. +31.8)
    [-21.625, -18.8, 63.15, 3.4], // 90-deg turn south in front of 3F & 2F buildings through Gate 2 to sideRoadLeft
    [24.625, 19.2, 29.35, 3.4],   // 90-deg turn north beside 4-story building to front of female restrooms (x: 9.95 .. 39.3)
    [37.6, 3.25, 3.4, 28.5],      // 90-deg turn west along restrooms, moto parking & co-op to front of male restrooms (z: -11.0 .. +17.5)
  ];
  roadSegments.forEach(([rx, rz, rw, rd]) => {
    const seg = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(rw, 0.12, rd)),
      mats.campusRoadMat
    );
    seg.position.set(rx, 0.09, rz);
    seg.receiveShadow = true;
    roadGroup.add(seg);
  });

  // White directional lane arrows on Left Entry (pointing IN -Z) & Right Exit (pointing OUT +Z)
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, 0.72);
  arrowShape.lineTo(0.46, 0.14);
  arrowShape.lineTo(0.18, 0.14);
  arrowShape.lineTo(0.18, -0.68);
  arrowShape.lineTo(-0.18, -0.68);
  arrowShape.lineTo(-0.18, 0.14);
  arrowShape.lineTo(-0.46, 0.14);
  arrowShape.closePath();
  const arrowGeo = trackGeo(new THREE.ShapeGeometry(arrowShape));
  arrowGeo.rotateX(-Math.PI / 2);

  [24.4, 30.2].forEach((az) => {
    const entryArrow = new THREE.Mesh(arrowGeo, mats.wallWhite);
    entryArrow.position.set(8.4, 0.156, az);
    roadGroup.add(entryArrow);

    const exitArrow = new THREE.Mesh(arrowGeo, mats.wallWhite);
    exitArrow.rotation.y = Math.PI;
    exitArrow.position.set(14.8, 0.156, az);
    roadGroup.add(exitArrow);
  });

  // Crisp dashed yellow center markings along internal campus road legs
  for (let z = -17.0; z <= 21.5; z += 3.2) {
    const dash = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.16, 0.02, 1.4)),
      mats.roofGold
    );
    dash.position.set(8.4, 0.155, z);
    roadGroup.add(dash);
  }
  for (let x = -50.5; x <= 6.8; x += 3.2) {
    const dash = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.4, 0.02, 0.16)),
      mats.roofGold
    );
    dash.position.set(x, 0.155, -18.8);
    roadGroup.add(dash);
  }
  for (let x = 11.2; x <= 37.6; x += 3.2) {
    const dash = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.4, 0.02, 0.16)),
      mats.roofGold
    );
    dash.position.set(x, 0.155, 19.2);
    roadGroup.add(dash);
  }
  for (let z = -9.8; z <= 17.2; z += 3.2) {
    const dash = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.16, 0.02, 1.4)),
      mats.roofGold
    );
    dash.position.set(37.6, 0.155, z);
    roadGroup.add(dash);
  }
  campusGroup.add(roadGroup);

  // Flagpole & Ceremonial Dais (เสาธงชาติ)
  const flagpoleGroup = new THREE.Group();
  flagpoleGroup.position.set(14.5, 0, 3.5);

  const dais1 = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.2, 0.35, 4.2)),
    mats.wallWhite
  );
  dais1.position.y = 0.18;
  dais1.castShadow = true;
  dais1.receiveShadow = true;
  flagpoleGroup.add(dais1);

  const dais2 = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.6, 0.38, 2.6)),
    mats.trimBlue
  );
  dais2.position.y = 0.54;
  dais2.castShadow = true;
  flagpoleGroup.add(dais2);

  const pole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.11, 0.18, 11.4, 10)),
    mats.poleSilver
  );
  pole.position.y = 6.2;
  pole.castShadow = true;
  flagpoleGroup.add(pole);

  const finial = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.28, 12, 12)),
    mats.roofGold
  );
  finial.position.y = 12.0;
  flagpoleGroup.add(finial);

  // Animated Thai National Flag (multi-segment plane)
  const flagGeo = trackGeo(new THREE.PlaneGeometry(3.2, 2.1, 14, 6));
  flagGeo.translate(1.6, 0, 0);
  const flagBasePositions = new Float32Array(flagGeo.attributes.position.array);
  const flagMesh = new THREE.Mesh(flagGeo, mats.thaiFlagMat);
  flagMesh.position.set(0.1, 10.6, 0);
  flagMesh.castShadow = true;
  flagpoleGroup.add(flagMesh);

  campusGroup.add(flagpoleGroup);
  tagClickable(flagpoleGroup, 'flagpole', clickables);

  // Helper to build realistic Low-Poly Multi-Story Thai School Building
  const buildThaiSchoolBuilding = (opts: {
    id: string;
    floors: number;
    length: number;
    depth: number;
    floorHeight: number;
    roofHeight: number;
    roofMat: THREE.Material;
    trimMat: THREE.Material;
    hasDoublePortico?: boolean;
    openGroundFloor?: boolean;
  }): THREE.Group => {
    const group = new THREE.Group();
    const {
      floors,
      length,
      depth,
      floorHeight,
      roofHeight,
      roofMat,
      trimMat,
      hasDoublePortico,
      openGroundFloor,
    } = opts;
    const totalH = floors * floorHeight;

    // 1. Concrete plinth foundation
    const plinth = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(length + 0.8, 0.45, depth + 0.8)),
      mats.concrete
    );
    plinth.position.y = 0.22;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    const bays = Math.max(4, Math.round(length / 3.2));
    const bayW = length / bays;

    // 2. Main Building Core
    const coreH = openGroundFloor ? totalH - floorHeight : totalH;
    const coreY = openGroundFloor ? 0.45 + floorHeight + coreH / 2 : 0.45 + coreH / 2;
    const core = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(length, coreH, depth - 0.9)),
      mats.wallCream
    );
    core.position.set(0, coreY, -0.35);
    core.castShadow = true;
    core.receiveShadow = true;
    group.add(core);

    // If open ground floor (อาคาร 3 ชั้น: ด้านล่างช่วง 2 ห้องเรียนซ้าย-ขวาเป็นห้องเรียน ตรงกลางเป็นใต้ถุนโล่ง)
    if (openGroundFloor) {
      const sideRoomsW = bayW * 2;
      // Left 2 classrooms
      const leftRooms = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(sideRoomsW, floorHeight, depth - 0.9)),
        mats.wallCream
      );
      leftRooms.position.set(-length / 2 + sideRoomsW / 2, 0.45 + floorHeight / 2, -0.35);
      leftRooms.castShadow = true;
      leftRooms.receiveShadow = true;
      group.add(leftRooms);

      // Right 2 classrooms
      const rightRooms = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(sideRoomsW, floorHeight, depth - 0.9)),
        mats.wallCream
      );
      rightRooms.position.set(length / 2 - sideRoomsW / 2, 0.45 + floorHeight / 2, -0.35);
      rightRooms.castShadow = true;
      rightRooms.receiveShadow = true;
      group.add(rightRooms);

      // Structural back columns across the open center ใต้ถุนโล่ง
      for (let i = 2; i <= bays - 2; i++) {
        const bx = -length / 2 + i * bayW;
        const backCol = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.36, floorHeight, 0.36)),
          trimMat
        );
        backCol.position.set(bx, 0.45 + floorHeight / 2, -depth / 2 + 0.25);
        backCol.castShadow = true;
        group.add(backCol);
      }

      // Cute benches under open central ใต้ถุนโล่ง
      [-2.4, 2.4].forEach((bx) => {
        const bench = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(2.4, 0.5, 1.0)),
          mats.woodWarm
        );
        bench.position.set(bx, 0.7, -0.2);
        bench.castShadow = true;
        group.add(bench);
      });
    }

    // 3. Structural Vertical Columns & Balcony Corridors along front (+Z)
    for (let i = 0; i <= bays; i++) {
      const x = -length / 2 + (length * i) / bays;
      const col = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.36, totalH, 0.4)),
        trimMat
      );
      col.position.set(x, 0.45 + totalH / 2, depth / 2 - 0.15);
      col.castShadow = true;
      group.add(col);
    }

    // Floor slabs, balcony railings & classroom windows on each floor
    for (let f = 0; f < floors; f++) {
      const baseY = 0.45 + f * floorHeight;

      // Balcony walkway + railing on floors > 0 (and slab on every floor)
      const slab = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(length + 0.3, 0.24, depth + 0.35)),
        mats.wallWhite
      );
      slab.position.set(0, baseY + floorHeight - 0.12, 0.15);
      slab.castShadow = true;
      group.add(slab);

      if (f > 0) {
        const rail = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(length, 0.88, 0.18)),
          trimMat
        );
        rail.position.set(0, baseY + 0.44, depth / 2 + 0.05);
        rail.castShadow = true;
        group.add(rail);
      }

      // Ground floor awning/overhang like อาคารจตุพิทย์
      if (f === 0) {
        const awning = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(length + 0.4, 0.16, 1.35)),
          roofMat
        );
        awning.position.set(0, baseY + floorHeight - 0.25, depth / 2 + 0.45);
        awning.rotation.x = 0.22;
        awning.castShadow = true;
        group.add(awning);
      }

      // Glowing classroom windows along front & back
      for (let b = 0; b < bays; b++) {
        // On openGroundFloor ground level (f === 0), only first 2 left & last 2 right bays have classrooms!
        if (openGroundFloor && f === 0 && b >= 2 && b < bays - 2) {
          continue;
        }
        const cx = -length / 2 + (b + 0.5) * bayW;
        const winFront = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(bayW - 0.9, 1.3, 0.12)),
          mats.windowGlowMat
        );
        winFront.position.set(cx, baseY + floorHeight * 0.58, depth / 2 - 0.78);
        group.add(winFront);

        const winBack = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(bayW - 0.9, 1.3, 0.12)),
          mats.windowGlowMat
        );
        winBack.position.set(cx, baseY + floorHeight * 0.58, -depth / 2 + 0.1);
        group.add(winBack);
      }
    }

    // 4. Entrance Porticos (มุขหน้าอาคารสีชมพู-ส้มอ่อนแบบไทย)
    const porticoOffsets = hasDoublePortico ? [-length * 0.32, length * 0.32] : [0];
    porticoOffsets.forEach((px) => {
      const portico = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(3.4, 3.2, 1.6)),
        trimMat
      );
      portico.position.set(px, 0.45 + 1.6, depth / 2 + 0.55);
      portico.castShadow = true;
      group.add(portico);

      const porticoRoof = createGableRoof(1.8, 3.4, 1.0, 0.3, roofMat);
      porticoRoof.rotation.y = Math.PI / 2;
      porticoRoof.position.set(px, 0.45 + 3.2, depth / 2 + 0.6);
      group.add(porticoRoof);
    });

    // 5. Eave fascia & Grand Orange Hipped Roof
    const fascia = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(length + 1.0, 0.28, depth + 1.1)),
      mats.wallWhite
    );
    fascia.position.set(0, 0.45 + totalH + 0.12, 0);
    group.add(fascia);

    const roof = createHipRoof(length, depth, roofHeight, 0.85, roofMat);
    roof.position.set(0, 0.45 + totalH + 0.24, 0);
    group.add(roof);

    tagClickable(group, opts.id, clickables);
    return group;
  };

  const addBuildingRoofSign = (
    building: THREE.Group,
    locationId: string,
    text: string,
    buildingLength: number,
    signH: number,
    floors: number,
    floorHeight: number,
    depth: number,
    roofHeight: number
  ) => {
    const roofLength = buildingLength + 1.7; // full hip roof length including both 0.85m overhangs
    const signW = Math.min(roofLength * 0.62, signH * 3.5);
    const canvasH = 384;
    const canvasW = Math.max(1024, Math.round(canvasH * (signW / signH)));

    const signCanvas = document.createElement('canvas');
    signCanvas.width = canvasW;
    signCanvas.height = canvasH;
    const sCtx = signCanvas.getContext('2d')!;
    sCtx.clearRect(0, 0, canvasW, canvasH);
    sCtx.textAlign = 'center';
    sCtx.textBaseline = 'middle';
    const baseFontSize = 240;
    sCtx.font = `900 ${baseFontSize}px "Prompt", "Kanit", "Sarabun", "Noto Sans Thai", "Tahoma", sans-serif`;

    const measuredW = Math.max(1, sCtx.measureText(text).width);
    const uniformScale = Math.min((canvasW * 0.9) / measuredW, (canvasH * 0.78) / baseFontSize);
    const centerY = canvasH * 0.52;

    sCtx.save();
    sCtx.translate(canvasW / 2, centerY);
    sCtx.scale(uniformScale, uniformScale);

    // Subtle carved recessed edge shadow behind white tiles
    sCtx.fillStyle = 'rgba(68, 18, 6, 0.92)';
    sCtx.fillText(text, 7, 10);
    // Crisp white engraved lettering
    sCtx.lineJoin = 'round';
    sCtx.lineWidth = 8;
    sCtx.strokeStyle = '#ffffff';
    sCtx.strokeText(text, 0, 0);
    sCtx.fillStyle = '#ffffff';
    sCtx.fillText(text, 0, 0);
    sCtx.restore();

    const signTex = trackTex(new THREE.CanvasTexture(signCanvas));
    signTex.colorSpace = THREE.SRGBColorSpace;
    signTex.anisotropy = 4;

    const signGeo = trackGeo(new THREE.PlaneGeometry(signW, signH));
    signGeo.rotateX(-Math.PI / 2);

    const signMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: signTex,
        alphaTest: 0.35,
        roughness: 0.42,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );

    const roofBaseY = 0.45 + floors * floorHeight + 0.24;
    const roofHd = depth / 2 + 0.85;
    const slopeAngle = Math.atan2(roofHeight, roofHd);
    const slopeRatio = 0.36;
    const normalOffset = 0.035;

    const roofSignMesh = new THREE.Mesh(signGeo, signMat);
    roofSignMesh.position.set(
      0,
      roofBaseY + slopeRatio * roofHeight + Math.cos(slopeAngle) * normalOffset,
      (1 - slopeRatio) * roofHd + Math.sin(slopeAngle) * normalOffset
    );
    roofSignMesh.rotation.x = slopeAngle;
    building.add(roofSignMesh);
    tagClickable(roofSignMesh, locationId, clickables);
  };

  // อาคารจตุพิทย์ (Main 4-Story Building, Orange Roof, facing -X onto concrete plaza)
  const jatupit = buildThaiSchoolBuilding({
    id: 'jatupit',
    floors: 4,
    length: 26,
    depth: 8.2,
    floorHeight: 3.1,
    roofHeight: 3.6,
    roofMat: mats.roofOrange,
    trimMat: mats.trimPeach,
    hasDoublePortico: true,
  });
  jatupit.rotation.y = -Math.PI / 2; // +Z local front points to -X (facing plaza & flagpole)
  jatupit.position.set(24, 0, 3);
  campusGroup.add(jatupit);

  // กันสาดด้านหลังอาคาร 4 ชั้น (เริ่มจากห้องที่ 3 z=9.50 ไปจนถึงขอบหลังคาทางเดิน z=-4.10)
  // ลาดเอียงจากระดับชั้น 1 (x=28.0, y=3.43) ยาวถึงด้านนอกหลังคาทางเดิน (x=31.8, y=2.75) หลังคาสีขาว
  // ด้านล่างมีชุดม้าหินอ่อนวางตามขวางเรียงยาวตลอดแนวกันสาด
  const backAwningGroup = new THREE.Group();
  const awningZStart = -4.1;
  const awningZEnd = 9.5;
  const awningLenZ = awningZEnd - awningZStart; // 13.6m (Room 3 to walkway roof)
  const awningCenterZ = (awningZStart + awningZEnd) / 2; // 2.70
  const awningRunX = 31.8 - 28.0; // 3.8m (reaches outer edge of covered walkway roof)
  const awningDropY = 3.43 - 2.75; // 0.68m
  const awningSlopeLen = Math.hypot(awningRunX, awningDropY);
  const awningAngle = Math.atan2(awningDropY, awningRunX);

  const awningWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.46,
      metalness: 0.08,
    })
  );

  const backAwningRoof = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(awningSlopeLen, 0.14, awningLenZ)),
    awningWhiteMat
  );
  backAwningRoof.position.set(
    28.0 + awningRunX / 2,
    3.43 - awningDropY / 2,
    awningCenterZ
  );
  backAwningRoof.rotation.z = -awningAngle;
  backAwningRoof.castShadow = true;
  backAwningRoof.receiveShadow = true;
  backAwningGroup.add(backAwningRoof);

  const backAwningFascia = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.1, 0.16, awningLenZ + 0.04)),
    mats.wallWhite
  );
  backAwningFascia.position.set(31.8, 2.75, awningCenterZ);
  backAwningGroup.add(backAwningFascia);

  // Outer steel posts aligned with Walkway 2 outer post line (x = 31.56) & wall struts
  [-0.7, 2.7, 6.1, 9.4].forEach((bz) => {
    const outerPost = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.75, 6)),
      mats.poleSilver
    );
    outerPost.position.set(31.56, 1.38, bz);
    outerPost.castShadow = true;
    backAwningGroup.add(outerPost);

    const strut = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.6, 0.08, 0.08)),
      mats.poleSilver
    );
    strut.position.set(28.8, 2.84, bz);
    strut.rotation.z = 0.28;
    strut.castShadow = true;
    backAwningGroup.add(strut);
  });

  // Procedural speckled Thai terrazzo/marble texture for marble bench sets
  const marbleCanvas = document.createElement('canvas');
  marbleCanvas.width = 256;
  marbleCanvas.height = 128;
  const mCtx = marbleCanvas.getContext('2d')!;
  mCtx.fillStyle = '#eceae4';
  mCtx.fillRect(0, 0, 256, 128);
  const speckColors = ['#9ca3af', '#cbd5e1', '#6b7280', '#ffffff', '#d6d3d1'];
  for (let i = 0; i < 420; i++) {
    const sx = ((i * 73) % 256);
    const sy = ((i * 47) % 128);
    const sr = (i % 3) + 1;
    mCtx.fillStyle = speckColors[i % speckColors.length];
    mCtx.fillRect(sx, sy, sr, sr);
  }
  const marbleTex = trackTex(new THREE.CanvasTexture(marbleCanvas));
  marbleTex.colorSpace = THREE.SRGBColorSpace;
  marbleTex.wrapS = THREE.RepeatWrapping;
  marbleTex.wrapT = THREE.RepeatWrapping;

  const marbleTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: marbleTex,
      roughness: 0.26,
      metalness: 0.06,
    })
  );
  const marbleLegMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.65,
    })
  );

  // 5 Transverse marble bench sets (ม้าหินอ่อนตามขวาง) running end-to-end under the awning
  const marbleTableTopGeo = trackGeo(new THREE.BoxGeometry(2.35, 0.08, 0.78));
  const marbleTableLegGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.66, 0.56));
  const marbleSeatTopGeo = trackGeo(new THREE.BoxGeometry(2.25, 0.07, 0.36));
  const marbleSeatLegGeo = trackGeo(new THREE.BoxGeometry(0.2, 0.38, 0.28));

  [-2.95, -0.15, 2.65, 5.45, 8.25].forEach((mz) => {
    const setGroup = new THREE.Group();
    setGroup.position.set(30.05, 0.06, mz);

    const tableTop = new THREE.Mesh(marbleTableTopGeo, marbleTopMat);
    tableTop.position.y = 0.7;
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    setGroup.add(tableTop);

    [-0.78, 0.78].forEach((lx) => {
      const tLeg = new THREE.Mesh(marbleTableLegGeo, marbleLegMat);
      tLeg.position.set(lx, 0.33, 0);
      tLeg.castShadow = true;
      setGroup.add(tLeg);
    });

    [-0.66, 0.66].forEach((sz) => {
      const seatTop = new THREE.Mesh(marbleSeatTopGeo, marbleTopMat);
      seatTop.position.set(0, 0.415, sz);
      seatTop.castShadow = true;
      seatTop.receiveShadow = true;
      setGroup.add(seatTop);

      [-0.74, 0.74].forEach((lx) => {
        const sLeg = new THREE.Mesh(marbleSeatLegGeo, marbleLegMat);
        sLeg.position.set(lx, 0.19, sz);
        sLeg.castShadow = true;
        setGroup.add(sLeg);
      });
    });

    backAwningGroup.add(setGroup);
  });

  campusGroup.add(backAwningGroup);
  tagClickable(backAwningGroup, 'jatupit', clickables);

  // สวนหย่อมพร้อมชุดม้าหินอ่อนหน้าอาคาร 4 ชั้น ช่วงห้องที่ 1 ของแต่ละข้าง (ฝั่งใต้ z=-8.65 และฝั่งเหนือ z=14.65)
  const frontGardensGroup = new THREE.Group();
  const fgCurbGeo = trackGeo(new THREE.BoxGeometry(3.6, 0.22, 3.1));
  const fgLawnGeo = trackGeo(new THREE.BoxGeometry(3.32, 0.24, 2.82));
  const fgPadGeo = trackGeo(new THREE.BoxGeometry(1.95, 0.255, 1.78));

  const fgTableTopGeo = trackGeo(new THREE.BoxGeometry(1.52, 0.07, 0.64));
  const fgTableLegGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.62, 0.44));
  const fgSeatTopGeo = trackGeo(new THREE.BoxGeometry(1.46, 0.06, 0.3));
  const fgSeatLegGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.36, 0.24));

  const shrubGeo = trackGeo(new THREE.DodecahedronGeometry(0.38, 0));
  const smallShrubGeo = trackGeo(new THREE.DodecahedronGeometry(0.28, 0));
  const flowerGeo = trackGeo(new THREE.DodecahedronGeometry(0.16, 0));
  const topiaryTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 0.85, 6));
  const topiaryCrownGeo = trackGeo(new THREE.DodecahedronGeometry(0.55, 0));

  const fgShrubMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85, flatShading: true })
  );
  const fgDeepShrubMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.88, flatShading: true })
  );
  const fgTrunkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.9 })
  );
  const flowerMats = [0xf472b6, 0xfacc15, 0xfb7185, 0xc084fc].map((col) =>
    trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.72, flatShading: true }))
  );

  [-8.65, 14.65].forEach((gz, gIdx) => {
    const garden = new THREE.Group();
    garden.position.set(17.65, 0, gz);

    const curb = new THREE.Mesh(fgCurbGeo, mats.wallWhite);
    curb.position.y = 0.11;
    curb.castShadow = true;
    curb.receiveShadow = true;
    garden.add(curb);

    const lawn = new THREE.Mesh(fgLawnGeo, mats.grass);
    lawn.position.y = 0.12;
    lawn.receiveShadow = true;
    garden.add(lawn);

    const pad = new THREE.Mesh(fgPadGeo, mats.concrete);
    pad.position.set(-0.45, 0.1275, 0);
    pad.receiveShadow = true;
    garden.add(pad);

    // Marble table & bench set inside the garden
    const benchSet = new THREE.Group();
    benchSet.position.set(-0.45, 0.255, 0);

    const tTop = new THREE.Mesh(fgTableTopGeo, marbleTopMat);
    tTop.position.y = 0.655;
    tTop.castShadow = true;
    tTop.receiveShadow = true;
    benchSet.add(tTop);

    [-0.48, 0.48].forEach((lx) => {
      const tLeg = new THREE.Mesh(fgTableLegGeo, marbleLegMat);
      tLeg.position.set(lx, 0.31, 0);
      tLeg.castShadow = true;
      benchSet.add(tLeg);
    });

    [-0.54, 0.54].forEach((sz) => {
      const sTop = new THREE.Mesh(fgSeatTopGeo, marbleTopMat);
      sTop.position.set(0, 0.39, sz);
      sTop.castShadow = true;
      sTop.receiveShadow = true;
      benchSet.add(sTop);

      [-0.46, 0.46].forEach((lx) => {
        const sLeg = new THREE.Mesh(fgSeatLegGeo, marbleLegMat);
        sLeg.position.set(lx, 0.18, sz);
        sLeg.castShadow = true;
        benchSet.add(sLeg);
      });
    });

    garden.add(benchSet);

    // Ornamental shrubs, center garden tree & flowers along the building edge & outer corners
    const tTrunk = new THREE.Mesh(topiaryTrunkGeo, fgTrunkMat);
    tTrunk.position.set(1.06, 0.66, 0);
    tTrunk.castShadow = true;
    garden.add(tTrunk);

    const tCrown = new THREE.Mesh(topiaryCrownGeo, fgDeepShrubMat);
    tCrown.position.set(1.06, 1.32, 0);
    tCrown.castShadow = true;
    garden.add(tCrown);

    [-0.82, 0.82].forEach((bz, bIdx) => {
      const bush = new THREE.Mesh(shrubGeo, bIdx === 0 ? fgShrubMat : fgDeepShrubMat);
      bush.position.set(1.08, 0.5, bz);
      bush.castShadow = true;
      garden.add(bush);
    });

    [-1.12, 1.12].forEach((cz) => {
      const cornerBush = new THREE.Mesh(smallShrubGeo, fgShrubMat);
      cornerBush.position.set(-1.26, 0.42, cz);
      cornerBush.castShadow = true;
      garden.add(cornerBush);
    });

    const flowerOffsets: [number, number][] = [
      [0.82, -0.44],
      [0.82, 0.44],
      [-0.82, -1.14],
      [-0.82, 1.14],
    ];
    flowerOffsets.forEach(([fx, fz], fIdx) => {
      const flower = new THREE.Mesh(flowerGeo, flowerMats[(fIdx + gIdx) % flowerMats.length]);
      flower.position.set(fx, 0.34, fz);
      garden.add(flower);
    });

    frontGardensGroup.add(garden);
  });

  campusGroup.add(frontGardensGroup);
  tagClickable(frontGardensGroup, 'jatupit', clickables);

  // =========================================================================
  // 4. LEFT ZONE: FOOTBALL FIELD, CEREMONIAL PAVILION, TRIPITCHAYA (3F), THAWAWIT (2F)
  // =========================================================================
  // Football Field (สนามฟุตบอล) centered in the green grass zone (x = -49.0 .. +2.5 -> midpoint -23.25)
  const footballGroup = new THREE.Group();
  footballGroup.position.set(-23.25, 0, 7);

  // 4-Lane Athletics Running Track (ลู่วิ่งสีเขียวเข้มรอบสนามฟุตบอล) & Curved Football Pitch
  const makeRoundedRectPath = (hw: number, hd: number, r: number, clockwise = false) => {
    const path = new THREE.Path();
    const cr = Math.min(r, hw - 0.01, hd - 0.01);
    if (!clockwise) {
      path.moveTo(-hw + cr, -hd);
      path.lineTo(hw - cr, -hd);
      path.quadraticCurveTo(hw, -hd, hw, -hd + cr);
      path.lineTo(hw, hd - cr);
      path.quadraticCurveTo(hw, hd, hw - cr, hd);
      path.lineTo(-hw + cr, hd);
      path.quadraticCurveTo(-hw, hd, -hw, hd - cr);
      path.lineTo(-hw, -hd + cr);
      path.quadraticCurveTo(-hw, -hd, -hw + cr, -hd);
    } else {
      path.moveTo(-hw + cr, -hd);
      path.quadraticCurveTo(-hw, -hd, -hw, -hd + cr);
      path.lineTo(-hw, hd - cr);
      path.quadraticCurveTo(-hw, hd, -hw + cr, hd);
      path.lineTo(hw - cr, hd);
      path.quadraticCurveTo(hw, hd, hw, hd - cr);
      path.lineTo(hw, -hd + cr);
      path.quadraticCurveTo(hw, -hd, hw - cr, -hd);
      path.lineTo(-hw + cr, -hd);
    }
    return path;
  };

  // Curved football pitch matching the inner curve of the running track (no sharp corners protruding into track)
  const pitchShape = new THREE.Shape(makeRoundedRectPath(18.38, 12.88, 2.43, false).getPoints(16));
  const pitchGeo = trackGeo(
    new THREE.ExtrudeGeometry(pitchShape, { depth: 0.085, bevelEnabled: false, curveSegments: 16 })
  );
  pitchGeo.rotateX(-Math.PI / 2);
  const pitchPosAttr = pitchGeo.attributes.position;
  const pitchUvAttr = pitchGeo.attributes.uv;
  for (let i = 0; i < pitchPosAttr.count; i++) {
    const px = pitchPosAttr.getX(i);
    const pz = pitchPosAttr.getZ(i);
    pitchUvAttr.setXY(i, (px + 18.5) / 37.0, (pz + 13.0) / 26.0);
  }
  pitchUvAttr.needsUpdate = true;

  const pitch = new THREE.Mesh(pitchGeo, mats.footballTurfMat);
  pitch.position.y = 0.01;
  pitch.receiveShadow = true;
  footballGroup.add(pitch);

  const createTrackRingGeo = (
    innerHw: number,
    innerHd: number,
    innerR: number,
    outerHw: number,
    outerHd: number,
    outerR: number,
    thickness = 0
  ) => {
    const outerPath = makeRoundedRectPath(outerHw, outerHd, outerR, false);
    const shape = new THREE.Shape(outerPath.getPoints(16));
    shape.holes.push(makeRoundedRectPath(innerHw, innerHd, innerR, true));

    const geo =
      thickness > 0
        ? new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 16 })
        : new THREE.ShapeGeometry(shape, 16);
    geo.rotateX(-Math.PI / 2);
    return trackGeo(geo);
  };

  // Outer & inner concrete track curbs
  const trackOuterCurb = new THREE.Mesh(
    createTrackRingGeo(21.45, 15.95, 5.5, 21.75, 16.25, 5.8, 0.085),
    mats.concrete
  );
  trackOuterCurb.position.y = 0.01;
  trackOuterCurb.receiveShadow = true;
  footballGroup.add(trackOuterCurb);

  const trackInnerCurb = new THREE.Mesh(
    createTrackRingGeo(18.38, 12.88, 2.43, 18.55, 13.05, 2.6, 0.098),
    mats.concrete
  );
  trackInnerCurb.position.y = 0.01;
  trackInnerCurb.receiveShadow = true;
  footballGroup.add(trackInnerCurb);

  // Light orange synthetic running track surface (width = 2.9m, 4 lanes of 0.725m)
  const runningTrackMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      roughness: 0.74,
      metalness: 0.04,
    })
  );
  const trackSurface = new THREE.Mesh(
    createTrackRingGeo(18.55, 13.05, 2.6, 21.45, 15.95, 5.5, 0.092),
    runningTrackMat
  );
  trackSurface.position.y = 0.01;
  trackSurface.receiveShadow = true;
  footballGroup.add(trackSurface);

  // Crisp white lane markings (inner, 3 lane dividers, outer)
  const trackLineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  [0.03, 0.725, 1.45, 2.175, 2.86].forEach((offset) => {
    const lineMesh = new THREE.Mesh(
      createTrackRingGeo(
        18.55 + offset - 0.025,
        13.05 + offset - 0.025,
        2.6 + offset - 0.025,
        18.55 + offset + 0.025,
        13.05 + offset + 0.025,
        2.6 + offset + 0.025,
        0
      ),
      trackLineMat
    );
    lineMesh.position.y = 0.106;
    footballGroup.add(lineMesh);
  });

  // White finish line & sprint check strip along East (+Z) home straight in front of bleachers
  const finishLine = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.16, 2.86)),
    trackLineMat
  );
  finishLine.rotation.x = -Math.PI / 2;
  finishLine.position.set(0, 0.108, 14.5);
  footballGroup.add(finishLine);

  [-8.0, 8.0].forEach((sx) => {
    const startMark = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.09, 2.86)),
      trackLineMat
    );
    startMark.rotation.x = -Math.PI / 2;
    startMark.position.set(sx, 0.108, 14.5);
    footballGroup.add(startMark);
  });

  // Two 3D Low-Poly Football Goals (East-West or Left-Right on pitch)
  [-15.8, 15.8].forEach((gx) => {
    const goalGroup = new THREE.Group();
    goalGroup.position.set(gx, 0.08, 0);
    const dir = gx < 0 ? -1 : 1;

    // Left/Right uprights & crossbar
    [-2.4, 2.4].forEach((gz) => {
      const post = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 2.0, 8)),
        mats.wallWhite
      );
      post.position.set(0, 1.0, gz);
      post.castShadow = true;
      goalGroup.add(post);

      const backSupport = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.1, 0.08, 0.08)),
        mats.wallWhite
      );
      backSupport.position.set(dir * 0.55, 0.05, gz);
      goalGroup.add(backSupport);
    });

    const crossbar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 4.9, 8)),
      mats.wallWhite
    );
    crossbar.rotation.x = Math.PI / 2;
    crossbar.position.set(0, 2.0, 0);
    crossbar.castShadow = true;
    goalGroup.add(crossbar);

    const netBox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.0, 1.9, 4.7)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.25,
          roughness: 0.9,
        })
      )
    );
    netBox.position.set(dir * 0.5, 1.0, 0);
    goalGroup.add(netBox);

    footballGroup.add(goalGroup);
  });

  // 6 Blue Bleachers moved further back along the East (+Z) side (3 per side),
  // aligned on the exact same row as the 7-flagpole sports plaza
  [-15.8, -11.4, -7.0, 7.0, 11.4, 15.8].forEach((bx) => {
    const bleacher = new THREE.Group();
    bleacher.position.set(bx, 0.05, 17.4);
    for (let step = 0; step < 3; step++) {
      const tier = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(3.8, 0.35, 0.65)),
        mats.bleacherBlue
      );
      tier.position.set(0, 0.18 + step * 0.35, step * 0.55);
      tier.castShadow = true;
      bleacher.add(tier);
    }
    footballGroup.add(bleacher);
  });

  campusGroup.add(footballGroup);
  tagClickable(footballGroup, 'football', clickables);

  // 7-Flagpole Sports Plaza (ลานเสาธงกีฬา 7 ต้น) aligned on the exact same row (world z = 24.95)
  // Center: Thai National Flag; Left 3: Pink, Red, Green; Right 3: Orange, Sky Blue, Purple
  const sportsFlagsGroup = new THREE.Group();
  sportsFlagsGroup.position.set(-23.25, 0, 24.95);

  const sportsApron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.6, 0.14, 2.4)),
    mats.concrete
  );
  sportsApron.position.y = 0.07;
  sportsApron.receiveShadow = true;
  sportsFlagsGroup.add(sportsApron);

  const sportsFrontStep = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.8, 0.14, 0.5)),
    mats.trimBlue
  );
  sportsFrontStep.position.set(0, 0.07, -1.45);
  sportsFrontStep.receiveShadow = true;
  sportsFlagsGroup.add(sportsFrontStep);

  const sportsDais = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(8.8, 0.32, 1.75)),
    mats.wallWhite
  );
  sportsDais.position.y = 0.28;
  sportsDais.castShadow = true;
  sportsDais.receiveShadow = true;
  sportsFlagsGroup.add(sportsDais);

  const sportsDaisTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(8.92, 0.08, 1.84)),
    mats.trimBlue
  );
  sportsDaisTrim.position.y = 0.42;
  sportsFlagsGroup.add(sportsDaisTrim);

  const centerPedestal = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.15, 0.24, 1.15)),
    mats.wallWhite
  );
  centerPedestal.position.set(0, 0.56, 0);
  centerPedestal.castShadow = true;
  centerPedestal.receiveShadow = true;
  sportsFlagsGroup.add(centerPedestal);

  const sportsFlags: AnimatedFlagRef[] = [];
  const sportsPoleSpecs: { x: number; isThai: boolean; color?: number }[] = [
    { x: -3.6, isThai: false, color: 0xec4899 }, // ชมพู (Pink)
    { x: -2.4, isThai: false, color: 0xef4444 }, // แดง (Red)
    { x: -1.2, isThai: false, color: 0x22c55e }, // เขียว (Green)
    { x: 0.0, isThai: true },                    // ธงชาติ (Thai National Flag)
    { x: 1.2, isThai: false, color: 0xf97316 },  // ส้ม (Orange)
    { x: 2.4, isThai: false, color: 0x38bdf8 },  // ฟ้า (Sky Blue)
    { x: 3.6, isThai: false, color: 0xa855f7 },  // ม่วง (Purple)
  ];

  const poleCollarGeo = trackGeo(new THREE.CylinderGeometry(0.13, 0.16, 0.14, 8));
  const centerPoleGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.095, 8.2, 10));
  const sidePoleGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.075, 6.4, 10));
  const centerFinialGeo = trackGeo(new THREE.SphereGeometry(0.16, 10, 10));
  const sideFinialGeo = trackGeo(new THREE.SphereGeometry(0.12, 10, 10));

  sportsPoleSpecs.forEach((spec, idx) => {
    const baseH = spec.isThai ? 0.68 : 0.44;
    const poleH = spec.isThai ? 8.2 : 6.4;

    const collar = new THREE.Mesh(poleCollarGeo, mats.darkSteel);
    collar.position.set(spec.x, baseH + 0.07, 0);
    sportsFlagsGroup.add(collar);

    const poleMesh = new THREE.Mesh(
      spec.isThai ? centerPoleGeo : sidePoleGeo,
      mats.poleSilver
    );
    poleMesh.position.set(spec.x, baseH + poleH / 2, 0);
    poleMesh.castShadow = true;
    sportsFlagsGroup.add(poleMesh);

    const finialMesh = new THREE.Mesh(
      spec.isThai ? centerFinialGeo : sideFinialGeo,
      mats.roofGold
    );
    finialMesh.position.set(spec.x, baseH + poleH + 0.08, 0);
    sportsFlagsGroup.add(finialMesh);

    const flagW = spec.isThai ? 1.55 : 1.05;
    const flagH = spec.isThai ? 1.02 : 0.72;
    const flagGeo = trackGeo(new THREE.PlaneGeometry(flagW, flagH, 10, 4));
    flagGeo.translate(flagW / 2, 0, 0);
    const basePositions = new Float32Array(flagGeo.attributes.position.array);

    const flagMat = spec.isThai
      ? mats.thaiFlagMat
      : trackMat(
          new THREE.MeshStandardMaterial({
            color: spec.color,
            side: THREE.DoubleSide,
            roughness: 0.62,
          })
        );

    const sFlagMesh = new THREE.Mesh(flagGeo, flagMat);
    sFlagMesh.position.set(spec.x, baseH + poleH - flagH / 2 - 0.14, 0);
    sFlagMesh.rotation.y = Math.PI * 0.25;
    sFlagMesh.castShadow = true;
    sportsFlagsGroup.add(sFlagMesh);

    sportsFlags.push({
      mesh: sFlagMesh,
      basePositions,
      width: flagW,
      phase: idx * 0.65,
    });
  });

  campusGroup.add(sportsFlagsGroup);
  tagClickable(sportsFlagsGroup, 'sports_flags', clickables);

  // ศาลาพลังสุข (เลื่อนไปทางทิศตะวันตกชิดขอบถนนภายในโรงเรียน z = -17.1 เพื่อเว้นทางลู่วิ่งรอบสนามฟุตบอล)
  const salaGroup = new THREE.Group();
  salaGroup.position.set(-26, 0, -14.25);

  const salaBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(8.6, 0.7, 5.4)),
    mats.wallCream
  );
  salaBase.position.y = 0.35;
  salaBase.castShadow = true;
  salaBase.receiveShadow = true;
  salaGroup.add(salaBase);

  const salaStep = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.8, 0.35, 1.0)),
    mats.trimPeach
  );
  salaStep.position.set(0, 0.18, 3.0);
  salaGroup.add(salaStep);

  // Connecting concrete pad from Sala steps straight to the running track curb
  const salaTrackApron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.8, 0.08, 1.85)),
    mats.concrete
  );
  salaTrackApron.position.set(0, 0.03, 4.25);
  salaTrackApron.receiveShadow = true;
  salaGroup.add(salaTrackApron);

  // 6 Thai Pavilion Pillars + Yellow/Gold Railings
  [-3.6, 0, 3.6].forEach((sx) => {
    [-2.0, 2.0].forEach((sz) => {
      const pillar = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.18, 0.2, 3.1, 8)),
        mats.wallWhite
      );
      pillar.position.set(sx, 2.2, sz);
      pillar.castShadow = true;
      salaGroup.add(pillar);
    });
  });

  // Side railings
  [-2.0, 2.0].forEach((sz, idx) => {
    if (idx === 1) {
      // Front has central opening
      [-2.3, 2.3].forEach((rx) => {
        const rail = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(2.4, 0.75, 0.16)),
          mats.roofGold
        );
        rail.position.set(rx, 1.08, sz);
        salaGroup.add(rail);
      });
    } else {
      const rail = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(7.2, 0.75, 0.16)),
        mats.roofGold
      );
      rail.position.set(0, 1.08, sz);
      salaGroup.add(rail);
    }
  });

  // Interior warm lamp inside pavilion
  const salaLamp = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.28, 8, 8)),
    mats.lampBulbMat
  );
  salaLamp.position.set(0, 3.4, 0);
  salaGroup.add(salaLamp);

  // Tiered Thai Orange Roof + Gold Chofah Ridge
  const salaRoof1 = createGableRoof(8.8, 5.6, 2.1, 0.65, mats.roofOrange);
  salaRoof1.position.set(0, 3.75, 0);
  salaGroup.add(salaRoof1);

  const salaRidge = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.3, 0.22, 0.26)),
    mats.roofGold
  );
  salaRidge.position.set(0, 5.9, 0);
  salaGroup.add(salaRidge);

  [-5.1, 5.1].forEach((fx) => {
    const chofah = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.22, 0.95, 4)),
      mats.roofGold
    );
    chofah.position.set(fx, 6.25, 0);
    chofah.rotation.z = fx < 0 ? 0.35 : -0.35;
    salaGroup.add(chofah);
  });

  campusGroup.add(salaGroup);
  tagClickable(salaGroup, 'sala', clickables);

  // อาคารตรีพิชญา 3 ชั้น (ขยับไปทางทิศตะวันตกให้ด้านหน้าตรงแนวทางเดินเชื่อมอาคาร z = -25.0)
  const tripitchaya = buildThaiSchoolBuilding({
    id: 'tripitchaya',
    floors: 3,
    length: 27,
    depth: 7.6,
    floorHeight: 3.1,
    roofHeight: 3.1,
    roofMat: mats.roofOrange,
    trimMat: mats.trimPeach,
    hasDoublePortico: true,
    openGroundFloor: true,
  });
  tripitchaya.position.set(-14, 0, -29.2);

  // ใต้ถุนโล่งอาคาร 3 ชั้น ช่องแรกทางด้านทิศเหนือ (Bay 5): ชุดม้าหินอ่อนวางเรียงแนวขวางไปทางทิศตะวันตก (-Z)
  const tpBayW = 27 / 8; // 3.375m per bay (8 bays total; bays 6-7 right/north classrooms, bay 5 = first open bay from north)
  const tpFirstOpenBayX = -27 / 2 + 5.5 * tpBayW; // +5.0625m local X
  const tpMarbleTableTopGeo = trackGeo(new THREE.BoxGeometry(2.05, 0.08, 0.74));
  const tpMarbleTableLegGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.66, 0.52));
  const tpMarbleSeatTopGeo = trackGeo(new THREE.BoxGeometry(1.96, 0.07, 0.34));
  const tpMarbleSeatLegGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.38, 0.26));

  [1.55, -0.55, -2.65].forEach((mz) => {
    const setGroup = new THREE.Group();
    setGroup.position.set(tpFirstOpenBayX, 0.45, mz);

    const tableTop = new THREE.Mesh(tpMarbleTableTopGeo, marbleTopMat);
    tableTop.position.y = 0.7;
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    setGroup.add(tableTop);

    [-0.68, 0.68].forEach((lx) => {
      const tLeg = new THREE.Mesh(tpMarbleTableLegGeo, marbleLegMat);
      tLeg.position.set(lx, 0.33, 0);
      tLeg.castShadow = true;
      setGroup.add(tLeg);
    });

    [-0.62, 0.62].forEach((sz) => {
      const seatTop = new THREE.Mesh(tpMarbleSeatTopGeo, marbleTopMat);
      seatTop.position.set(0, 0.415, sz);
      seatTop.castShadow = true;
      seatTop.receiveShadow = true;
      setGroup.add(seatTop);

      [-0.64, 0.64].forEach((lx) => {
        const sLeg = new THREE.Mesh(tpMarbleSeatLegGeo, marbleLegMat);
        sLeg.position.set(lx, 0.19, sz);
        sLeg.castShadow = true;
        setGroup.add(sLeg);
      });
    });

    tripitchaya.add(setGroup);
    tagClickable(setGroup, 'tripitchaya', clickables);
  });

  campusGroup.add(tripitchaya);

  // อาคารทวาวิทย์ 2 ชั้น (ขยับไปทางทิศตะวันตกในแนวเดียวกับอาคาร 3 ชั้น)
  const thawawit = buildThaiSchoolBuilding({
    id: 'thawawit',
    floors: 2,
    length: 14.5,
    depth: 7.0,
    floorHeight: 3.1,
    roofHeight: 2.6,
    roofMat: mats.roofRedOrange,
    trimMat: mats.trimBlue,
    hasDoublePortico: false,
  });
  thawawit.position.set(-38.5, 0, -28.9);
  addBuildingRoofSign(thawawit, 'thawawit', 'MP126', 14.5, 2.6, 2, 3.1, 7.0, 2.6);

  campusGroup.add(thawawit);

  // พื้นที่ป่าและสวนป่าร่มรื่น (ด้านหลังอาคาร 2 ชั้น และฝั่งซ้ายของอาคาร 3 ชั้น)
  const forestGroup = new THREE.Group();

  // Woodland mossy floor pad behind 2-story & left side of 3-story building
  const forestPad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(25.5, 0.08, 15.6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x4e8c3d, roughness: 0.95, flatShading: true }))
  );
  forestPad.position.set(-33.75, 0.01, -42.0);
  forestPad.receiveShadow = true;
  forestGroup.add(forestPad);

  // Subtle darker moss patches for woodland depth
  [
    { x: -39.0, z: -39.0, r: 4.5 },
    { x: -27.5, z: -44.5, r: 4.2 },
  ].forEach((mp) => {
    const patch = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(mp.r, mp.r * 1.05, 0.06, 8)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x3f7831, roughness: 0.96, flatShading: true }))
    );
    patch.position.set(mp.x, 0.04, mp.z);
    patch.receiveShadow = true;
    forestGroup.add(patch);
  });

  // Stepping-stone woodland trail & nature bench
  [
    [-23.5, -36.5],
    [-26.2, -38.4],
    [-29.0, -40.2],
    [-32.0, -40.8],
    [-34.2, -39.2],
    [-35.4, -37.2],
  ].forEach(([sx, sz]) => {
    const stone = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.55, 0.62, 0.1, 7)),
      mats.concrete
    );
    stone.position.set(sx, 0.07, sz);
    stone.receiveShadow = true;
    forestGroup.add(stone);
  });

  const forestBench = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.2, 0.45, 0.75)),
    mats.woodWarm
  );
  forestBench.position.set(-31.5, 0.25, -38.8);
  forestBench.rotation.y = 0.25;
  forestBench.castShadow = true;
  forestGroup.add(forestBench);

  // Fallen log & woodland boulders
  const fallenLog = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 3.2, 6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 }))
  );
  fallenLog.rotation.z = Math.PI / 2;
  fallenLog.rotation.y = 0.42;
  fallenLog.position.set(-26.5, 0.26, -45.5);
  fallenLog.castShadow = true;
  forestGroup.add(fallenLog);

  const rockMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88, flatShading: true }));
  [
    [-44.8, -41.5, 0.65],
    [-33.8, -46.8, 0.75],
    [-24.0, -40.8, 0.55],
  ].forEach(([rx, rz, rs]) => {
    const rock = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(rs, 0)), rockMat);
    rock.position.set(rx, rs * 0.45, rz);
    rock.castShadow = true;
    forestGroup.add(rock);
  });

  // Open woodland grove Low-Poly Trees & Bushes (spaced cleanly around the East-West Veg Dome)
  const fTrunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6f4226, roughness: 0.92 }));
  const fLeafColors = [0x2d7a38, 0x3a9244, 0x1e622d, 0x4aa851];
  const fLeafMats = fLeafColors.map((col) =>
    trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.86, flatShading: true }))
  );

  const forestTreeSpecs: { x: number; z: number; s: number; pine: boolean }[] = [
    { x: -45.2, z: -38.0, s: 1.35, pine: false },
    { x: -44.6, z: -46.2, s: 1.45, pine: true },
    { x: -34.2, z: -48.0, s: 1.4, pine: false },
    { x: -32.2, z: -44.8, s: 1.5, pine: true },
    { x: -29.5, z: -37.2, s: 1.3, pine: false },
    { x: -25.0, z: -46.5, s: 1.4, pine: true },
    { x: -23.0, z: -39.2, s: 1.25, pine: false },
  ];

  forestTreeSpecs.forEach((ft, idx) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(ft.x, 0.04, ft.z);
    tGroup.scale.setScalar(ft.s);
    const lMat = fLeafMats[idx % fLeafMats.length];

    const trunk = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.16, 0.28, 2.2, 6)),
      fTrunkMat
    );
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    tGroup.add(trunk);

    if (ft.pine) {
      const cone1 = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.35, 2.3, 6)), lMat);
      cone1.position.y = 2.6;
      cone1.castShadow = true;
      tGroup.add(cone1);
      const cone2 = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.95, 1.9, 6)), lMat);
      cone2.position.y = 3.85;
      cone2.castShadow = true;
      tGroup.add(cone2);
    } else {
      const crown1 = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(1.35, 0)), lMat);
      crown1.position.y = 2.9;
      crown1.castShadow = true;
      tGroup.add(crown1);
      const crown2 = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.95, 0)), lMat);
      crown2.position.set(0.25, 3.9, -0.15);
      crown2.castShadow = true;
      tGroup.add(crown2);
    }

    forestGroup.add(tGroup);
  });

  // Undergrowth bushes scattered lightly across the forest floor
  [
    [-44.5, -42.0],
    [-32.5, -40.2],
    [-25.5, -42.8],
  ].forEach(([bx, bz], idx) => {
    const bush = new THREE.Mesh(
      trackGeo(new THREE.DodecahedronGeometry(0.58, 0)),
      fLeafMats[(idx + 1) % fLeafMats.length]
    );
    bush.position.set(bx, 0.35, bz);
    bush.castShadow = true;
    forestGroup.add(bush);
  });

  campusGroup.add(forestGroup);
  tagClickable(forestGroup, 'forest', clickables);

  // โดมปลูกผัก (กึ่งกลางระหว่างอาคาร 2 ชั้น z=-32.8 กับรั้วด้านหลัง z=-52.5 -> z=-42.65 วางตัวแนวตะวันออก-ตะวันตก)
  const vegDomeGroup = new THREE.Group();
  vegDomeGroup.position.set(-38.5, 0, -42.65);
  vegDomeGroup.rotation.y = Math.PI / 2;

  // Concrete pad foundation
  const domePad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(8.6, 0.25, 5.2)),
    mats.concrete
  );
  domePad.position.y = 0.12;
  domePad.receiveShadow = true;
  vegDomeGroup.add(domePad);

  // Low masonry side curbs under the arch
  [-2.25, 2.25].forEach((dz) => {
    const curb = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(7.8, 0.55, 0.22)),
      mats.wallWhite
    );
    curb.position.set(0, 0.52, dz);
    curb.castShadow = true;
    vegDomeGroup.add(curb);
  });

  // 2 Internal raised vegetable beds with lush leafy crops
  const domeSoilMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.95 }));
  const domeCropMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.82, flatShading: true }));
  [-0.95, 0.95].forEach((bz) => {
    const bed = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(6.4, 0.28, 1.1)),
      mats.woodWarm
    );
    bed.position.set(0, 0.38, bz);
    vegDomeGroup.add(bed);

    const soil = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(6.1, 0.24, 0.88)),
      domeSoilMat
    );
    soil.position.set(0, 0.44, bz);
    vegDomeGroup.add(soil);

    for (let cx = -2.6; cx <= 2.61; cx += 0.65) {
      const veg = new THREE.Mesh(
        trackGeo(new THREE.DodecahedronGeometry(0.24, 0)),
        domeCropMat
      );
      veg.position.set(cx, 0.68, bz);
      vegDomeGroup.add(veg);
    }
  });

  // Translucent arched tunnel dome shell (spanning X, arching over Z)
  const domeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.56,
      roughness: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const domeShell = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(2.3, 2.3, 7.6, 14, 1, false, 0, Math.PI)),
    domeMat
  );
  domeShell.rotation.z = Math.PI / 2;
  domeShell.position.y = 0.78;
  vegDomeGroup.add(domeShell);

  // Curved steel structural arch ribs along the dome
  [-3.8, -1.9, 0, 1.9, 3.8].forEach((rx) => {
    const rib = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(2.32, 0.06, 6, 14, Math.PI)),
      mats.poleSilver
    );
    rib.rotation.y = Math.PI / 2;
    rib.position.set(rx, 0.78, 0);
    rib.castShadow = true;
    vegDomeGroup.add(rib);
  });

  // Warm interior grow-light bulb for night illumination
  const domeBulb = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.2, 8, 8)),
    mats.lampBulbMat
  );
  domeBulb.position.set(0, 2.65, 0);
  vegDomeGroup.add(domeBulb);

  campusGroup.add(vegDomeGroup);
  tagClickable(vegDomeGroup, 'veg_dome', clickables);

  // สนามวอลเลย์บอลทรายหาด (ด้านหลังอาคาร 3 ชั้น — ขยับมาทางทิศเหนือให้ขอบสนาม x=-0.5 พอดีกับขอบอาคาร 3 ชั้น)
  const beachVolleyballGroup = new THREE.Group();
  beachVolleyballGroup.position.set(-7.5, 0, -39.2);

  // Outer concrete curb border
  const bvCurb = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(14.0, 0.24, 8.2)),
    mats.concrete
  );
  bvCurb.position.y = 0.08;
  bvCurb.receiveShadow = true;
  beachVolleyballGroup.add(bvCurb);

  // Golden sand court surface with procedural boundary lines
  const bvSand = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(13.2, 0.2, 7.4)),
    mats.beachSandMat
  );
  bvSand.position.y = 0.14;
  bvSand.receiveShadow = true;
  beachVolleyballGroup.add(bvSand);

  // Net Posts across middle (x = 0)
  [-3.2, 3.2].forEach((nz) => {
    const post = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 2.55, 8)),
      mats.poleSilver
    );
    post.position.set(0, 1.45, nz);
    post.castShadow = true;
    beachVolleyballGroup.add(post);

    const pad = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.13, 0.13, 1.4, 8)),
      mats.trimBlue
    );
    pad.position.set(0, 0.95, nz);
    beachVolleyballGroup.add(pad);
  });

  // Net mesh & white top/bottom tapes
  const bvNet = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.05, 0.95, 6.2)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.45,
        roughness: 0.85,
      })
    )
  );
  bvNet.position.set(0, 2.05, 0);
  beachVolleyballGroup.add(bvNet);

  const bvTopTape = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.08, 0.1, 6.35)),
    mats.wallWhite
  );
  bvTopTape.position.set(0, 2.54, 0);
  beachVolleyballGroup.add(bvTopTape);

  const bvBotTape = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.07, 0.07, 6.35)),
    mats.wallWhite
  );
  bvBotTape.position.set(0, 1.58, 0);
  beachVolleyballGroup.add(bvBotTape);

  // Beach Volleyball sitting on the sand
  const vBall = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.22, 10, 10)),
    mats.roofGold
  );
  vBall.position.set(1.6, 0.44, 0.8);
  vBall.castShadow = true;
  beachVolleyballGroup.add(vBall);

  // Small wooden players' bench & referee chair beside the court
  const bvBench = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.8, 0.42, 0.7)),
    mats.woodWarm
  );
  bvBench.position.set(-3.2, 0.32, 4.45);
  bvBench.castShadow = true;
  beachVolleyballGroup.add(bvBench);

  const refStand = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.75, 1.65, 0.75)),
    mats.poleSilver
  );
  refStand.position.set(0, 0.92, -4.35);
  refStand.castShadow = true;
  beachVolleyballGroup.add(refStand);

  campusGroup.add(beachVolleyballGroup);
  tagClickable(beachVolleyballGroup, 'beach_volleyball', clickables);

  // หอพระ "หลวงปู่ปากแดง" ด้านหลังอาคาร 3 ชั้น ช่วงห้องที่ 3 กึ่งกลางระหว่างอาคารเรียนกับกำแพงด้านหลัง (z = -42.75) หันหน้าไปทางทิศตะวันออก (+Z)
  const shrinePakDaengGroup = new THREE.Group();
  shrinePakDaengGroup.position.set(-18.5, 0, -42.75);

  // Concrete approach walkway connecting back of 3-story building (z = -33.4) to shrine front steps (z = -40.25)
  const pdWalkway = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.0, 0.08, 7.1)),
    mats.concrete
  );
  pdWalkway.position.set(0, 0.03, 5.9);
  pdWalkway.receiveShadow = true;
  shrinePakDaengGroup.add(pdWalkway);

  // Raised concrete terrace pad & front steps facing East (+Z)
  const pdTerrace = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.4, 0.34, 4.8)),
    mats.concrete
  );
  pdTerrace.position.y = 0.17;
  pdTerrace.receiveShadow = true;
  pdTerrace.castShadow = true;
  shrinePakDaengGroup.add(pdTerrace);

  [
    { z: 2.65, y: 0.22, h: 0.22 },
    { z: 3.1, y: 0.11, h: 0.12 },
  ].forEach((st) => {
    const step = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.2, st.h, 0.48)),
      mats.trimPeach
    );
    step.position.set(0, st.y, st.z);
    step.receiveShadow = true;
    shrinePakDaengGroup.add(step);
  });

  // Elevated cream-white shrine platform
  const pdPlinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.0, 0.56, 3.0)),
    mats.wallWhite
  );
  pdPlinth.position.y = 0.34 + 0.28;
  pdPlinth.castShadow = true;
  pdPlinth.receiveShadow = true;
  shrinePakDaengGroup.add(pdPlinth);

  // 4 Gold pavilion columns
  [-1.18, 1.18].forEach((sx) => {
    [-1.18, 1.18].forEach((sz) => {
      const col = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 2.25, 8)),
        mats.roofGold
      );
      col.position.set(sx, 0.9 + 1.125, sz);
      col.castShadow = true;
      shrinePakDaengGroup.add(col);
    });
  });

  // Gold side & rear railings (leaving East +Z front entrance completely open)
  [-1.18, 1.18].forEach((sx) => {
    const sideRail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 0.55, 2.3)),
      mats.roofGold
    );
    sideRail.position.set(sx, 1.18, 0);
    shrinePakDaengGroup.add(sideRail);
  });
  const backRail = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.36, 0.95, 0.16)),
    mats.wallCream
  );
  backRail.position.set(0, 1.38, -1.18);
  backRail.castShadow = true;
  shrinePakDaengGroup.add(backRail);

  // Ornate altar pedestal & seated Luang Pu Pak Daeng statue facing East (+Z)
  const pdAltar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.3, 0.42, 1.0)),
    mats.roofGold
  );
  pdAltar.position.set(0, 1.11, -0.35);
  pdAltar.castShadow = true;
  shrinePakDaengGroup.add(pdAltar);

  const pdRobeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.6 }));
  const pdSkinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.55 }));
  const pdRedLipMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 }));

  // Seated monk crossed legs + saffron robe torso + head + distinctive red lips
  const pdBaseLegs = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.76, 0.24, 0.52)),
    pdRobeMat
  );
  pdBaseLegs.position.set(0, 1.44, -0.32);
  pdBaseLegs.castShadow = true;
  shrinePakDaengGroup.add(pdBaseLegs);

  const pdTorso = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.22, 0.28, 0.54, 8)),
    pdRobeMat
  );
  pdTorso.position.set(0, 1.82, -0.35);
  pdTorso.castShadow = true;
  shrinePakDaengGroup.add(pdTorso);

  const pdHead = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.18, 10, 10)),
    pdSkinMat
  );
  pdHead.position.set(0, 2.22, -0.34);
  pdHead.castShadow = true;
  shrinePakDaengGroup.add(pdHead);

  const pdLips = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.08, 0.03, 0.04)),
    pdRedLipMat
  );
  pdLips.position.set(0, 2.17, -0.17);
  shrinePakDaengGroup.add(pdLips);

  // Offering table with floral vases & incense pot in front (+Z)
  const pdOfferTable = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.15, 0.32, 0.42)),
    mats.woodWarm
  );
  pdOfferTable.position.set(0, 1.06, 0.55);
  pdOfferTable.castShadow = true;
  shrinePakDaengGroup.add(pdOfferTable);

  [-0.36, 0.36].forEach((vx) => {
    const vase = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 0.22, 6)),
      mats.roofGold
    );
    vase.position.set(vx, 1.33, 0.55);
    shrinePakDaengGroup.add(vase);
  });

  // Warm interior lamp
  const pdLamp = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.18, 8, 8)),
    mats.lampBulbMat
  );
  pdLamp.position.set(0, 2.95, 0);
  shrinePakDaengGroup.add(pdLamp);

  // Thai gable roof oriented East-West (gable pediment facing +Z East) + gold ridge & chofah
  const pdRoof = createGableRoof(3.3, 3.4, 1.45, 0.45, mats.roofOrange);
  pdRoof.rotation.y = Math.PI / 2;
  pdRoof.position.set(0, 3.15, 0);
  shrinePakDaengGroup.add(pdRoof);

  const pdRidge = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.2, 0.16, 3.85)),
    mats.roofGold
  );
  pdRidge.position.set(0, 4.66, 0);
  shrinePakDaengGroup.add(pdRidge);

  [-1.92, 1.92].forEach((cz) => {
    const pdChofah = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.16, 0.72, 4)),
      mats.roofGold
    );
    pdChofah.position.set(0, 4.95, cz);
    pdChofah.rotation.x = cz > 0 ? 0.32 : -0.32;
    shrinePakDaengGroup.add(pdChofah);
  });

  // Crisp Thai nameplate sign "หลวงปู่ปากแดง" mounted on front (+Z) eave beam
  const pdSignCanvas = document.createElement('canvas');
  pdSignCanvas.width = 512;
  pdSignCanvas.height = 128;
  const pdCtx = pdSignCanvas.getContext('2d');
  if (pdCtx) {
    pdCtx.fillStyle = '#450a0a';
    pdCtx.fillRect(0, 0, 512, 128);
    pdCtx.strokeStyle = '#fbbf24';
    pdCtx.lineWidth = 10;
    pdCtx.strokeRect(8, 8, 496, 112);

    pdCtx.fillStyle = '#fde68a';
    pdCtx.font = 'bold 52px "Prompt", "Kanit", "Sarabun", sans-serif';
    pdCtx.textAlign = 'center';
    pdCtx.textBaseline = 'middle';
    pdCtx.fillText('หอพระหลวงปู่ปากแดง', 256, 66);
  }
  const pdSignTex = trackTex(new THREE.CanvasTexture(pdSignCanvas));
  pdSignTex.colorSpace = THREE.SRGBColorSpace;
  pdSignTex.anisotropy = 4;

  const pdSignBoard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.65, 0.62, 0.12)),
    [
      mats.roofGold,
      mats.roofGold,
      mats.roofGold,
      mats.roofGold,
      trackMat(
        new THREE.MeshStandardMaterial({
          map: pdSignTex,
          emissiveMap: pdSignTex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.28,
          roughness: 0.42,
        })
      ),
      mats.roofGold,
    ]
  );
  pdSignBoard.position.set(0, 3.12, 2.08);
  pdSignBoard.castShadow = true;
  shrinePakDaengGroup.add(pdSignBoard);

  // Lush shade trees directly behind the shrine (-Z side, ด้านหลังหอพระติดกับต้นไม้)
  const pdTrunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6f4226, roughness: 0.92 }));
  const pdLeafMatMain = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x228b22, roughness: 0.85, flatShading: true })
  );
  const pdLeafMatAlt = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2e9e44, roughness: 0.85, flatShading: true })
  );

  [
    { x: 0, z: -3.95, scale: 1.42, alt: false },
    { x: -2.0, z: -5.45, scale: 1.28, alt: true },
    { x: 2.0, z: -5.25, scale: 1.32, alt: false },
  ].forEach((tree) => {
    const tNode = new THREE.Group();
    tNode.position.set(tree.x, 0, tree.z);
    tNode.scale.setScalar(tree.scale);

    const trunk = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.18, 0.3, 2.25, 6)),
      pdTrunkMat
    );
    trunk.position.y = 1.12;
    trunk.castShadow = true;
    tNode.add(trunk);

    const leafMat = tree.alt ? pdLeafMatAlt : pdLeafMatMain;
    const crownLow = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(1.48, 0)), leafMat);
    crownLow.position.y = 2.95;
    crownLow.castShadow = true;
    tNode.add(crownLow);

    const crownHigh = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(1.05, 0)), leafMat);
    crownHigh.position.set(0.18, 4.0, -0.12);
    crownHigh.castShadow = true;
    tNode.add(crownHigh);

    shrinePakDaengGroup.add(tNode);
  });

  // Low decorative bushes nestled directly behind the terrace wall
  [-1.35, 1.35].forEach((bx) => {
    const rearBush = new THREE.Mesh(
      trackGeo(new THREE.DodecahedronGeometry(0.55, 0)),
      pdLeafMatAlt
    );
    rearBush.position.set(bx, 0.38, -2.85);
    rearBush.castShadow = true;
    shrinePakDaengGroup.add(rearBush);
  });

  campusGroup.add(shrinePakDaengGroup);
  tagClickable(shrinePakDaengGroup, 'shrine_pakdaeng', clickables);

  // White translucent architectural glass-block material & helper (บล็อคแก้วโปร่งใสสีขาว)
  const gbCanvas = document.createElement('canvas');
  gbCanvas.width = 128;
  gbCanvas.height = 128;
  const gbCtx = gbCanvas.getContext('2d');
  if (gbCtx) {
    // White grout frame
    gbCtx.fillStyle = '#e2e8f0';
    gbCtx.fillRect(0, 0, 128, 128);

    // Translucent frosted white glass block interior
    const gbGrad = gbCtx.createLinearGradient(8, 8, 120, 120);
    gbGrad.addColorStop(0, '#ffffff');
    gbGrad.addColorStop(0.5, '#f0f9ff');
    gbGrad.addColorStop(1, '#e0f2fe');
    gbCtx.fillStyle = gbGrad;
    gbCtx.fillRect(7, 7, 114, 114);

    // Inner recessed bevel ring characteristic of glass blocks
    gbCtx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    gbCtx.lineWidth = 4;
    gbCtx.strokeRect(16, 16, 96, 96);

    gbCtx.strokeStyle = 'rgba(148, 163, 184, 0.38)';
    gbCtx.lineWidth = 2;
    gbCtx.strokeRect(10, 10, 108, 108);

    // Subtle wavy glass refraction highlights
    gbCtx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    gbCtx.lineWidth = 5;
    gbCtx.beginPath();
    gbCtx.moveTo(22, 42);
    gbCtx.quadraticCurveTo(64, 28, 106, 42);
    gbCtx.moveTo(22, 86);
    gbCtx.quadraticCurveTo(64, 100, 106, 86);
    gbCtx.stroke();
  }
  const glassBlockTex = trackTex(new THREE.CanvasTexture(gbCanvas));
  glassBlockTex.wrapS = THREE.RepeatWrapping;
  glassBlockTex.wrapT = THREE.RepeatWrapping;
  glassBlockTex.colorSpace = THREE.SRGBColorSpace;
  glassBlockTex.anisotropy = 4;

  const glassBlockMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: glassBlockTex,
      color: 0xffffff,
      roughness: 0.14,
      metalness: 0.04,
      transparent: true,
      opacity: 0.74,
      emissive: 0xeef6ff,
      emissiveIntensity: 0.3,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    })
  );

  const glassBlockBackingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.4,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.18,
    })
  );

  const glassBlockFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.55,
    })
  );

  const createGlassBlockPanel = (
    panelWidth: number,
    panelHeight: number,
    cols: number,
    rows: number
  ) => {
    const panel = new THREE.Group();

    const backing = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(panelWidth, panelHeight)),
      glassBlockBackingMat
    );
    backing.position.z = 0.008;
    panel.add(backing);

    const slabGeo = trackGeo(new THREE.BoxGeometry(panelWidth, panelHeight, 0.08));
    const uvAttr = slabGeo.attributes.uv;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setXY(i, uvAttr.getX(i) * cols, uvAttr.getY(i) * rows);
    }
    uvAttr.needsUpdate = true;

    const slab = new THREE.Mesh(slabGeo, glassBlockMat);
    slab.position.z = 0.05;
    panel.add(slab);

    // Slim white perimeter frame around the glass-block window
    const frameThick = 0.06;
    const frameDepth = 0.1;
    [-panelHeight / 2 - frameThick / 2, panelHeight / 2 + frameThick / 2].forEach((fy) => {
      const hTrim = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(panelWidth + frameThick * 2, frameThick, frameDepth)),
        glassBlockFrameMat
      );
      hTrim.position.set(0, fy, 0.05);
      panel.add(hTrim);
    });
    [-panelWidth / 2 - frameThick / 2, panelWidth / 2 + frameThick / 2].forEach((fx) => {
      const vTrim = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(frameThick, panelHeight, frameDepth)),
        glassBlockFrameMat
      );
      vTrim.position.set(fx, 0, 0.05);
      panel.add(vTrim);
    });

    return panel;
  };

  // ห้องน้ำชาย-หญิงติดกัน (ด้านหลังสนามวอลเลย์บอลทรายหาด — ขยับตามสัดส่วนเดิมที่ x=-7.5)
  const restroomsBvGroup = new THREE.Group();
  restroomsBvGroup.position.set(-7.5, 0, -47.2);

  // Connecting concrete path from beach volleyball court to restrooms
  const bvPath = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.6, 0.1, 2.4)),
    mats.concrete
  );
  bvPath.position.set(0, 0.03, 3.2);
  bvPath.receiveShadow = true;
  restroomsBvGroup.add(bvPath);

  // Continuous concrete plinth for attached Male + Female restroom wings
  const bvRestPlinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.4, 0.35, 5.0)),
    mats.concrete
  );
  bvRestPlinth.position.y = 0.18;
  bvRestPlinth.receiveShadow = true;
  restroomsBvGroup.add(bvRestPlinth);

  // Attached wings: Left = ห้องน้ำชาย (Blue trim), Right = ห้องน้ำหญิง (Peach/Pink trim)
  [
    { x: -2.4, trim: mats.trimBlue, roof: mats.trimBlue },
    { x: 2.4, trim: mats.trimPeach, roof: mats.roofOrange },
  ].forEach((wing) => {
    const unit = new THREE.Group();
    unit.position.set(wing.x, 0.35, 0);

    const body = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(4.75, 2.75, 4.2)),
      mats.wallWhite
    );
    body.position.y = 1.38;
    body.castShadow = true;
    body.receiveShadow = true;
    unit.add(body);

    // Door & accent signboard facing +Z toward the beach volleyball court
    const door = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.15, 1.95, 0.16)),
      wing.trim
    );
    door.position.set(0, 0.98, 2.08);
    unit.add(door);

    const signBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.5, 0.35, 0.18)),
      wing.trim
    );
    signBar.position.set(0, 2.35, 2.1);
    unit.add(signBar);

    // Glowing transom window for night illumination
    const transom = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.8, 0.42, 0.16)),
      mats.windowGlowMat
    );
    transom.position.set(0, 2.58, 2.06);
    unit.add(transom);

    // White translucent glass blocks on back wall (-Z)
    const bvGlassWall = createGlassBlockPanel(2.52, 1.12, 9, 4);
    bvGlassWall.rotation.y = Math.PI;
    bvGlassWall.position.set(0, 1.55, -2.1);
    unit.add(bvGlassWall);

    const roof = createHipRoof(4.8, 4.3, 1.3, 0.32, wing.roof);
    roof.position.y = 2.75;
    unit.add(roof);

    restroomsBvGroup.add(unit);
  });

  campusGroup.add(restroomsBvGroup);
  tagClickable(restroomsBvGroup, 'restrooms_bv', clickables);

  // =========================================================================
  // 5. RIGHT ZONE & BACK OF 4-STORY BUILDING:
  //    BASKETBALL COURT, WALKWAYS, POND, LUANG PU HALL, CANTEEN,
  //    MALE RESTROOMS, CO-OP, MOTO PARKING, 3 CONNECTED FEMALE RESTROOMS, SHRINE
  // =========================================================================
  // Paved service courtyard behind the 4-story main building & aligned right row
  const backServicePad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(20, 0.1, 56)),
    mats.concrete
  );
  backServicePad.position.set(37.5, 0.01, -4.0);
  backServicePad.receiveShadow = true;
  campusGroup.add(backServicePad);

  // Paved walkway path from 3-story building past side of basketball court to 4-story building
  const northWalkPad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(33, 0.1, 3.2)),
    mats.concrete
  );
  northWalkPad.position.set(15.5, 0.01, -25.0);
  northWalkPad.receiveShadow = true;
  campusGroup.add(northWalkPad);

  const bballEdgePad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.2, 0.1, 23)),
    mats.concrete
  );
  bballEdgePad.position.set(30.6, 0.01, -14.2);
  bballEdgePad.receiveShadow = true;
  campusGroup.add(bballEdgePad);

  // Covered Walkway System (ทางเดินมีหลังคา):
  const buildWalkwaySpan = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    width = 2.0
  ) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);

    const wGroup = new THREE.Group();
    wGroup.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    wGroup.rotation.y = angle;

    const soffit = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width, 0.1, len)),
      mats.wallWhite
    );
    soffit.position.y = 2.7;
    wGroup.add(soffit);

    const roof = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width + 0.18, 0.14, len)),
      mats.roofOrange
    );
    roof.position.y = 2.81;
    roof.castShadow = true;
    roof.receiveShadow = true;
    wGroup.add(roof);

    const posts = Math.max(1, Math.floor(len / 4.2));
    for (let i = 0; i <= posts; i++) {
      const t = -len / 2 + (len * i) / posts;
      [-width * 0.38, width * 0.38].forEach((px) => {
        const post = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.75, 6)),
          mats.poleSilver
        );
        post.position.set(px, 1.38, t);
        post.castShadow = true;
        wGroup.add(post);
      });
    }

    campusGroup.add(wGroup);
  };

  // Walkway 1: จากด้านหน้าอาคาร 3 ชั้น (z = -25.0) พาดยาวตามขอบสนามบาสเก็ตบอลด้านหลัง
  buildWalkwaySpan(-0.5, -25.0, 31.8, -25.0, 2.0);
  // Walkway 2: หักมุมฉากที่หลังสนามบาสเก็ตบอล ตรงไปด้านหลังอาคาร 4 ชั้น ถึงช่วงห้องเรียนที่ 2 (z = -5.1)
  buildWalkwaySpan(30.8, -24.0, 30.8, -4.1, 2.0);
  // Walkway 3: แยกเข้าตรงกลางโรงอาหารแบบโล่ง (z = -17.5, เชื่อมถึงขอบทิศใต้โรงอาหาร x = 37.6)
  buildWalkwaySpan(31.8, -17.5, 37.6, -17.5, 2.0);
  // Walkway 4: หักมุมฉากที่ห้องที่ 2 (z = -5.1) ตรงเข้าไปยังด้านหลังอาคารเรียน 4 ชั้น
  buildWalkwaySpan(29.8, -5.1, 28.0, -5.1, 2.0);

  // สนามบาสเก็ตบอล (Basketball Court behind อาคารจตุพิทย์)
  const bballGroup = new THREE.Group();
  bballGroup.position.set(21.5, 0, -18.5);

  const bballFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(15.5, 0.14, 10.2)),
    mats.basketballCourtMat
  );
  bballFloor.position.y = 0.03;
  bballFloor.receiveShadow = true;
  bballGroup.add(bballFloor);

  // Two 3D Basketball Hoops
  [-7.0, 7.0].forEach((hx) => {
    const hoop = new THREE.Group();
    hoop.position.set(hx, 0.1, 0);
    const dir = hx < 0 ? 1 : -1;

    const hPole = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 3.3, 8)),
      mats.darkSteel
    );
    hPole.position.set(-dir * 0.4, 1.65, 0);
    hPole.castShadow = true;
    hoop.add(hPole);

    const hArm = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.95, 0.14, 0.14)),
      mats.darkSteel
    );
    hArm.position.set(dir * 0.05, 3.15, 0);
    hoop.add(hArm);

    const backboard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.1, 1.15, 1.65)),
      mats.wallWhite
    );
    backboard.position.set(dir * 0.55, 3.1, 0);
    backboard.castShadow = true;
    hoop.add(backboard);

    const rim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.28, 0.04, 6, 14)),
      mats.roofOrange
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(dir * 0.88, 2.85, 0);
    hoop.add(rim);

    bballGroup.add(hoop);
  });

  campusGroup.add(bballGroup);
  tagClickable(bballGroup, 'basketball', clickables);

  // Shared procedural bright galvanized transparent wire-mesh grating (ตาข่ายโปร่งใสมองทะลุได้)
  const wsMeshCanvas = document.createElement('canvas');
  wsMeshCanvas.width = 256;
  wsMeshCanvas.height = 256;
  const wsCtx = wsMeshCanvas.getContext('2d');
  if (wsCtx) {
    wsCtx.fillStyle = '#000000';
    wsCtx.fillRect(0, 0, 256, 256);

    wsCtx.strokeStyle = '#ffffff';
    wsCtx.lineWidth = 6;
    wsCtx.lineCap = 'square';
    for (let offset = -256; offset <= 512; offset += 64) {
      wsCtx.beginPath();
      wsCtx.moveTo(offset, 0);
      wsCtx.lineTo(offset + 256, 256);
      wsCtx.stroke();

      wsCtx.beginPath();
      wsCtx.moveTo(offset, 256);
      wsCtx.lineTo(offset + 256, 0);
      wsCtx.stroke();
    }
  }
  const wsWireAlphaTex = trackTex(new THREE.CanvasTexture(wsMeshCanvas));
  wsWireAlphaTex.wrapS = THREE.RepeatWrapping;
  wsWireAlphaTex.wrapT = THREE.RepeatWrapping;
  wsWireAlphaTex.anisotropy = 4;

  const wsWireMeshMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      alphaMap: wsWireAlphaTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
      roughness: 0.42,
      metalness: 0.15,
    })
  );

  const wsMeshFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.5,
      metalness: 0.25,
    })
  );

  const createFramedWirePanel = (panelWidth: number, panelHeight: number, centerMullions = 1) => {
    const panelGroup = new THREE.Group();

    const meshGeo = trackGeo(new THREE.PlaneGeometry(panelWidth, panelHeight));
    const uvAttr = meshGeo.attributes.uv;
    const repeatU = panelWidth * 0.95;
    const repeatV = panelHeight * 0.95;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setXY(i, uvAttr.getX(i) * repeatU, uvAttr.getY(i) * repeatV);
    }
    uvAttr.needsUpdate = true;

    const meshScreen = new THREE.Mesh(meshGeo, wsWireMeshMat);
    meshScreen.renderOrder = 2;
    panelGroup.add(meshScreen);

    [-panelHeight / 2 + 0.03, 0, panelHeight / 2 - 0.03].forEach((ry) => {
      const hBar = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(panelWidth, 0.055, 0.055)),
        wsMeshFrameMat
      );
      hBar.position.y = ry;
      hBar.castShadow = true;
      panelGroup.add(hBar);
    });

    const postPositions: number[] = [-panelWidth / 2 + 0.03, panelWidth / 2 - 0.03];
    for (let m = 1; m <= centerMullions; m++) {
      postPositions.push(-panelWidth / 2 + (panelWidth * m) / (centerMullions + 1));
    }
    postPositions.forEach((rx) => {
      const vBar = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.055, panelHeight, 0.055)),
        wsMeshFrameMat
      );
      vBar.position.x = rx;
      vBar.castShadow = true;
      panelGroup.add(vBar);
    });

    return panelGroup;
  };

  // อาคารหลวงปู่ (Luang Pu Hall - ขยายกว้างไปทางทิศใต้ -X ถึงกึ่งกลางถนน x = 37.6, ขอบเหนือ +X คงที่ x = 45.8, ยาว z: -38.2 .. -23.9)
  const luangPuGroup = new THREE.Group();
  luangPuGroup.position.set(41.7, 0, -31.05);

  const lpBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.0, 0.45, 15.1)),
    mats.concrete
  );
  lpBase.position.y = 0.22;
  lpBase.receiveShadow = true;
  luangPuGroup.add(lpBase);

  const lpBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(8.2, 3.8, 14.3)),
    mats.wallCream
  );
  lpBody.position.y = 0.45 + 1.9;
  lpBody.castShadow = true;
  lpBody.receiveShadow = true;
  luangPuGroup.add(lpBody);

  [-5.0, -2.5, 0, 2.5, 5.0].forEach((wz) => {
    const win = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(8.35, 1.35, 1.5)),
      mats.windowGlowMat
    );
    win.position.set(0, 2.45, wz);
    luangPuGroup.add(win);
  });

  campusGroup.add(luangPuGroup);
  tagClickable(luangPuGroup, 'luangpu', clickables);

  // โรงอาหารแบบโล่ง (Open-Air Canteen Pavilion - ขยายกว้างไปทางทิศใต้ -X ถึงกึ่งกลางถนน x = 37.6, ขอบเสาเหนือคงที่ x = 46.0)
  const canteenGroup = new THREE.Group();
  canteenGroup.position.set(41.8, 0, -17.5);

  const ctFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.3, 0.35, 9.8)),
    mats.concrete
  );
  ctFloor.position.y = 0.18;
  ctFloor.receiveShadow = true;
  canteenGroup.add(ctFloor);

  // Open structural columns around all four corners & sides reaching unified roofline (x: 37.6 .. 46.0, y = 4.25)
  [-4.2, 4.2].forEach((px) => {
    [-4.1, -1.4, 1.4, 4.1].forEach((pz) => {
      const pillar = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.3, 3.95, 0.3)),
        mats.trimPeach
      );
      pillar.position.set(px, 2.3, pz);
      pillar.castShadow = true;
      canteenGroup.add(pillar);
    });
  });

  // Open perimeter eave beams supporting the unified roof
  [-4.2, 4.2].forEach((bx) => {
    const longBeam = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, 0.24, 8.6)),
      mats.wallWhite
    );
    longBeam.position.set(bx, 4.13, 0);
    canteenGroup.add(longBeam);
  });
  [-4.1, 4.1].forEach((bz) => {
    const endBeam = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(8.7, 0.24, 0.28)),
      mats.wallWhite
    );
    endBeam.position.set(0, 4.13, bz);
    canteenGroup.add(endBeam);
  });

  // Low waist-high open serving counter along +X side (keeps sightlines open above, world x = 45.15)
  const ctServingCounter = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.85, 0.85, 7.2)),
    mats.wallWhite
  );
  ctServingCounter.position.set(3.35, 0.78, 0);
  ctServingCounter.castShadow = true;
  ctServingCounter.receiveShadow = true;
  canteenGroup.add(ctServingCounter);

  const ctCounterTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.0, 0.1, 7.35)),
    mats.trimPeach
  );
  ctCounterTop.position.set(3.35, 1.24, 0);
  canteenGroup.add(ctCounterTop);

  // Warm interior hanging lamps for night dining illumination
  [-1.6, 1.4].forEach((lx) => {
    [-2.2, 2.2].forEach((lz) => {
      const bulb = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.22, 8, 8)),
        mats.lampBulbMat
      );
      bulb.position.set(lx, 3.55, lz);
      canteenGroup.add(bulb);
    });
  });

  // Three rows of Cute Low-Poly Dining Tables clearly visible inside the widened open hall
  [-2.5, -0.45, 1.55].forEach((tx) => {
    [-2.8, 0, 2.8].forEach((tz) => {
      const table = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.25, 0.14, 1.9)),
        mats.woodWarm
      );
      table.position.set(tx, 0.95, tz);
      table.castShadow = true;
      canteenGroup.add(table);
      const leg = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.45, 0.6, 1.35)),
        mats.darkSteel
      );
      leg.position.set(tx, 0.6, tz);
      canteenGroup.add(leg);
    });
  });

  // Transparent framed wire-mesh enclosure around Canteen (matching sideAwningGroup wire mesh)
  const ctMeshBottomY = 0.355;
  const ctMeshTopY = 4.01;
  const ctFullMeshH = ctMeshTopY - ctMeshBottomY; // 3.655
  const ctFullMeshY = (ctMeshBottomY + ctMeshTopY) / 2; // 2.1825

  // South (-X, x = -4.2, facing Walkway 3 & courtyard): outer two bays full wire mesh; middle bay open entrance under Walkway 3 + upper mesh transom
  [-2.75, 2.75].forEach((pz) => {
    const southPanel = createFramedWirePanel(2.4, ctFullMeshH, 1);
    southPanel.rotation.y = Math.PI / 2;
    southPanel.position.set(-4.2, ctFullMeshY, pz);
    canteenGroup.add(southPanel);
  });
  const southTransom = createFramedWirePanel(2.4, 1.13, 1);
  southTransom.rotation.y = Math.PI / 2;
  southTransom.position.set(-4.2, 3.445, 0);
  canteenGroup.add(southTransom);

  // North (+X, x = +4.2, bordering sideAwningGroup) left completely open without interior mesh so Canteen & side-awning hall form one continuous space

  // West (-Z, z = -4.1, toward breezeway & Luang Pu Hall) left open without interior mesh;
  // East (+Z, z = +4.1, toward Male Restrooms): left/right fixed transparent wire-mesh panels + center double wire-mesh gate
  const ez = 4.1;
  [-2.7, 2.7].forEach((px) => {
    const endPanel = createFramedWirePanel(2.68, ctFullMeshH, 1);
    endPanel.position.set(px, ctFullMeshY, ez);
    canteenGroup.add(endPanel);
  });
  [-0.67, 0.67].forEach((gx) => {
    const gateLeaf = createFramedWirePanel(1.32, ctFullMeshH, 0);
    gateLeaf.position.set(gx, ctFullMeshY, ez);
    canteenGroup.add(gateLeaf);
  });
  const ctGateLatch = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.16, 0.14, 0.1)),
    mats.trimBlue
  );
  ctGateLatch.position.set(0, 1.25, ez + 0.04);
  canteenGroup.add(ctGateLatch);

  campusGroup.add(canteenGroup);
  tagClickable(canteenGroup, 'canteen', clickables);

  // หลังคาผืนเดียวกันเชื่อมโรงอาหารและอาคารหลวงปู่ (Unified continuous roof spanning x: 37.6 .. 45.9 + eaves, z: -38.2 .. -12.6)
  const canteenLuangPuRoofGroup = new THREE.Group();
  canteenLuangPuRoofGroup.position.set(41.75, 0, -25.4);

  const unifiedFascia = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.2, 0.22, 25.9)),
    mats.wallWhite
  );
  unifiedFascia.position.y = 4.18;
  unifiedFascia.castShadow = true;
  unifiedFascia.receiveShadow = true;
  canteenLuangPuRoofGroup.add(unifiedFascia);

  const unifiedRoof = createHipRoof(8.9, 25.6, 2.5, 0.65, mats.roofOrange);
  unifiedRoof.position.y = 4.25;
  canteenLuangPuRoofGroup.add(unifiedRoof);

  // Concrete breezeway floor linking Luang Pu Hall base (z=-23.5) and Canteen slab (z=-22.4) under the unified roof
  const breezewaySlab = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(8.8, 0.25, 1.3)),
    mats.concrete
  );
  breezewaySlab.position.set(0, 0.125, 2.45);
  breezewaySlab.receiveShadow = true;
  canteenLuangPuRoofGroup.add(breezewaySlab);

  campusGroup.add(canteenLuangPuRoofGroup);
  tagClickable(canteenLuangPuRoofGroup, 'canteen', clickables);

  // กันสาดข้างโรงอาหารยาวไปทางทิศตะวันตกสิ้นสุดระดับอาคารหลวงปู่ กว้างจรดกำแพงรั้ว (+X = 52.34) ด้านข้างโปร่งใสเป็นตาข่าย
  const sideAwningGroup = new THREE.Group();
  sideAwningGroup.position.set(49.07, 0, -25.4); // X: 45.8 .. 52.34, Z: -38.2 .. -12.6 (25.6m)

  // Concrete floor under the covered side awning
  const sideAwningFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.14, 0.08, 25.6)),
    mats.concrete
  );
  sideAwningFloor.position.set(0.25, 0.04, 0);
  sideAwningFloor.receiveShadow = true;
  sideAwningGroup.add(sideAwningFloor);

  // Sloped awning canopy roof matching school building orange roof color (from x=-3.37, y=3.55 down to perimeter fence x=+3.37, y=3.05)
  const sideAwningRoof = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.76, 0.1, 25.8)),
    mats.roofOrange
  );
  sideAwningRoof.position.set(0, 3.3, 0);
  sideAwningRoof.rotation.z = -Math.atan2(0.5, 6.76);
  sideAwningRoof.castShadow = true;
  sideAwningRoof.receiveShadow = true;
  sideAwningGroup.add(sideAwningRoof);

  // Longitudinal steel purlins along roof span
  [-2.6, -1.0, 0.6, 2.2, 3.05].forEach((px) => {
    const slopeY = 3.3 - px * (0.5 / 6.76) - 0.07;
    const purlin = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.08, 25.6)),
      wsMeshFrameMat
    );
    purlin.position.set(px, slopeY, 0);
    purlin.castShadow = true;
    sideAwningGroup.add(purlin);
  });

  // Structural steel posts & sloped rafters every ~4.27m along Z
  const bayEdgesZ = [-12.8, -8.53, -4.27, 0, 4.27, 8.53, 12.8];
  bayEdgesZ.forEach((bz, idx) => {
    // Fence-side steel columns (just inside perimeter fence wall)
    const outerCol = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.11, 3.02, 0.11)),
      wsMeshFrameMat
    );
    outerCol.position.set(3.05, 1.54, bz);
    outerCol.castShadow = true;
    sideAwningGroup.add(outerCol);

    // Building-side steel columns at ends and gap between Canteen and Luang Pu Hall
    if (idx === 0 || idx === 3 || idx === bayEdgesZ.length - 1) {
      const innerCol = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.11, 3.46, 0.11)),
        wsMeshFrameMat
      );
      innerCol.position.set(-2.85, 1.76, bz);
      innerCol.castShadow = true;
      sideAwningGroup.add(innerCol);
    }

    // Sloped steel rafter under canopy
    const rafter = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(6.35, 0.1, 0.1)),
      wsMeshFrameMat
    );
    rafter.position.set(0.05, 3.22, bz);
    rafter.rotation.z = -Math.atan2(0.5, 6.76);
    rafter.castShadow = true;
    sideAwningGroup.add(rafter);
  });

  // Outer perimeter side (+X, above the 1.52m fence wall up to y = 3.02m): 6 bays of transparent wire mesh
  for (let b = 0; b < bayEdgesZ.length - 1; b++) {
    const zCenter = (bayEdgesZ[b] + bayEdgesZ[b + 1]) / 2;
    const bayLen = bayEdgesZ[b + 1] - bayEdgesZ[b] - 0.12;
    const outerMeshPanel = createFramedWirePanel(bayLen, 1.48, 1);
    outerMeshPanel.rotation.y = Math.PI / 2;
    outerMeshPanel.position.set(3.05, 2.26, zCenter);
    sideAwningGroup.add(outerMeshPanel);
  }

  // Helper for triangular transparent wire-mesh gable infill filling slope gap (y = 3.02 up to roof)
  const createSlopedInfillMesh = (spanX: number, riseY: number) => {
    const triShape = new THREE.Shape();
    triShape.moveTo(-spanX / 2, 0);
    triShape.lineTo(spanX / 2, 0);
    triShape.lineTo(-spanX / 2, riseY);
    triShape.closePath();

    const triGeo = trackGeo(new THREE.ShapeGeometry(triShape));
    const pos = triGeo.attributes.position;
    const uv = triGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) + spanX / 2) * 0.95, pos.getY(i) * 0.95);
    }
    uv.needsUpdate = true;

    const triMesh = new THREE.Mesh(triGeo, wsWireMeshMat);
    triMesh.renderOrder = 2;
    return triMesh;
  };

  // West end (-Z, aligned with West wall of Luang Pu Hall z = -38.2): full transparent wire-mesh enclosure
  [-1.39, 1.57].forEach((ex) => {
    const westMeshPanel = createFramedWirePanel(2.9, 2.94, 1);
    westMeshPanel.position.set(ex, 1.55, -12.8);
    sideAwningGroup.add(westMeshPanel);
  });
  const westTopMesh = createSlopedInfillMesh(5.9, 0.44);
  westTopMesh.position.set(0.1, 3.02, -12.8);
  sideAwningGroup.add(westTopMesh);

  // East end (+Z, aligned with East edge of Canteen z = -12.6): fixed transparent wire-mesh + double mesh gate
  const eastOuterMeshPanel = createFramedWirePanel(2.9, 2.94, 1);
  eastOuterMeshPanel.position.set(1.57, 1.55, 12.8);
  sideAwningGroup.add(eastOuterMeshPanel);

  [-2.12, -0.66].forEach((gx) => {
    const eastGateLeaf = createFramedWirePanel(1.42, 2.94, 0);
    eastGateLeaf.position.set(gx, 1.55, 12.8);
    sideAwningGroup.add(eastGateLeaf);
  });
  const eastGateLatch = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.16, 0.14, 0.1)),
    mats.trimBlue
  );
  eastGateLatch.position.set(-1.39, 1.18, 12.84);
  sideAwningGroup.add(eastGateLatch);

  const eastTopMesh = createSlopedInfillMesh(5.9, 0.44);
  eastTopMesh.position.set(0.1, 3.02, 12.8);
  sideAwningGroup.add(eastTopMesh);

  // Warm ceiling lamps & prep/seating benches visible inside through the transparent wire-mesh sides
  [-9.0, -3.0, 3.0, 9.0].forEach((lz) => {
    const bulb = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.18, 8, 8)),
      mats.lampBulbMat
    );
    bulb.position.set(0.2, 3.02, lz);
    sideAwningGroup.add(bulb);
  });

  // 8 Transverse marble bench sets (ม้าหินอ่อนวางแนวขวางกลางห้อง) from Canteen (z=-14.4) to Luang Pu Hall Room 4 (z=-34.0)
  [-8.6, -5.8, -3.0, -0.2, 2.6, 5.4, 8.2, 11.0].forEach((mz) => {
    const setGroup = new THREE.Group();
    setGroup.position.set(0.1, 0.08, mz);

    const tableTop = new THREE.Mesh(marbleTableTopGeo, marbleTopMat);
    tableTop.position.y = 0.7;
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    setGroup.add(tableTop);

    [-0.78, 0.78].forEach((lx) => {
      const tLeg = new THREE.Mesh(marbleTableLegGeo, marbleLegMat);
      tLeg.position.set(lx, 0.33, 0);
      tLeg.castShadow = true;
      setGroup.add(tLeg);
    });

    [-0.66, 0.66].forEach((sz) => {
      const seatTop = new THREE.Mesh(marbleSeatTopGeo, marbleTopMat);
      seatTop.position.set(0, 0.415, sz);
      seatTop.castShadow = true;
      seatTop.receiveShadow = true;
      setGroup.add(seatTop);

      [-0.74, 0.74].forEach((lx) => {
        const sLeg = new THREE.Mesh(marbleSeatLegGeo, marbleLegMat);
        sLeg.position.set(lx, 0.19, sz);
        sLeg.castShadow = true;
        setGroup.add(sLeg);
      });
    });

    sideAwningGroup.add(setGroup);
  });

  campusGroup.add(sideAwningGroup);
  tagClickable(sideAwningGroup, 'canteen', clickables);

  // ห้องน้ำชาย (Male Restrooms - between Canteen and Co-op at x = 43.0, z = -8.4)
  const restroomMaleGroup = new THREE.Group();
  restroomMaleGroup.position.set(43.0, 0, -8.4);

  const rmPlinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.8, 0.35, 5.2)),
    mats.concrete
  );
  rmPlinth.position.y = 0.18;
  rmPlinth.receiveShadow = true;
  restroomMaleGroup.add(rmPlinth);

  const rmBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.0, 2.75, 4.6)),
    mats.wallWhite
  );
  rmBody.position.y = 0.35 + 1.38;
  rmBody.castShadow = true;
  rmBody.receiveShadow = true;
  restroomMaleGroup.add(rmBody);

  // Blue trim doorway & glowing transom facing -X
  const rmDoor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.16, 1.9, 1.2)),
    mats.trimBlue
  );
  rmDoor.position.set(-1.98, 1.3, 0);
  restroomMaleGroup.add(rmDoor);

  const rmTransom = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.16, 0.45, 3.0)),
    mats.windowGlowMat
  );
  rmTransom.position.set(-1.98, 2.6, 0);
  restroomMaleGroup.add(rmTransom);

  // White translucent glass blocks on back wall (+X)
  const rmGlassWall = createGlassBlockPanel(2.8, 1.12, 10, 4);
  rmGlassWall.rotation.y = Math.PI / 2;
  rmGlassWall.position.set(2.0, 1.9, 0);
  restroomMaleGroup.add(rmGlassWall);

  const rmRoof = createHipRoof(4.1, 4.7, 1.35, 0.4, mats.trimBlue);
  rmRoof.position.y = 3.1;
  restroomMaleGroup.add(rmRoof);

  campusGroup.add(restroomMaleGroup);
  tagClickable(restroomMaleGroup, 'restrooms_m', clickables);

  // สหกรณ์ร้านค้า (School Co-op Shop - at x = 43.0, z = -1.8)
  const coopGroup = new THREE.Group();
  coopGroup.position.set(43.0, 0, -1.8);

  const coopBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.0, 0.35, 6.0)),
    mats.concrete
  );
  coopBase.position.y = 0.18;
  coopBase.receiveShadow = true;
  coopGroup.add(coopBase);

  const coopBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.4, 3.0, 5.4)),
    mats.wallCream
  );
  coopBody.position.y = 1.85;
  coopBody.castShadow = true;
  coopBody.receiveShadow = true;
  coopGroup.add(coopBody);

  // Glowing storefront display window facing -X
  const coopWin = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.18, 1.4, 3.8)),
    mats.windowGlowMat
  );
  coopWin.position.set(-2.18, 2.0, 0);
  coopGroup.add(coopWin);

  // Cheerful front awning facing -X
  const coopAwning = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.25, 0.18, 4.6)),
    mats.trimBlue
  );
  coopAwning.position.set(-2.65, 2.85, 0);
  coopAwning.rotation.z = 0.25;
  coopAwning.castShadow = true;
  coopGroup.add(coopAwning);

  const coopRoof = createHipRoof(4.6, 5.6, 1.5, 0.5, mats.roofOrange);
  coopRoof.position.y = 3.35;
  coopGroup.add(coopRoof);

  campusGroup.add(coopGroup);
  tagClickable(coopGroup, 'coop', clickables);

  // โรงจอดรถจักรยานยนต์ (Motorcycle Parking Shelter - at x = 43.0, z = 6.0)
  const motoGroup = new THREE.Group();
  motoGroup.position.set(43.0, 0, 6.0);

  const motoPad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.0, 0.2, 7.6)),
    mats.concrete
  );
  motoPad.position.y = 0.1;
  motoPad.receiveShadow = true;
  motoGroup.add(motoPad);

  [-2.1, 2.1].forEach((mx) => {
    const postH = mx > 0 ? 2.7 : 2.4;
    const postY = 0.2 + postH / 2;
    [-3.4, 0, 3.4].forEach((mz) => {
      const post = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.08, 0.08, postH, 6)),
        mats.darkSteel
      );
      post.position.set(mx, postY, mz);
      post.castShadow = true;
      motoGroup.add(post);
    });
  });

  const motoRoof = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.2, 0.16, 8.0)),
    mats.trimBlue
  );
  motoRoof.position.y = 2.75;
  motoRoof.rotation.z = 0.08;
  motoRoof.castShadow = true;
  motoGroup.add(motoRoof);

  // Transparent wire-mesh panels enclosing the lower half (y = 0.20 .. 1.45), leaving the upper half open & airy
  const motoMeshHeight = 1.25;
  const motoMeshY = 0.2 + motoMeshHeight / 2; // 0.825

  // Back (+X) lower-half transparent wire mesh
  [-1.7, 1.7].forEach((mz) => {
    const backMesh = createFramedWirePanel(3.3, motoMeshHeight, 1);
    backMesh.rotation.y = Math.PI / 2;
    backMesh.position.set(2.1, motoMeshY, mz);
    motoGroup.add(backMesh);
  });

  // South (-Z) & North (+Z) ends lower-half transparent wire mesh
  [-3.4, 3.4].forEach((mz) => {
    const endMesh = createFramedWirePanel(4.1, motoMeshHeight, 1);
    endMesh.position.set(0, motoMeshY, mz);
    motoGroup.add(endMesh);
  });

  // Front (-X, facing campus road): north bay (+Z) lower-half wire mesh; south bay (-Z) half-height double wire-mesh gate
  const frontLowerMesh = createFramedWirePanel(3.3, motoMeshHeight, 1);
  frontLowerMesh.rotation.y = Math.PI / 2;
  frontLowerMesh.position.set(-2.1, motoMeshY, 1.7);
  motoGroup.add(frontLowerMesh);

  [-2.53, -0.87].forEach((gz) => {
    const gateLeaf = createFramedWirePanel(1.62, motoMeshHeight, 0);
    gateLeaf.rotation.y = Math.PI / 2;
    gateLeaf.position.set(-2.1, motoMeshY, gz);
    motoGroup.add(gateLeaf);
  });
  const motoGateLatch = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.1, 0.14, 0.18)),
    mats.trimBlue
  );
  motoGateLatch.position.set(-2.14, 0.95, -1.7);
  motoGroup.add(motoGateLatch);

  const motoBulb = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.18, 8, 8)),
    mats.lampBulbMat
  );
  motoBulb.position.set(0, 2.55, 0);
  motoGroup.add(motoBulb);

  const bikeColors = [0xef4444, 0x0ea5e9, 0x10b981, 0xf59e0b, 0x3b82f6];
  bikeColors.forEach((col, i) => {
    const bike = new THREE.Group();
    bike.position.set(-0.2, 0.2, -2.8 + i * 1.4);
    const bMat = trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 }));
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 0.45, 0.34)), bMat);
    frame.position.y = 0.48;
    frame.castShadow = true;
    bike.add(frame);
    [-0.5, 0.5].forEach((wx) => {
      const wheel = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 8)),
        mats.darkSteel
      );
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.24, 0);
      bike.add(wheel);
    });
    const seat = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.6, 0.14, 0.32)),
      mats.darkSteel
    );
    seat.position.set(0.15, 0.74, 0);
    bike.add(seat);
    motoGroup.add(bike);
  });

  campusGroup.add(motoGroup);
  tagClickable(motoGroup, 'moto_parking', clickables);

  // ห้องน้ำหญิงติดกันยาว 3 หลัง (3 Connected Female Restrooms at x = 43.0, z = 16.8)
  const restroomRowGroup = new THREE.Group();
  restroomRowGroup.position.set(43.0, 0, 16.8);

  const rrPlinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.8, 0.35, 11.8)),
    mats.concrete
  );
  rrPlinth.position.y = 0.18;
  rrPlinth.receiveShadow = true;
  restroomRowGroup.add(rrPlinth);

  [-3.8, 0, 3.8].forEach((rz, idx) => {
    const unit = new THREE.Group();
    unit.position.set(0, 0.35, rz);

    const body = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(4.0, 2.75, 3.75)),
      mats.wallWhite
    );
    body.position.y = 1.38;
    body.castShadow = true;
    body.receiveShadow = true;
    unit.add(body);

    const door = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.16, 1.9, 1.05)),
      mats.trimPeach
    );
    door.position.set(-1.98, 0.95, 0);
    unit.add(door);

    const transom = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.16, 0.45, 2.5)),
      mats.windowGlowMat
    );
    transom.position.set(-1.98, 2.25, 0);
    unit.add(transom);

    // White translucent glass blocks on back wall (+X)
    const rfGlassWall = createGlassBlockPanel(2.24, 1.12, 8, 4);
    rfGlassWall.rotation.y = Math.PI / 2;
    rfGlassWall.position.set(2.0, 1.55, 0);
    unit.add(rfGlassWall);

    const roof = createHipRoof(
      4.1,
      3.8,
      1.3,
      0.35,
      idx === 1 ? mats.roofRedOrange : mats.roofOrange
    );
    roof.position.y = 2.75;
    unit.add(roof);

    restroomRowGroup.add(unit);
  });

  campusGroup.add(restroomRowGroup);
  tagClickable(restroomRowGroup, 'restrooms_f', clickables);

  // หอพระเทศประสิทธิ์ (ขยับมาแทนที่ต้นไม้ข้างอาคาร 4 ชั้น ใกล้ประตูทางเข้า x = 22.5, z = 23.8 หันหน้าไปทางทิศใต้ -X)
  const shrineGroup = new THREE.Group();
  shrineGroup.position.set(22.5, 0, 23.8);
  shrineGroup.rotation.y = -Math.PI / 2; // +Z local front & nameplate face -X (South, toward entrance plaza)

  const shPad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.4, 0.35, 4.4)),
    mats.concrete
  );
  shPad.position.y = 0.18;
  shPad.receiveShadow = true;
  shrineGroup.add(shPad);

  const shPlinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.8, 0.65, 2.8)),
    mats.wallWhite
  );
  shPlinth.position.y = 0.68;
  shPlinth.castShadow = true;
  shrineGroup.add(shPlinth);

  [-1.05, 1.05].forEach((sx) => {
    [-1.05, 1.05].forEach((sz) => {
      const col = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 2.0, 8)),
        mats.roofGold
      );
      col.position.set(sx, 2.0, sz);
      col.castShadow = true;
      shrineGroup.add(col);
    });
  });

  const statue = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.45, 1.05, 6)),
    mats.roofGold
  );
  statue.position.y = 1.55;
  shrineGroup.add(statue);

  const shrineGlow = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.22, 8, 8)),
    mats.lampBulbMat
  );
  shrineGlow.position.set(0, 2.6, 0);
  shrineGroup.add(shrineGlow);

  const shRoof = createGableRoof(3.0, 3.0, 1.4, 0.45, mats.roofOrange);
  shRoof.rotation.y = Math.PI / 2; // Open gable pediment faces +Z entrance gate so front nameplate is unobstructed
  shRoof.position.set(0, 3.0, 0);
  shrineGroup.add(shRoof);

  const shSpire = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.22, 0.9, 4)),
    mats.roofGold
  );
  shSpire.position.set(0, 4.65, 0);
  shrineGroup.add(shSpire);

  // Thai nameplate sign "หอพระเทศประสิทธิ์" mounted prominently at front (+Z) gable facing entrance gate
  const shSignCanvas = document.createElement('canvas');
  shSignCanvas.width = 512;
  shSignCanvas.height = 128;
  const shCtx = shSignCanvas.getContext('2d');
  if (shCtx) {
    shCtx.fillStyle = '#450a0a';
    shCtx.fillRect(0, 0, 512, 128);
    shCtx.strokeStyle = '#fbbf24';
    shCtx.lineWidth = 10;
    shCtx.strokeRect(8, 8, 496, 112);

    shCtx.fillStyle = '#fef08a';
    shCtx.font = 'bold 52px "Prompt", "Kanit", "Sarabun", sans-serif';
    shCtx.textAlign = 'center';
    shCtx.textBaseline = 'middle';
    shCtx.fillText('หอพระเทศประสิทธิ์', 256, 66);
  }
  const shSignTex = trackTex(new THREE.CanvasTexture(shSignCanvas));
  shSignTex.colorSpace = THREE.SRGBColorSpace;
  shSignTex.anisotropy = 4;

  const shSignBoard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.7, 0.66, 0.12)),
    [
      mats.roofGold,
      mats.roofGold,
      mats.roofGold,
      mats.roofGold,
      trackMat(
        new THREE.MeshStandardMaterial({
          map: shSignTex,
          emissiveMap: shSignTex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.3,
          roughness: 0.42,
        })
      ),
      mats.roofGold,
    ]
  );
  shSignBoard.position.set(0, 3.05, 1.93);
  shSignBoard.castShadow = true;
  shrineGroup.add(shSignBoard);

  campusGroup.add(shrineGroup);
  tagClickable(shrineGroup, 'shrine', clickables);

  // สระน้ำโรงเรียน (ขยับชิดรั้วด้านทิศตะวันตก z = -52.5 และขยายยาวมาชิดรั้วด้านทิศเหนือ x = 52.5)
  const pondGroup = new THREE.Group();
  pondGroup.position.set(36.85, 0, -48.4);

  const pondRim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(30.8, 0.24, 7.6)),
    mats.concrete
  );
  pondRim.position.y = 0.08;
  pondRim.receiveShadow = true;
  pondGroup.add(pondRim);

  const pondWater = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(29.6, 0.16, 6.5)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.16,
        metalness: 0.25,
      })
    )
  );
  pondWater.position.y = 0.14;
  pondWater.receiveShadow = true;
  pondGroup.add(pondWater);

  // Cute Low-Poly Lily Pads & Lotus Flowers distributed across the extended pond
  const lilyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.7 }));
  const lotusMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.5 }));
  [
    [-11.5, -1.2],
    [-7.5, 1.4],
    [-3.2, -1.5],
    [1.4, 1.1],
    [5.8, -1.2],
    [9.8, 1.3],
    [12.4, -0.8],
  ].forEach(([lx, lz], idx) => {
    const pad = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 8)),
      lilyMat
    );
    pad.position.set(lx, 0.24, lz);
    pondGroup.add(pad);
    if (idx % 2 === 0) {
      const lotus = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.18, 0.26, 5)),
        lotusMat
      );
      lotus.position.set(lx, 0.35, lz);
      pondGroup.add(lotus);
    }
  });

  // Small wooden viewing deck on the front (+Z) edge of the pond
  const pier = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.8, 0.16, 1.8)),
    mats.woodWarm
  );
  pier.position.set(-10.8, 0.28, 3.0);
  pier.castShadow = true;
  pondGroup.add(pier);

  campusGroup.add(pondGroup);
  tagClickable(pondGroup, 'pond', clickables);

  // ถังเก็บน้ำขนาดใหญ่ (แทนตำแหน่งต้นไม้ข้างสระ ความสูงระดับขอบหลังอาคารหลวงปู่ y = 4.25)
  const waterTankGroup = new THREE.Group();
  waterTankGroup.position.set(45.0, 0, -41.7);

  // Concrete foundation pad & circular pedestal
  const wtFoundation = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.8, 0.28, 3.8)),
    mats.concrete
  );
  wtFoundation.position.y = 0.14;
  wtFoundation.receiveShadow = true;
  wtFoundation.castShadow = true;
  waterTankGroup.add(wtFoundation);

  const wtPedestal = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.52, 1.62, 0.48, 20)),
    mats.concrete
  );
  wtPedestal.position.y = 0.52;
  wtPedestal.castShadow = true;
  wtPedestal.receiveShadow = true;
  waterTankGroup.add(wtPedestal);

  // Main large cylindrical water tank body reaching Luang Pu Hall eaves height (y = 4.25)
  const wtTankMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.34,
      metalness: 0.16,
    })
  );
  const wtCylinder = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.44, 1.44, 3.49, 24)),
    wtTankMat
  );
  wtCylinder.position.y = 0.76 + 1.745; // top rim = 4.25m matching Luang Pu Hall eaves
  wtCylinder.castShadow = true;
  wtCylinder.receiveShadow = true;
  waterTankGroup.add(wtCylinder);

  // Structural horizontal white/silver reinforcement ribs
  const wtBandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.35,
      metalness: 0.35,
    })
  );
  [1.42, 2.52, 3.62, 4.21].forEach((by) => {
    const band = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.48, 1.48, 0.08, 24)),
      wtBandMat
    );
    band.position.y = by;
    band.castShadow = true;
    waterTankGroup.add(band);
  });

  // Shallow dome cap & top inspection hatch
  const wtCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.45, 1.48, 0.22, 24)),
    wtBandMat
  );
  wtCap.position.y = 4.36;
  wtCap.castShadow = true;
  waterTankGroup.add(wtCap);

  const wtHatch = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 12)),
    mats.darkSteel
  );
  wtHatch.position.y = 4.5;
  waterTankGroup.add(wtHatch);

  // Vertical galvanized access ladder on -X side (facing parking/walkway)
  [-0.22, 0.22].forEach((lz) => {
    const rail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.05, 4.05, 0.05)),
      wtBandMat
    );
    rail.position.set(-1.54, 2.3, lz);
    rail.castShadow = true;
    waterTankGroup.add(rail);
  });
  for (let ry = 0.65; ry <= 4.15; ry += 0.38) {
    const rung = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.04, 0.04, 0.44)),
      wtBandMat
    );
    rung.position.set(-1.54, ry, 0);
    waterTankGroup.add(rung);
  }

  // Supply & overflow pipes on -Z side (toward pond) + valve box
  const wtPipeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0369a1,
      roughness: 0.4,
      metalness: 0.25,
    })
  );
  const wtMainPipe = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 3.6, 8)),
    wtPipeMat
  );
  wtMainPipe.position.set(0.35, 2.1, -1.56);
  wtMainPipe.castShadow = true;
  waterTankGroup.add(wtMainPipe);

  const wtTopElbow = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.16, 0.16, 0.35)),
    wtPipeMat
  );
  wtTopElbow.position.set(0.35, 3.85, -1.42);
  waterTankGroup.add(wtTopElbow);

  const wtValveBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.55, 0.45, 0.45)),
    mats.trimBlue
  );
  wtValveBox.position.set(0.35, 0.5, -1.62);
  wtValveBox.castShadow = true;
  waterTankGroup.add(wtValveBox);

  campusGroup.add(waterTankGroup);
  tagClickable(waterTankGroup, 'water_tank', clickables);

  // Paved driveway apron in front of relocated Car Parking & Workshop + connector lane
  const parkingDriveApron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(36.0, 0.1, 2.8)),
    mats.concrete
  );
  parkingDriveApron.position.set(18.6, 0.01, -35.4);
  parkingDriveApron.receiveShadow = true;
  campusGroup.add(parkingDriveApron);

  const parkingConnectLane = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.6, 0.1, 12.2)),
    mats.concrete
  );
  parkingConnectLane.position.set(35.2, 0.01, -30.5);
  parkingConnectLane.receiveShadow = true;
  campusGroup.add(parkingConnectLane);

  // ที่จอดรถยนต์ (ขยับตามมาอยู่ระดับด้านหน้าสระน้ำ z = -40.0 ทอดยาวไปทางทิศใต้ -X)
  const carParkingGroup = new THREE.Group();
  carParkingGroup.position.set(24.5, 0, -40.0);

  // Asphalt parking lot slab with 7 white parking stalls
  const parkingPad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(24.0, 0.16, 6.4)),
    mats.carParkingMat
  );
  parkingPad.position.y = 0.04;
  parkingPad.receiveShadow = true;
  carParkingGroup.add(parkingPad);

  // Carport shelter columns & corrugated steel canopy roof
  [-11.2, -3.7, 3.7, 11.2].forEach((px) => {
    [-2.5, 1.8].forEach((pz) => {
      const post = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 2.8, 6)),
        mats.darkSteel
      );
      post.position.set(px, 1.45, pz);
      post.castShadow = true;
      carParkingGroup.add(post);
    });
  });

  const carportRoof = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(23.6, 0.16, 5.2)),
    mats.trimBlue
  );
  carportRoof.position.set(0, 2.9, -0.35);
  carportRoof.rotation.x = 0.07;
  carportRoof.castShadow = true;
  carParkingGroup.add(carportRoof);

  // Night bulbs under carport canopy
  [-7.5, 0, 7.5].forEach((bx) => {
    const bulb = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.18, 8, 8)),
      mats.lampBulbMat
    );
    bulb.position.set(bx, 2.72, -0.35);
    carParkingGroup.add(bulb);
  });

  // 6 Detailed Low-Poly Cars parked neatly in stalls
  const parkedCarSpecs = [
    { stall: 0, color: 0xef4444, isSuv: false },
    { stall: 1, color: 0x3b82f6, isSuv: true },
    { stall: 2, color: 0xf8fafc, isSuv: false },
    { stall: 4, color: 0xf59e0b, isSuv: true },
    { stall: 5, color: 0x10b981, isSuv: false },
    { stall: 6, color: 0x64748b, isSuv: false },
  ];
  const stallWidth = 24.0 / 7;
  parkedCarSpecs.forEach(({ stall, color, isSuv }) => {
    const sx = -12.0 + (stall + 0.5) * stallWidth;
    const car = new THREE.Group();
    car.position.set(sx, 0.12, -0.2);

    const cMat = trackMat(new THREE.MeshStandardMaterial({ color, roughness: 0.42 }));
    const body = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.8, isSuv ? 0.78 : 0.65, 3.6)),
      cMat
    );
    body.position.y = 0.52;
    body.castShadow = true;
    car.add(body);

    const cabin = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.52, isSuv ? 0.62 : 0.54, isSuv ? 2.2 : 1.75)),
      mats.windowGlass
    );
    cabin.position.set(0, isSuv ? 1.15 : 1.06, -0.18);
    cabin.castShadow = true;
    car.add(cabin);

    // 4 Wheels
    [-0.86, 0.86].forEach((wx) => {
      [-1.1, 1.1].forEach((wz) => {
        const wheel = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 8)),
          mats.darkSteel
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.28, wz);
        car.add(wheel);
      });
    });

    carParkingGroup.add(car);
  });

  campusGroup.add(carParkingGroup);
  tagClickable(carParkingGroup, 'car_parking', clickables);

  // โรงเชื่อม (ต่อจากที่จอดรถยนต์ไปทางทิศใต้ z = -40.0 กั้นรอบอาคารด้วยลูกกรงตาข่ายเหล็ก)
  const workshopGroup = new THREE.Group();
  workshopGroup.position.set(6.2, 0, -40.0);

  // Concrete floor foundation plinth
  const wsPlinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.8, 0.3, 6.8)),
    mats.concrete
  );
  wsPlinth.position.y = 0.15;
  wsPlinth.receiveShadow = true;
  workshopGroup.add(wsPlinth);

  // Structural steel/concrete pillars on all sides
  [-4.45, 0, 4.45].forEach((wx) => {
    [-2.9, 2.9].forEach((wz) => {
      // Concrete footing pedestal
      const footing = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.42, 0.55, 0.42)),
        mats.wallCream
      );
      footing.position.set(wx, 0.58, wz);
      footing.castShadow = true;
      workshopGroup.add(footing);

      // Steel pillar
      const pillar = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 2.8, 8)),
        mats.darkSteel
      );
      pillar.position.set(wx, 2.2, wz);
      pillar.castShadow = true;
      workshopGroup.add(pillar);
    });
  });

  // Half-solid lower walls (y = 0.30..1.85) + concrete sill + upper wire-mesh grille (y = 1.88..3.45) on all 4 sides
  const wsHalfSolidH = 1.55;
  const wsHalfSolidY = 0.3 + wsHalfSolidH / 2; // 1.075
  const wsSillY = 1.85;
  const wsUpperMeshH = 1.57;
  const wsUpperMeshY = 1.88 + wsUpperMeshH / 2; // 2.665

  // Steel roof perimeter beams & cross trusses
  [-2.9, 2.9].forEach((wz) => {
    const longBeam = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(9.2, 0.2, 0.22)),
      mats.darkSteel
    );
    longBeam.position.set(0, 3.55, wz);
    longBeam.castShadow = true;
    workshopGroup.add(longBeam);
  });
  [-4.45, 0, 4.45].forEach((wx) => {
    const crossBeam = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.22, 0.2, 6.0)),
      mats.darkSteel
    );
    crossBeam.position.set(wx, 3.55, 0);
    crossBeam.castShadow = true;
    workshopGroup.add(crossBeam);
  });

  // Left (-X) & Right (+X) walls: half solid + half wire mesh
  [-4.45, 4.45].forEach((sx) => {
    const sideLower = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.24, wsHalfSolidH, 5.56)),
      mats.wallCream
    );
    sideLower.position.set(sx, wsHalfSolidY, 0);
    sideLower.castShadow = true;
    sideLower.receiveShadow = true;
    workshopGroup.add(sideLower);

    const sideSill = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, 0.06, 5.56)),
      mats.concrete
    );
    sideSill.position.set(sx, wsSillY, 0);
    workshopGroup.add(sideSill);

    const sideUpper = createFramedWirePanel(5.52, wsUpperMeshH, 2);
    sideUpper.rotation.y = Math.PI / 2;
    sideUpper.position.set(sx, wsUpperMeshY, 0);
    workshopGroup.add(sideUpper);
  });

  // Back (-Z) walls: two bays of half solid + half wire mesh
  [-2.225, 2.225].forEach((bx) => {
    const backLower = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(4.22, wsHalfSolidH, 0.24)),
      mats.wallCream
    );
    backLower.position.set(bx, wsHalfSolidY, -2.9);
    backLower.castShadow = true;
    backLower.receiveShadow = true;
    workshopGroup.add(backLower);

    const backSill = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(4.22, 0.06, 0.28)),
      mats.concrete
    );
    backSill.position.set(bx, wsSillY, -2.9);
    workshopGroup.add(backSill);

    const backUpper = createFramedWirePanel(4.2, wsUpperMeshH, 1);
    backUpper.position.set(bx, wsUpperMeshY, -2.9);
    workshopGroup.add(backUpper);
  });

  // Front (+Z) left bay: half solid + half wire mesh
  const frontLeftLower = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.22, wsHalfSolidH, 0.24)),
    mats.wallCream
  );
  frontLeftLower.position.set(-2.225, wsHalfSolidY, 2.9);
  frontLeftLower.castShadow = true;
  frontLeftLower.receiveShadow = true;
  workshopGroup.add(frontLeftLower);

  const frontLeftSill = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.22, 0.06, 0.28)),
    mats.concrete
  );
  frontLeftSill.position.set(-2.225, wsSillY, 2.9);
  workshopGroup.add(frontLeftSill);

  const frontLeftUpper = createFramedWirePanel(4.2, wsUpperMeshH, 1);
  frontLeftUpper.position.set(-2.225, wsUpperMeshY, 2.9);
  workshopGroup.add(frontLeftUpper);

  // Front (+Z) right bay: flanking half-solid/half-mesh wing walls + wide open double doorway
  [0.55, 3.9].forEach((wx) => {
    const wingLower = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.84, wsHalfSolidH, 0.24)),
      mats.wallCream
    );
    wingLower.position.set(wx, wsHalfSolidY, 2.9);
    wingLower.castShadow = true;
    wingLower.receiveShadow = true;
    workshopGroup.add(wingLower);

    const wingSill = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.84, 0.06, 0.28)),
      mats.concrete
    );
    wingSill.position.set(wx, wsSillY, 2.9);
    workshopGroup.add(wingSill);

    const wingUpper = createFramedWirePanel(0.82, wsUpperMeshH, 0);
    wingUpper.position.set(wx, wsUpperMeshY, 2.9);
    workshopGroup.add(wingUpper);
  });

  // Doorway steel jambs, lintel, and wire-mesh transom
  [0.99, 3.46].forEach((jx) => {
    const jamb = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.1, 3.15, 0.26)),
      mats.darkSteel
    );
    jamb.position.set(jx, 1.875, 2.9);
    jamb.castShadow = true;
    workshopGroup.add(jamb);
  });

  const doorLintel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.56, 0.1, 0.24)),
    mats.darkSteel
  );
  doorLintel.position.set(2.225, 2.98, 2.9);
  doorLintel.castShadow = true;
  workshopGroup.add(doorLintel);

  const doorTransom = createFramedWirePanel(2.38, 0.42, 1);
  doorTransom.position.set(2.225, 3.24, 2.9);
  workshopGroup.add(doorTransom);

  // Open double-leaf front doors (lower half solid panel, upper half wire mesh) swung outward
  const createWorkshopDoorLeaf = (side: 'left' | 'right') => {
    const leafPivot = new THREE.Group();
    const leafW = 1.14;
    const dir = side === 'left' ? 1 : -1;
    const cx = dir * (leafW / 2);

    // Lower solid door panel (y = 0.02..1.38)
    const lowerPanel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(leafW, 1.36, 0.08)),
      mats.wallCream
    );
    lowerPanel.position.set(cx, 0.7, 0);
    lowerPanel.castShadow = true;
    leafPivot.add(lowerPanel);

    // Perimeter steel frame
    const frameH = 2.6;
    [0.03, leafW - 0.03].forEach((fx) => {
      const stile = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.06, frameH, 0.09)),
        mats.darkSteel
      );
      stile.position.set(dir * fx, frameH / 2, 0);
      stile.castShadow = true;
      leafPivot.add(stile);
    });
    [0.03, 1.38, frameH - 0.03].forEach((fy) => {
      const rail = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(leafW, 0.06, 0.09)),
        mats.darkSteel
      );
      rail.position.set(cx, fy, 0);
      rail.castShadow = true;
      leafPivot.add(rail);
    });

    // Upper wire-mesh grille (y = 1.41..2.57)
    const upperMesh = createFramedWirePanel(leafW - 0.1, 1.14, 0);
    upperMesh.position.set(cx, 1.98, 0);
    leafPivot.add(upperMesh);

    // Door handle near meeting edge
    const handle = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.06, 0.18, 0.14)),
      mats.trimBlue
    );
    handle.position.set(dir * (leafW - 0.14), 1.15, 0);
    leafPivot.add(handle);

    return leafPivot;
  };

  const leftDoorLeaf = createWorkshopDoorLeaf('left');
  leftDoorLeaf.position.set(1.05, 0.3, 3.01);
  leftDoorLeaf.rotation.y = -Math.PI * 0.58; // Swung wide open outward (+Z, slightly -X)
  workshopGroup.add(leftDoorLeaf);

  const rightDoorLeaf = createWorkshopDoorLeaf('right');
  rightDoorLeaf.position.set(3.4, 0.3, 3.01);
  rightDoorLeaf.rotation.y = Math.PI * 0.58; // Swung wide open outward (+Z, slightly +X)
  workshopGroup.add(rightDoorLeaf);

  // Warm interior hanging workshop lamps clearly visible through the wire-mesh enclosure
  [-2.22, 2.22].forEach((bx) => {
    const cord = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 6)),
      mats.darkSteel
    );
    cord.position.set(bx, 3.45, 0);
    workshopGroup.add(cord);

    const wsBulb = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.22, 8, 8)),
      mats.lampBulbMat
    );
    wsBulb.position.set(bx, 3.15, 0);
    workshopGroup.add(wsBulb);
  });

  // Interior welding workshop equipment clearly visible inside through the lattice
  const wsBench = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.4, 0.85, 1.05)),
    mats.woodWarm
  );
  wsBench.position.set(-2.2, 0.72, -1.9);
  wsBench.castShadow = true;
  workshopGroup.add(wsBench);

  const toolCabinet = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.4, 1.75, 0.7)),
    mats.roofRedOrange
  );
  toolCabinet.position.set(2.8, 1.18, -2.0);
  toolCabinet.castShadow = true;
  workshopGroup.add(toolCabinet);

  const workTable2 = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.8, 0.82, 1.1)),
    mats.woodWarm
  );
  workTable2.position.set(1.6, 0.71, 0.4);
  workTable2.castShadow = true;
  workshopGroup.add(workTable2);

  // Compact welding machine + gas cylinder
  const welderUnit = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.65, 0.72, 0.55)),
    mats.trimBlue
  );
  welderUnit.position.set(-1.3, 0.66, 0.8);
  welderUnit.castShadow = true;
  workshopGroup.add(welderUnit);

  const gasTankMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.45 }));
  const gasTank = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 1.35, 8)),
    gasTankMat
  );
  gasTank.position.set(-2.0, 0.98, 0.85);
  gasTank.castShadow = true;
  workshopGroup.add(gasTank);

  const spareTire = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.35, 0.14, 6, 12)),
    mats.darkSteel
  );
  spareTire.position.set(-3.4, 0.72, 1.4);
  spareTire.rotation.y = Math.PI / 2;
  spareTire.castShadow = true;
  workshopGroup.add(spareTire);

  // Front sun-shading awning (+Z)
  const wsAwning = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.4, 0.16, 1.1)),
    mats.trimBlue
  );
  wsAwning.position.set(0, 3.38, 3.25);
  wsAwning.rotation.x = 0.24;
  wsAwning.castShadow = true;
  workshopGroup.add(wsAwning);

  // Pitched red-orange gable roof supported by the enclosed steel-mesh frame
  const wsRoof = createGableRoof(9.3, 6.1, 1.65, 0.55, mats.roofRedOrange);
  wsRoof.position.set(0, 3.62, 0);
  workshopGroup.add(wsRoof);

  campusGroup.add(workshopGroup);
  tagClickable(workshopGroup, 'workshop', clickables);

  // =========================================================================
  // 6. PERIMETER TREES (InstancedMesh for crisp 60fps + Flame Tree accents!)
  // =========================================================================
  const treeCoords: [number, number, number, boolean][] = [
    // Front fence trees along main road (widely spaced for an open view, clear of bleachers)
    [-45.8, 25.2, 1.25, false],
    [44, 25.2, 1.25, false],
    // Outside road trees
    [-36, 43.5, 1.35, false],
    [38, 43.5, 1.35, false],
    // Left perimeter trees
    [-46.8, 14, 1.3, false],
    [-46.8, -6, 1.25, false],
    [-47.0, -35, 1.3, false],
    // Back perimeter trees
    [-40, -50.6, 1.3, false],
    [-24, -50.6, 1.3, false],
    [8, -50.2, 1.25, false],
    [39.8, -43.2, 1.2, false], // Between car parking shelter (x<=36.5) and water tank (x>=43.1), aligned with garage west edge (z=-43.2)
    // Right perimeter trees (cleanly along x = 50.2 outside buildings)
    [50.2, 8, 1.25, false],
    // 3 Accent trees moved south to the green grass field edge (just inside plaza/grass border at x = 2.5)
    [1.85, 13, 1.1, true],
    [1.85, 4, 1.0, true],
    [1.85, -5, 1.2, false],
    [-36, -15, 1.05, false],
  ];

  const greenCount = treeCoords.filter((t) => !t[3]).length;
  const flameCount = treeCoords.filter((t) => t[3]).length;

  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.9 }));
  const canopyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, flatShading: true })
  );
  const flameCanopyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.82, flatShading: true })
  );

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.28, 1.9, 6));
  trunkGeo.translate(0, 0.95, 0);
  const coneLowGeo = trackGeo(new THREE.DodecahedronGeometry(1.45, 0));
  coneLowGeo.translate(0, 2.75, 0);
  const coneHighGeo = trackGeo(new THREE.DodecahedronGeometry(1.05, 0));
  coneHighGeo.translate(0.2, 3.85, -0.1);

  const greenTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, greenCount);
  const greenCrown1 = new THREE.InstancedMesh(coneLowGeo, canopyMat, greenCount);
  const greenCrown2 = new THREE.InstancedMesh(coneHighGeo, canopyMat, greenCount);
  [greenTrunks, greenCrown1, greenCrown2].forEach((im) => {
    im.castShadow = true;
    im.receiveShadow = true;
    im.frustumCulled = false;
  });

  const flameTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, flameCount);
  const flameCrown1 = new THREE.InstancedMesh(coneLowGeo, flameCanopyMat, flameCount);
  [flameTrunks, flameCrown1].forEach((im) => {
    im.castShadow = true;
    im.receiveShadow = true;
    im.frustumCulled = false;
  });

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  const greens = [0x389e48, 0x45b254, 0x2f8c3f, 0x52bd59];

  let gi = 0;
  let fi = 0;
  treeCoords.forEach(([x, z, s, isFlame], idx) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, idx * 1.17, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();

    if (isFlame) {
      flameTrunks.setMatrixAt(fi, dummy.matrix);
      flameCrown1.setMatrixAt(fi, dummy.matrix);
      fi++;
    } else {
      greenTrunks.setMatrixAt(gi, dummy.matrix);
      greenCrown1.setMatrixAt(gi, dummy.matrix);
      greenCrown2.setMatrixAt(gi, dummy.matrix);
      colorTmp.setHex(greens[idx % greens.length]);
      greenCrown1.setColorAt(gi, colorTmp);
      colorTmp.offsetHSL(0.01, 0, 0.04);
      greenCrown2.setColorAt(gi, colorTmp);
      gi++;
    }
  });

  greenTrunks.instanceMatrix.needsUpdate = true;
  greenCrown1.instanceMatrix.needsUpdate = true;
  greenCrown2.instanceMatrix.needsUpdate = true;
  if (greenCrown1.instanceColor) greenCrown1.instanceColor.needsUpdate = true;
  if (greenCrown2.instanceColor) greenCrown2.instanceColor.needsUpdate = true;
  greenTrunks.computeBoundingSphere();
  greenCrown1.computeBoundingSphere();
  greenCrown2.computeBoundingSphere();

  flameTrunks.instanceMatrix.needsUpdate = true;
  flameCrown1.instanceMatrix.needsUpdate = true;
  flameTrunks.computeBoundingSphere();
  flameCrown1.computeBoundingSphere();

  campusGroup.add(greenTrunks, greenCrown1, greenCrown2, flameTrunks, flameCrown1);

  // =========================================================================
  // 7. STREET LAMPS & CAMPUS NIGHT LIGHTS (Glow warmly at dusk/night)
  // =========================================================================
  const lampPositions: [number, number, boolean][] = [
    // Main road & Gate lamps (with PointLight for warm pools)
    [-25, 31.2, false],
    [-10, 31.2, true],
    [19.4, 31.2, false],
    [35, 31.2, false],
    // Grass border outside running track / plaza edge
    [1.4, -11, false],
    [17.5, 12, false],
    [17.5, -4, false],
    [-6, -15, false],
    // Basketball & Canteen zone
    [12.5, -18.5, true],
    [35.5, -13.0, true],
    // Car parking, Workshop & Beach Volleyball night lamps
    [24.5, -35.6, true],
    [6.2, -35.6, false],
    [-7.5, -34.2, true],
    // Back of 4-story building service lane
    [34.5, 4.5, true],
    [34.5, 16.0, false],
    // Shrine
    [26.0, 23.8, false],
  ];

  const lampPostGeo = trackGeo(new THREE.CylinderGeometry(0.07, 0.1, 4.4, 6));
  const lampArmGeo = trackGeo(new THREE.BoxGeometry(0.65, 0.08, 0.08));
  const lampHeadGeo = trackGeo(new THREE.SphereGeometry(0.24, 8, 8));

  lampPositions.forEach(([lx, lz, hasLight]) => {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 0, lz);

    const post = new THREE.Mesh(lampPostGeo, mats.darkSteel);
    post.position.y = 2.2;
    post.castShadow = true;
    lamp.add(post);

    const arm = new THREE.Mesh(lampArmGeo, mats.darkSteel);
    arm.position.set(0.28, 4.35, 0);
    lamp.add(arm);

    const head = new THREE.Mesh(lampHeadGeo, mats.lampBulbMat);
    head.position.set(0.55, 4.22, 0);
    lamp.add(head);

    if (hasLight) {
      const pLight = new THREE.PointLight(0xffbe55, 0, 26, 1.5);
      pLight.position.set(0.55, 4.0, 0);
      lamp.add(pLight);
      nightPointLights.push(pLight);
    }

    campusGroup.add(lamp);
  });

  // =========================================================================
  // 8. NIGHT STARFIELD (Fades in smoothly at night)
  // =========================================================================
  const starCount = 260;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.42;
    const r = 165 + Math.random() * 25;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi) + 12;
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = trackGeo(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xfef9c3,
      size: 1.4,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  const starsPoints = new THREE.Points(starGeo, starMat);
  scene.add(starsPoints);

  return {
    campusGroup,
    flagMesh,
    flagBasePositions,
    sportsFlags,
    trafficCars,
    nightPointLights,
    clickables,
    starsPoints,
    dispose: () => {
      localGeometries.forEach((g) => g.dispose());
      localMaterials.forEach((m) => m.dispose());
      localTextures.forEach((t) => t.dispose());
    },
  };
}
