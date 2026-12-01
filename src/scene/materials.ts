import * as THREE from 'three';

export interface CampusMaterials {
  grass: THREE.MeshStandardMaterial;
  outerField: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  plazaSurface: THREE.MeshStandardMaterial;
  asphaltRoad: THREE.MeshStandardMaterial;
  campusRoadMat: THREE.MeshStandardMaterial;
  wallCream: THREE.MeshStandardMaterial;
  wallWhite: THREE.MeshStandardMaterial;
  trimPeach: THREE.MeshStandardMaterial;
  trimBlue: THREE.MeshStandardMaterial;
  roofOrange: THREE.MeshStandardMaterial;
  roofRedOrange: THREE.MeshStandardMaterial;
  roofGold: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  poleSilver: THREE.MeshStandardMaterial;
  woodWarm: THREE.MeshStandardMaterial;
  fenceWhite: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshStandardMaterial;
  windowGlowMat: THREE.MeshStandardMaterial;
  lampBulbMat: THREE.MeshStandardMaterial;
  signLightMat: THREE.MeshStandardMaterial;
  footballTurfMat: THREE.MeshStandardMaterial;
  basketballCourtMat: THREE.MeshStandardMaterial;
  beachSandMat: THREE.MeshStandardMaterial;
  carParkingMat: THREE.MeshStandardMaterial;
  schoolSignMat: THREE.MeshStandardMaterial;
  thaiFlagMat: THREE.MeshStandardMaterial;
  bleacherBlue: THREE.MeshStandardMaterial;
  disposables: { dispose: () => void }[];
}

function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  maxAnisotropy: number,
  isColor = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createCampusMaterials(maxAnisotropy: number): CampusMaterials {
  const disposables: { dispose: () => void }[] = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // 1. Thai National Flag (ธงไตรรงค์)
  const flagTex = track(
    createCanvasTexture(
      512,
      340,
      (ctx, w, h) => {
        const stripe = h / 6;
        ctx.fillStyle = '#d91e2a';
        ctx.fillRect(0, 0, w, stripe);
        ctx.fillRect(0, stripe * 5, w, stripe);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, stripe, w, stripe);
        ctx.fillRect(0, stripe * 4, w, stripe);
        ctx.fillStyle = '#1b2b65';
        ctx.fillRect(0, stripe * 2, w, stripe * 2);
      },
      maxAnisotropy
    )
  );

  // 2. School Entrance Sign Texture
  const signTex = track(
    createCanvasTexture(
      1024,
      256,
      (ctx, w, h) => {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#1e3a8a');
        grad.addColorStop(1, '#1d4ed8');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Gold border
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 14;
        ctx.strokeRect(14, 14, w - 28, h - 28);

        // Text
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 46px "Prompt", "Sarabun", sans-serif';
        ctx.fillText('โรงเรียนบ้านง่อนหนองพะเนาว์มิตรภาพที่ 126', w / 2, h / 2 - 24);

        ctx.fillStyle = '#fde68a';
        ctx.font = '600 28px "Sarabun", sans-serif';
        ctx.fillText('สำนักงานเขตพื้นที่การศึกษาประถมศึกษาสกลนคร เขต 2', w / 2, h / 2 + 38);
      },
      maxAnisotropy
    )
  );

  // 3. Football Field Texture (vivid green pitch + crisp white lines)
  const footballTex = track(
    createCanvasTexture(
      1024,
      768,
      (ctx, w, h) => {
        // Striped mowed grass
        const stripes = 12;
        const stripeW = w / stripes;
        for (let i = 0; i < stripes; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#4cb849' : '#57c654';
          ctx.fillRect(i * stripeW, 0, stripeW + 1, h);
        }

        // Subtle warm soil patches like aerial photo
        ctx.fillStyle = 'rgba(175, 148, 92, 0.16)';
        ctx.beginPath();
        ctx.ellipse(w * 0.45, h * 0.56, 95, 55, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(w * 0.68, h * 0.35, 65, 38, -0.2, 0, Math.PI * 2);
        ctx.fill();

        // White field lines
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.lineWidth = 6;
        const pad = 42;
        ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

        // Halfway line
        ctx.beginPath();
        ctx.moveTo(w / 2, pad);
        ctx.lineTo(w / 2, h - pad);
        ctx.stroke();

        // Center circle
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, 78, 0, Math.PI * 2);
        ctx.stroke();

        // Center dot
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, 7, 0, Math.PI * 2);
        ctx.fill();

        // Penalty boxes (left & right)
        const boxW = 120;
        const boxH = 260;
        ctx.strokeRect(pad, (h - boxH) / 2, boxW, boxH);
        ctx.strokeRect(w - pad - boxW, (h - boxH) / 2, boxW, boxH);

        const goalW = 48;
        const goalH = 120;
        ctx.strokeRect(pad, (h - goalH) / 2, goalW, goalH);
        ctx.strokeRect(w - pad - goalW, (h - goalH) / 2, goalW, goalH);
      },
      maxAnisotropy
    )
  );

  // 4. Basketball Court Texture
  const bballTex = track(
    createCanvasTexture(
      1024,
      640,
      (ctx, w, h) => {
        // Outer teal apron
        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(0, 0, w, h);

        // Inner orange court
        const pad = 48;
        ctx.fillStyle = '#ea580c';
        ctx.fillRect(pad, pad, w - pad * 2, h - pad * 2);

        // Key / paint zones in teal-blue
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(pad, h / 2 - 90, 170, 180);
        ctx.fillRect(w - pad - 170, h / 2 - 90, 170, 180);

        // White lines
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 7;
        ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

        // Center line & circle
        ctx.beginPath();
        ctx.moveTo(w / 2, pad);
        ctx.lineTo(w / 2, h - pad);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(w / 2, h / 2, 74, 0, Math.PI * 2);
        ctx.stroke();

        // Keys & 3-point arcs
        ctx.strokeRect(pad, h / 2 - 90, 170, 180);
        ctx.strokeRect(w - pad - 170, h / 2 - 90, 170, 180);

        ctx.beginPath();
        ctx.arc(pad + 60, h / 2, 185, -Math.PI * 0.43, Math.PI * 0.43);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(w - pad - 60, h / 2, 185, Math.PI * 0.57, Math.PI * 1.43);
        ctx.stroke();
      },
      maxAnisotropy
    )
  );

  // 5. Concrete Plaza with multi-court markings (takraw/volleyball lines visible in aerial photo)
  const plazaTex = track(
    createCanvasTexture(
      512,
      1024,
      (ctx, w, h) => {
        ctx.fillStyle = '#dfd9ce';
        ctx.fillRect(0, 0, w, h);

        // Subtle concrete grid joints
        ctx.strokeStyle = 'rgba(130, 124, 112, 0.18)';
        ctx.lineWidth = 2;
        for (let y = 0; y < h; y += 64) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
        for (let x = 0; x < w; x += 64) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }

        // White painted court markings on central plaza (just like drone photo 1!)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 5;
        const drawCourt = (cx: number, cy: number, cw: number, ch: number) => {
          ctx.strokeRect(cx - cw / 2, cy - ch / 2, cw, ch);
          ctx.beginPath();
          ctx.moveTo(cx - cw / 2, cy);
          ctx.lineTo(cx + cw / 2, cy);
          ctx.stroke();
        };
        drawCourt(w * 0.48, h * 0.34, 180, 240);
        drawCourt(w * 0.48, h * 0.62, 180, 240);
      },
      maxAnisotropy
    )
  );

  // 6. Main Road Asphalt Texture
  const roadTex = track(
    createCanvasTexture(
      1024,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#474c54';
        ctx.fillRect(0, 0, w, h);

        // Edge lines
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(0, 16, w, 6);
        ctx.fillRect(0, h - 22, w, 6);

        // Dashed yellow center line
        ctx.fillStyle = '#fbbf24';
        for (let x = 20; x < w; x += 90) {
          ctx.fillRect(x, h / 2 - 4, 52, 8);
        }
      },
      maxAnisotropy
    )
  );
  roadTex.wrapS = THREE.RepeatWrapping;
  roadTex.repeat.set(3, 1);

  // 7. Beach Volleyball Sand Court Texture
  const beachSandTex = track(
    createCanvasTexture(
      1024,
      640,
      (ctx, w, h) => {
        ctx.fillStyle = '#f3d48c';
        ctx.fillRect(0, 0, w, h);

        // Subtle warm sand variation patches & rake ripples
        for (let i = 0; i < 42; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(226, 186, 108, 0.25)' : 'rgba(253, 232, 174, 0.28)';
          const rx = ((i * 197) % w);
          const ry = ((i * 131) % h);
          ctx.beginPath();
          ctx.ellipse(rx, ry, 75, 28, 0.15, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(205, 165, 90, 0.18)';
        ctx.lineWidth = 3;
        for (let y = 24; y < h; y += 28) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }

        // Crisp court boundary tape (royal blue / white)
        const padX = 110;
        const padY = 85;
        ctx.strokeStyle = '#1d4ed8';
        ctx.lineWidth = 10;
        ctx.strokeRect(padX, padY, w - padX * 2, h - padY * 2);

        // Center line under net
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(w / 2, padY);
        ctx.lineTo(w / 2, h - padY);
        ctx.stroke();
      },
      maxAnisotropy
    )
  );

  // 8. Car Parking Lot Asphalt Texture (7 stalls extending E-W along -X)
  const parkingTex = track(
    createCanvasTexture(
      1024,
      320,
      (ctx, w, h) => {
        ctx.fillStyle = '#525864';
        ctx.fillRect(0, 0, w, h);

        // Concrete curb border top/bottom
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(0, 0, w, 10);
        ctx.fillRect(0, h - 10, w, 10);

        // 7 crisp white parking stall dividers
        const stalls = 7;
        const stallW = w / stalls;
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 8;
        for (let i = 0; i <= stalls; i++) {
          const x = i * stallW;
          ctx.beginPath();
          ctx.moveTo(x, 22);
          ctx.lineTo(x, h - 22);
          ctx.stroke();
        }

        // Subtle yellow wheel-stop bar lines near back (-Z)
        ctx.fillStyle = '#fbbf24';
        for (let i = 0; i < stalls; i++) {
          ctx.fillRect(i * stallW + 26, 36, stallW - 52, 10);
        }
      },
      maxAnisotropy
    )
  );

  return {
    grass: track(new THREE.MeshStandardMaterial({ color: 0x73c458, roughness: 0.9, flatShading: true })),
    outerField: track(new THREE.MeshStandardMaterial({ color: 0x89ce65, roughness: 0.95, flatShading: true })),
    concrete: track(new THREE.MeshStandardMaterial({ color: 0xd6d0c4, roughness: 0.88 })),
    plazaSurface: track(
      new THREE.MeshStandardMaterial({
        map: plazaTex,
        roughness: 0.86,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    ),
    asphaltRoad: track(new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.82 })),
    campusRoadMat: track(
      new THREE.MeshStandardMaterial({
        color: 0x4b5563,
        roughness: 0.84,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    ),
    wallCream: track(new THREE.MeshStandardMaterial({ color: 0xfef7ec, roughness: 0.78 })),
    wallWhite: track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.75 })),
    trimPeach: track(new THREE.MeshStandardMaterial({ color: 0xf4a28c, roughness: 0.72 })),
    trimBlue: track(new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.65 })),
    roofOrange: track(new THREE.MeshStandardMaterial({ color: 0xe65c2e, roughness: 0.62, flatShading: true })),
    roofRedOrange: track(new THREE.MeshStandardMaterial({ color: 0xd64827, roughness: 0.65, flatShading: true })),
    roofGold: track(new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35, metalness: 0.55 })),
    darkSteel: track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.6 })),
    poleSilver: track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.85 })),
    woodWarm: track(new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.82 })),
    fenceWhite: track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 })),
    windowGlass: track(new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.18, metalness: 0.25 })),
    windowGlowMat: track(
      new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        emissive: new THREE.Color(0xffbe55),
        emissiveIntensity: 0,
        roughness: 0.2,
        metalness: 0.15,
      })
    ),
    lampBulbMat: track(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: new THREE.Color(0xffd275),
        emissiveIntensity: 0.05,
        roughness: 0.2,
      })
    ),
    signLightMat: track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: new THREE.Color(0xfef08a),
        emissiveIntensity: 0,
        roughness: 0.3,
      })
    ),
    footballTurfMat: track(
      new THREE.MeshStandardMaterial({
        map: footballTex,
        roughness: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    ),
    basketballCourtMat: track(
      new THREE.MeshStandardMaterial({
        map: bballTex,
        roughness: 0.76,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    ),
    beachSandMat: track(
      new THREE.MeshStandardMaterial({
        map: beachSandTex,
        roughness: 0.94,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    ),
    carParkingMat: track(
      new THREE.MeshStandardMaterial({
        map: parkingTex,
        roughness: 0.84,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    ),
    schoolSignMat: track(
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0,
        roughness: 0.4,
      })
    ),
    thaiFlagMat: track(
      new THREE.MeshStandardMaterial({
        map: flagTex,
        side: THREE.DoubleSide,
        roughness: 0.65,
      })
    ),
    bleacherBlue: track(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.58 })),
    disposables,
  };
}
