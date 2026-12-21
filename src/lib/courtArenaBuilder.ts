import * as THREE from 'three';
import { COURT_DIMENSIONS } from './courtData';

export interface ArenaDynamicRefs {
  group: THREE.Group;
  updateScoreboard: (biru: number, oranye: number, phaseLabel: string) => void;
  updateAmbient: (elapsed: number, cheerEnergy: number, pointSide: 'biru' | 'oranye' | null) => void;
}

// Pre-allocated temp objects for instanced updates (zero GC in loop)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function makeHardwoodFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#8b694a';
  ctx.fillRect(0, 0, w, h);

  const plankRows = 32;
  const rowH = h / plankRows;
  const tones = ['#8b694a', '#826142', '#937151', '#7b5b3e', '#8e6d4d'];

  for (let r = 0; r < plankRows; r++) {
    const y = r * rowH;
    const cols = 4;
    const offset = (r % 2 === 0 ? 0 : 128) + ((r * 37) % 90);
    for (let c = -1; c <= cols; c++) {
      const x = c * (w / cols) + offset;
      const pw = w / cols;
      ctx.fillStyle = tones[(r * 7 + c * 3 + 10) % tones.length];
      ctx.fillRect(x, y, pw, rowH);

      // Subtle wood grain streaks
      ctx.fillStyle = 'rgba(92, 52, 22, 0.08)';
      for (let g = 0; g < 3; g++) {
        ctx.fillRect(x + 4, y + 4 + g * (rowH / 3.4), pw - 8, 1.5);
      }
      // Plank seam
      ctx.strokeStyle = 'rgba(82, 46, 18, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.5, y + 0.5, pw - 1, rowH - 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 6);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeBannerTexture(text: string, subText: string, bg: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);

  // Diagonal sport stripe accent
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(54, 0);
  ctx.lineTo(24, 128);
  ctx.lineTo(0, 128);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(458, 0);
  ctx.lineTo(512, 0);
  ctx.lineTo(512, 128);
  ctx.lineTo(488, 128);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 512, 8);
  ctx.fillRect(0, 120, 512, 8);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 42px "Outfit", sans-serif';
  ctx.fillText(text, 256, 52);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 22px "Inter", sans-serif';
  ctx.fillText(subText, 256, 94);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePennantTexture(title: string, bg: string, stripe: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 160, 384);

  ctx.fillStyle = stripe;
  ctx.fillRect(0, 0, 160, 32);
  ctx.fillRect(0, 320, 160, 20);
  ctx.fillRect(14, 0, 8, 384);
  ctx.fillRect(138, 0, 8, 384);

  // Small volleyball emblem
  ctx.save();
  ctx.translate(80, 108);
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-10, -4, 24, -0.8, 1.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(14, 8, 22, 2.2, 4.4);
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 28px "Outfit", sans-serif';
  const words = title.split(' ');
  words.forEach((w, i) => {
    ctx.fillText(w, 80, 204 + i * 38);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawScoreboardCanvas(
  canvas: HTMLCanvasElement,
  biru: number,
  oranye: number,
  phaseLabel: string,
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#0B1220';
  ctx.fillRect(0, 0, w, h);

  // Crisp LED frame glow
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Top header strip
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(22, 22, w - 44, 62);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FACC15';
  ctx.font = 'bold 30px "Outfit", sans-serif';
  ctx.fillText('VOLITRACK PJOK · ARENA BOLA VOLI SEKOLAH', w / 2, 54);

  // Team boxes
  // Biru (Left)
  ctx.fillStyle = '#0369A1';
  ctx.beginPath();
  ctx.roundRect(38, 104, 240, 178, 18);
  ctx.fill();
  ctx.fillStyle = '#E0F2FE';
  ctx.font = 'bold 30px "Outfit", sans-serif';
  ctx.fillText('TIM BIRU', 158, 140);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 104px "Outfit", sans-serif';
  ctx.fillText(String(biru).padStart(2, '0'), 158, 224);

  // Oranye (Right)
  ctx.fillStyle = '#C2410C';
  ctx.beginPath();
  ctx.roundRect(w - 278, 104, 240, 178, 18);
  ctx.fill();
  ctx.fillStyle = '#FFEDD5';
  ctx.font = 'bold 30px "Outfit", sans-serif';
  ctx.fillText('TIM ORANYE', w - 158, 140);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 104px "Outfit", sans-serif';
  ctx.fillText(String(oranye).padStart(2, '0'), w - 158, 224);

  // Center Set / Status display
  ctx.fillStyle = '#0F172A';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(302, 104, w - 604, 178, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 24px "Outfit", sans-serif';
  ctx.fillText('SET 1', w / 2, 142);

  ctx.fillStyle = '#38BDF8';
  ctx.font = 'bold 38px "Outfit", sans-serif';
  ctx.fillText('VS', w / 2, 194);

  ctx.fillStyle = '#FDE047';
  ctx.font = 'bold 22px "Inter", sans-serif';
  const cleanPhase = (phaseLabel || 'SIAP BERTANDING').slice(0, 18);
  ctx.fillText(cleanPhase, w / 2, 248);
}

function makeVolleyballSwirlTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, w, h);

  // Vibrant Mikasa-inspired curved blue & gold panels
  const drawBand = (yOffset: number, color: string, amp: number, thickness: number, phase: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const y = yOffset + Math.sin((x / w) * Math.PI * 4 + phase) * amp;
      if (x === 0) ctx.moveTo(x, y - thickness / 2);
      else ctx.lineTo(x, y - thickness / 2);
    }
    for (let x = w; x >= 0; x -= 8) {
      const y = yOffset + Math.sin((x / w) * Math.PI * 4 + phase) * amp;
      ctx.lineTo(x, y + thickness / 2);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();
  };

  drawBand(h * 0.28, '#1D4ED8', 22, 46, 0);
  drawBand(h * 0.56, '#FACC15', 22, 50, Math.PI * 0.5);
  drawBand(h * 0.80, '#1D4ED8', 18, 38, Math.PI);

  // Panel dividing arcs
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const x = (i / 6) * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + 28, h * 0.5, x, h);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildSkyDome(): THREE.Mesh {
  const skyGeo = new THREE.SphereGeometry(95, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x284e82) },
      midColor: { value: new THREE.Color(0x6b93b8) },
      horizonColor: { value: new THREE.Color(0xb8c5cf) },
      groundColor: { value: new THREE.Color(0x64748b) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 groundColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = horizonColor;
        if (h >= 0.0) {
          float t1 = smoothstep(0.0, 0.28, h);
          float t2 = smoothstep(0.22, 0.85, h);
          col = mix(horizonColor, midColor, t1);
          col = mix(col, topColor, t2);
        } else {
          col = mix(horizonColor, groundColor, smoothstep(0.0, -0.25, h));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(skyGeo, skyMat);
}

function buildPlanterPalm(seed: number): THREE.Group {
  const g = new THREE.Group();

  // Faceted modern concrete/slate planter
  const potMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.72,
    metalness: 0.12,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.55,
    metalness: 0.2,
  });
  const soilMat = new THREE.MeshStandardMaterial({
    color: 0x4a3728,
    roughness: 0.96,
  });

  const potBase = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.44, 0.78, 8), potMat);
  potBase.position.y = 0.39;
  potBase.castShadow = true;
  potBase.receiveShadow = true;
  g.add(potBase);

  const potRim = new THREE.Mesh(new THREE.CylinderGeometry(0.63, 0.6, 0.1, 8), rimMat);
  potRim.position.y = 0.8;
  potRim.castShadow = true;
  g.add(potRim);

  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.06, 8), soilMat);
  soil.position.y = 0.77;
  g.add(soil);

  // Multi-stem palm cluster (3 gracefully tilted trunks)
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.92 });
  const leafPalette = [0x15803d, 0x16a34a, 0x22c55e, 0x166534];

  const stemConfigs = [
    { h: 1.9, ox: 0.05, oz: 0.04, rx: 0.08, rz: -0.06 },
    { h: 1.45, ox: -0.14, oz: 0.12, rx: -0.16, rz: 0.14 },
    { h: 1.25, ox: 0.14, oz: -0.12, rx: 0.14, rz: 0.12 },
  ];

  // Curved palm frond blade geometry
  const frondShape = new THREE.Shape();
  frondShape.moveTo(0, 0);
  frondShape.quadraticCurveTo(0.22, 0.55, 0, 1.28);
  frondShape.quadraticCurveTo(-0.22, 0.55, 0, 0);
  const frondGeo = new THREE.ShapeGeometry(frondShape, 6);
  // Bend the frond gracefully downward
  const posAttr = frondGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const py = posAttr.getY(i);
    posAttr.setZ(i, -py * py * 0.28);
  }
  frondGeo.computeVertexNormals();

  stemConfigs.forEach((sc, idx) => {
    const stemGroup = new THREE.Group();
    stemGroup.position.set(sc.ox, 0.76, sc.oz);
    stemGroup.rotation.set(sc.rx, seed + idx * 1.4, sc.rz);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.078, sc.h, 7), trunkMat);
    trunk.position.y = sc.h / 2;
    trunk.castShadow = true;
    stemGroup.add(trunk);

    const crown = new THREE.Group();
    crown.position.y = sc.h;
    const leafCount = idx === 0 ? 7 : 5;
    for (let l = 0; l < leafCount; l++) {
      const lMat = new THREE.MeshStandardMaterial({
        color: leafPalette[(l + idx + seed) % leafPalette.length],
        roughness: 0.62,
        side: THREE.DoubleSide,
      });
      const frond = new THREE.Mesh(frondGeo, lMat);
      const yaw = (l / leafCount) * Math.PI * 2 + seed * 0.7;
      const pitch = 0.55 + (l % 2) * 0.28;
      frond.rotation.order = 'YXZ';
      frond.rotation.y = yaw;
      frond.rotation.x = pitch;
      const scale = 0.85 + (idx === 0 ? 0.2 : 0) + (l % 3) * 0.08;
      frond.scale.set(scale, scale, scale);
      frond.castShadow = true;
      crown.add(frond);
    }
    stemGroup.add(crown);
    g.add(stemGroup);
  });

  return g;
}

function buildBallCart(ballTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.24,
    metalness: 0.88,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
  const slingMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });

  // 4 caster wheels + tubular legs
  const legPositions: Array<[number, number]> = [
    [-0.36, -0.36],
    [0.36, -0.36],
    [-0.36, 0.36],
    [0.36, 0.36],
  ];
  for (const [lx, lz] of legPositions) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12), wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(lx, 0.055, lz);
    g.add(wheel);

    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.92, 8), chromeMat);
    leg.position.set(lx, 0.54, lz);
    leg.castShadow = true;
    g.add(leg);
  }

  // Top & bottom square frames
  const barGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.74, 8);
  for (const h of [0.22, 0.98]) {
    for (const s of [-0.36, 0.36]) {
      const b1 = new THREE.Mesh(barGeo, chromeMat);
      b1.rotation.z = Math.PI / 2;
      b1.position.set(0, h, s);
      g.add(b1);

      const b2 = new THREE.Mesh(barGeo, chromeMat);
      b2.rotation.x = Math.PI / 2;
      b2.position.set(s, h, 0);
      g.add(b2);
    }
  }

  // Canvas hammock basket
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.68), slingMat);
  basket.position.y = 0.74;
  basket.castShadow = true;
  basket.receiveShadow = true;
  g.add(basket);

  // Stack of detailed volleyballs inside the cart
  const ballGeo = new THREE.SphereGeometry(0.145, 16, 14);
  const ballMat = new THREE.MeshStandardMaterial({
    map: ballTex,
    roughness: 0.42,
    metalness: 0.04,
  });
  const ballCoords: Array<[number, number, number]> = [
    [-0.16, 0.98, -0.15],
    [0.16, 0.98, -0.14],
    [-0.15, 0.98, 0.16],
    [0.16, 0.98, 0.15],
    [0.0, 1.12, 0.0],
    [-0.14, 1.11, 0.02],
  ];
  ballCoords.forEach(([bx, by, bz], i) => {
    const b = new THREE.Mesh(ballGeo, ballMat);
    b.position.set(bx, by, bz);
    b.rotation.set(i * 1.1, i * 0.7, i * 0.5);
    b.castShadow = true;
    g.add(b);
  });

  return g;
}

function buildMiniFigure(
  jerseyHex: number,
  shortsHex: number,
  skinHex: number,
  seated = false,
): THREE.Group {
  const g = new THREE.Group();
  const jerseyMat = new THREE.MeshStandardMaterial({ color: jerseyHex, roughness: 0.65 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: shortsHex, roughness: 0.78 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.7 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 });

  if (seated) {
    // Lower legs bent forward from bench seat (seat y ~ 0.45)
    for (const sx of [-0.1, 0.1]) {
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.42, 8), skinMat);
      shin.position.set(sx, 0.22, 0.26);
      g.add(shin);

      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.34, 8), shortsMat);
      thigh.rotation.x = Math.PI / 2;
      thigh.position.set(sx, 0.48, 0.12);
      g.add(thigh);
    }
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.46, 10), jerseyMat);
    torso.scale.set(1.05, 1, 0.76);
    torso.position.y = 0.72;
    torso.castShadow = true;
    g.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), skinMat);
    head.position.y = 1.1;
    head.castShadow = true;
    g.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.138, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat,
    );
    hair.position.set(0, 1.12, -0.01);
    g.add(hair);
  } else {
    for (const sx of [-0.1, 0.1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.052, 0.78, 8), shortsMat);
      leg.position.set(sx, 0.39, 0);
      leg.castShadow = true;
      g.add(leg);
    }
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.52, 10), jerseyMat);
    torso.scale.set(1.05, 1, 0.75);
    torso.position.y = 1.04;
    torso.castShadow = true;
    g.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), skinMat);
    head.position.y = 1.44;
    head.castShadow = true;
    g.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.146, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat,
    );
    hair.position.set(0, 1.46, -0.01);
    g.add(hair);

    for (const sx of [-0.24, 0.24]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.44, 8), jerseyMat);
      arm.position.set(sx, 1.02, 0);
      arm.castShadow = true;
      g.add(arm);
    }
  }

  return g;
}

function buildTeamBench(teamColor: number, isBiru: boolean): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.36,
    metalness: 0.75,
  });
  const seatMat = new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.58 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });

  // Bench length 3.6m along Z
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 3.6), seatMat);
  seat.position.y = 0.44;
  seat.castShadow = true;
  seat.receiveShadow = true;
  g.add(seat);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 3.6), seatMat);
  backrest.position.set(-0.26, 0.76, 0);
  backrest.rotation.z = 0.14;
  backrest.castShadow = true;
  g.add(backrest);

  // Legs
  for (const lz of [-1.5, 0, 1.5]) {
    for (const lx of [-0.18, 0.18]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.05), metalMat);
      leg.position.set(lx, 0.22, lz);
      leg.castShadow = true;
      g.add(leg);
    }
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.52, 0.04), metalMat);
    post.position.set(-0.24, 0.68, lz);
    g.add(post);
  }

  // Water bottles beside bench
  const bottleColors = [0x38bdf8, 0xfacc15, 0xf8fafc];
  bottleColors.forEach((c, idx) => {
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.24, 10),
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.35 }),
    );
    bottle.position.set(0.42, 0.12, -0.5 + idx * 0.28);
    g.add(bottle);
  });

  // Folded towel accent
  const towel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.36), trimMat);
  towel.position.set(0.02, 0.495, 1.35);
  g.add(towel);

  // Seated substitute athletes facing the court (+X)
  const sub1 = buildMiniFigure(teamColor, 0x0f172a, 0xe0a97c, true);
  sub1.position.set(0.02, 0, -0.95);
  sub1.rotation.y = Math.PI / 2;
  g.add(sub1);

  const sub2 = buildMiniFigure(teamColor, 0x0f172a, 0xc98a5b, true);
  sub2.position.set(0.02, 0, 0.1);
  sub2.rotation.y = Math.PI / 2;
  g.add(sub2);

  // Standing Coach slightly forward toward the sideline
  const coach = buildMiniFigure(isBiru ? 0x0f172a : 0x334155, 0x1e293b, 0xd89f72, false);
  coach.position.set(0.65, 0, isBiru ? -1.85 : 1.85);
  coach.rotation.y = Math.PI / 2;
  // Clipboard in coach hand
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.32, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 }),
  );
  board.position.set(0.22, 1.02, 0.24);
  board.rotation.x = -0.35;
  coach.add(board);
  g.add(coach);

  return g;
}

function buildScorerTable(): THREE.Group {
  const g = new THREE.Group();
  const drapeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.78 });
  const topMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.74, 2.5), drapeMat);
  body.position.y = 0.37;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 2.52), trimMat);
  stripe.position.set(0.45, 0.62, 0);
  g.add(stripe);

  const top = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 2.58), topMat);
  top.position.y = 0.77;
  top.castShadow = true;
  g.add(top);

  // Laptop / mini control scoreboard on table
  const laptopBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.025, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.3 }),
  );
  laptopBase.position.set(0.1, 0.815, 0);
  g.add(laptopBase);

  const laptopScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.025, 0.26, 0.4),
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    }),
  );
  laptopScreen.position.set(-0.04, 0.94, 0);
  laptopScreen.rotation.z = -0.22;
  g.add(laptopScreen);

  // Two scorers seated behind the table
  for (const sz of [-0.62, 0.62]) {
    const person = buildMiniFigure(0x1e40af, 0x0f172a, 0xd89f72, true);
    person.position.set(-0.68, 0, sz);
    person.rotation.y = Math.PI / 2;
    g.add(person);
  }

  return g;
}

function buildFloodlightTower(): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.34,
    metalness: 0.82,
  });
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.6,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfef08a,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  // Heavy concrete plinth
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.7, 0.55, 8),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 }),
  );
  base.position.y = 0.275;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Tapered mast pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, 11.2, 10), steelMat);
  pole.position.y = 6.1;
  pole.castShadow = true;
  g.add(pole);

  // Top head rack angled downward toward court center (+Z local)
  const head = new THREE.Group();
  head.position.set(0, 11.7, 0.15);
  head.rotation.x = 0.52;

  const rack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 0.18), housingMat);
  head.add(rack);

  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.28, 0.08), lampMat);
      lamp.position.set(-0.78 + c * 0.78, -0.19 + r * 0.38, 0.12);
      head.add(lamp);
    }
  }
  g.add(head);

  return g;
}

function buildABoard(tex: THREE.CanvasTexture, width = 3.6): THREE.Group {
  const g = new THREE.Group();
  const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.05 });
  const backMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });

  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.82, 0.08),
    [backMat, backMat, backMat, backMat, faceMat, faceMat],
  );
  panel.position.y = 0.44;
  panel.rotation.x = -0.14;
  panel.castShadow = true;
  panel.receiveShadow = true;
  g.add(panel);

  const legMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.6 });
  for (const sx of [-width * 0.38, width * 0.38]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.42), legMat);
    base.position.set(sx, 0.03, -0.04);
    g.add(base);
  }
  return g;
}

export function buildGymArenaGroup(maxAnisotropy: number): ArenaDynamicRefs {
  const group = new THREE.Group();
  const totalW = COURT_DIMENSIONS.width + COURT_DIMENSIONS.freeZoneSide * 2;
  const totalL = COURT_DIMENSIONS.length + COURT_DIMENSIONS.freeZoneEnd * 2;

  // 1. Rich Maple Hardwood Surround Deck (replaces blank flat gray plane!)
  const woodTex = makeHardwoodFloorTexture(maxAnisotropy);
  const woodGeo = new THREE.PlaneGeometry(54, 62);
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.68,
    metalness: 0.02,
  });
  const woodFloor = new THREE.Mesh(woodGeo, woodMat);
  woodFloor.rotation.x = -Math.PI / 2;
  woodFloor.position.y = -0.35;
  woodFloor.receiveShadow = true;
  group.add(woodFloor);

  // Subtle dark track perimeter border framing the sports hall floor
  const borderMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });
  const borderFrame = [
    { w: 54, d: 2.2, x: 0, z: -23.5 },
    { w: 54, d: 2.2, x: 0, z: 23.5 },
    { w: 2.2, d: 49, x: -20.5, z: 0 },
    { w: 2.2, d: 49, x: 20.5, z: 0 },
  ];
  for (const b of borderFrame) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.06, b.d), borderMat);
    m.position.set(b.x, -0.32, b.z);
    m.receiveShadow = true;
    group.add(m);
  }

  // Painted indoor safety outline around the free-zone slab
  const courtFrameGeo = new THREE.PlaneGeometry(totalW + 2.8, totalL + 2.8);
  const courtFrameMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.58,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const courtFrame = new THREE.Mesh(courtFrameGeo, courtFrameMat);
  courtFrame.rotation.x = -Math.PI / 2;
  courtFrame.position.y = -0.335;
  courtFrame.receiveShadow = true;
  group.add(courtFrame);

  // Low outer architectural concrete apron curb (keeps 360 camera unobstructed!)
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
  const curbParts = [
    { w: 46, h: 0.85, d: 0.45, x: 0, z: -23.6 },
    { w: 46, h: 0.85, d: 0.45, x: 0, z: 23.6 },
    { w: 0.45, h: 0.85, d: 47.6, x: -20.8, z: 0 },
    { w: 0.45, h: 0.85, d: 47.6, x: 20.8, z: 0 },
  ];
  for (const c of curbParts) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(c.w, c.h, c.d), curbMat);
    mesh.position.set(c.x, c.h / 2 - 0.35, c.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Outer grass lawn ring beyond the arena deck for calm horizon framing
  const grassGeo = new THREE.RingGeometry(28, 92, 48);
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x436828,
    roughness: 0.96,
    metalness: 0.0,
  });
  const grass = new THREE.Mesh(grassGeo, grassMat);
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.44;
  grass.receiveShadow = true;
  group.add(grass);

  // 2. Stepped Spectator Bleachers (Tribun Penonton) on East & West sidelines using InstancedMesh
  const tierCount = 4;
  const standLen = 22.4;
  const tierDepth = 1.15;
  const tierHeight = 0.62;
  const standBaseX = 11.2;

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x8b98a8, roughness: 0.9 });
  const riserMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78 });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.3,
    metalness: 0.82,
  });

  // Pre-compute seat & spectator matrices
  const seatsPerRow = 26;
  const seatTransforms: Array<{ x: number; y: number; z: number; yaw: number; color: number }> = [];
  const spectatorTransforms: Array<{
    x: number;
    y: number;
    z: number;
    yaw: number;
    shirt: number;
    skin: number;
    phase: number;
    side: 'biru' | 'oranye';
  }> = [];

  const shirtPaletteBiru = [0x0284c7, 0x38bdf8, 0x1d4ed8, 0xf8fafc, 0x0f172a];
  const shirtPaletteOranye = [0xea580c, 0xfb923c, 0xfacc15, 0xf8fafc, 0x1e293b];
  const skinPalette = [0xe8b48a, 0xd89f72, 0xf1c27d, 0xc68642];

  for (const sideSign of [-1, 1]) {
    const yaw = sideSign > 0 ? -Math.PI / 2 : Math.PI / 2;
    const standGroup = new THREE.Group();

    for (let t = 0; t < tierCount; t++) {
      const stepH = (t + 1) * tierHeight;
      const stepX = sideSign * (standBaseX + t * tierDepth);
      const stepMesh = new THREE.Mesh(
        new THREE.BoxGeometry(tierDepth + 0.04, stepH, standLen),
        t % 2 === 0 ? concreteMat : riserMat,
      );
      stepMesh.position.set(stepX, stepH / 2 - 0.35, 0);
      stepMesh.castShadow = true;
      stepMesh.receiveShadow = true;
      standGroup.add(stepMesh);

      // Seats along row
      for (let s = 0; s < seatsPerRow; s++) {
        const z = -standLen / 2 + 0.75 + (s / (seatsPerRow - 1)) * (standLen - 1.5);
        // Leave central aisle gap
        if (Math.abs(z) < 0.95) continue;

        const seatColor =
          sideSign < 0
            ? (s + t) % 3 === 0
              ? 0x0284c7
              : (s + t) % 3 === 1
                ? 0xe2e8f0
                : 0x0369a1
            : (s + t) % 3 === 0
              ? 0xea580c
              : (s + t) % 3 === 1
                ? 0xfef3c7
                : 0xc2410c;

        const seatY = stepH - 0.35 + 0.14;
        seatTransforms.push({ x: stepX, y: seatY, z, yaw, color: seatColor });

        // Populate ~42% of seats with cheerful student spectators (deterministic hash)
        const hash = Math.abs(Math.sin(sideSign * 17.3 + t * 31.7 + s * 11.9) * 43758.5453) % 1;
        if (hash < 0.42) {
          const isBlueSide = z > 0 ? true : sideSign < 0 && z > -2;
          const palette = isBlueSide ? shirtPaletteBiru : shirtPaletteOranye;
          spectatorTransforms.push({
            x: stepX - sideSign * 0.06,
            y: seatY + 0.08,
            z,
            yaw,
            shirt: palette[Math.floor(hash * 100) % palette.length],
            skin: skinPalette[Math.floor(hash * 53) % skinPalette.length],
            phase: hash * Math.PI * 2,
            side: isBlueSide ? 'biru' : 'oranye',
          });
        }
      }
    }

    // Back wall safety rail & front low parapet rail
    const backX = sideSign * (standBaseX + (tierCount - 0.5) * tierDepth);
    const backTopY = tierCount * tierHeight - 0.35 + 0.9;
    const backRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, standLen), railMat);
    backRail.position.set(backX, backTopY, 0);
    standGroup.add(backRail);

    for (let p = -10; p <= 10; p += 4) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.92, 6), railMat);
      post.position.set(backX, backTopY - 0.46, p);
      standGroup.add(post);
    }

    // Accent overhang stripe on front edge
    const frontStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.16, standLen + 0.08),
      new THREE.MeshStandardMaterial({
        color: sideSign < 0 ? 0x0284c7 : 0xea580c,
        roughness: 0.45,
      }),
    );
    frontStripe.position.set(sideSign * (standBaseX - tierDepth * 0.5), 0.18, 0);
    standGroup.add(frontStripe);

    group.add(standGroup);
  }

  // Instanced stadium seats (seat base + backrest)
  const seatGeo = new THREE.BoxGeometry(0.42, 0.1, 0.5);
  const seatBackGeo = new THREE.BoxGeometry(0.1, 0.34, 0.48);
  const seatMatInst = new THREE.MeshStandardMaterial({ roughness: 0.52, metalness: 0.06 });
  const seatInst = new THREE.InstancedMesh(seatGeo, seatMatInst, seatTransforms.length);
  const backInst = new THREE.InstancedMesh(seatBackGeo, seatMatInst, seatTransforms.length);
  seatInst.receiveShadow = true;
  seatTransforms.forEach((st, idx) => {
    _dummy.position.set(st.x, st.y, st.z);
    _dummy.rotation.set(0, st.yaw, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    seatInst.setMatrixAt(idx, _dummy.matrix);
    _color.setHex(st.color);
    seatInst.setColorAt(idx, _color);

    const sideSign = st.x > 0 ? 1 : -1;
    _dummy.position.set(st.x + sideSign * 0.18, st.y + 0.18, st.z);
    _dummy.updateMatrix();
    backInst.setMatrixAt(idx, _dummy.matrix);
    backInst.setColorAt(idx, _color);
  });
  seatInst.computeBoundingSphere();
  backInst.computeBoundingSphere();
  group.add(seatInst);
  group.add(backInst);

  // Instanced seated spectators (dynamic cheer bounce!)
  const torsoGeo = new THREE.CylinderGeometry(0.16, 0.14, 0.44, 8);
  const headGeo = new THREE.SphereGeometry(0.125, 10, 8);
  const specTorsoMat = new THREE.MeshStandardMaterial({ roughness: 0.68 });
  const specHeadMat = new THREE.MeshStandardMaterial({ roughness: 0.72 });
  const specTorsos = new THREE.InstancedMesh(torsoGeo, specTorsoMat, spectatorTransforms.length);
  const specHeads = new THREE.InstancedMesh(headGeo, specHeadMat, spectatorTransforms.length);
  specTorsos.frustumCulled = false;
  specHeads.frustumCulled = false;
  spectatorTransforms.forEach((sp, idx) => {
    _color.setHex(sp.shirt);
    specTorsos.setColorAt(idx, _color);
    _color.setHex(sp.skin);
    specHeads.setColorAt(idx, _color);
  });
  group.add(specTorsos);
  group.add(specHeads);

  // 3. Far-End Digital Scoreboard Gantry & Pennants (z = -15.6)
  const gantry = new THREE.Group();
  const gantryMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.78,
  });
  for (const gx of [-4.2, 4.2]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.2, 0.32), gantryMat);
    col.position.set(gx, 2.75, 0);
    col.castShadow = true;
    gantry.add(col);
  }
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.3, 0.36), gantryMat);
  topBeam.position.set(0, 5.85, 0);
  topBeam.castShadow = true;
  gantry.add(topBeam);

  // Scoreboard housing & dynamic canvas
  const scoreCanvas = document.createElement('canvas');
  scoreCanvas.width = 1024;
  scoreCanvas.height = 320;
  drawScoreboardCanvas(scoreCanvas, 0, 0, 'SIAP BERTANDING');
  const scoreTex = new THREE.CanvasTexture(scoreCanvas);
  scoreTex.colorSpace = THREE.SRGBColorSpace;
  scoreTex.anisotropy = maxAnisotropy;

  const boardFrame = new THREE.Mesh(
    new THREE.BoxGeometry(8.1, 2.65, 0.36),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 }),
  );
  boardFrame.position.set(0, 4.42, 0.1);
  boardFrame.castShadow = true;
  gantry.add(boardFrame);

  const boardScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(7.75, 2.42),
    new THREE.MeshBasicMaterial({ map: scoreTex }),
  );
  boardScreen.position.set(0, 4.42, 0.29);
  gantry.add(boardScreen);

  // Flanking decorative swaying pennants
  const pennantConfigs = [
    { x: -6.4, text: 'FAIR PLAY', bg: '#0284C7', stripe: '#FACC15' },
    { x: -8.0, text: 'POR PJOK', bg: '#0F172A', stripe: '#38BDF8' },
    { x: 6.4, text: 'SPORTIF', bg: '#EA580C', stripe: '#FEF08A' },
    { x: 8.0, text: 'JUARA', bg: '#0F172A', stripe: '#FB923C' },
  ];
  const pennants: THREE.Mesh[] = [];
  for (const pc of pennantConfigs) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 5.8, 8), gantryMat);
    pole.position.set(pc.x, 2.55, 0);
    gantry.add(pole);

    const pMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 2.6, 1, 4),
      new THREE.MeshStandardMaterial({
        map: makePennantTexture(pc.text, pc.bg, pc.stripe),
        side: THREE.DoubleSide,
        roughness: 0.72,
      }),
    );
    pMesh.position.set(pc.x, 4.05, 0.12);
    gantry.add(pMesh);
    pennants.push(pMesh);
  }
  gantry.position.set(0, 0, -15.4);
  group.add(gantry);

  // 4. Courtside A-Board Banners framing both ends & edges
  const banner1 = makeBannerTexture('VOLITRACK PJOK', 'ANALISIS TEKNIK & TAKTIK BOLA VOLI', '#0284C7', '#FACC15');
  const banner2 = makeBannerTexture('SPORTIVITAS', 'SERVIS · PASSING · TOS · SMASH · BLOCK', '#EA580C', '#F8FAFC');
  const banner3 = makeBannerTexture('SEMANGAT JUARA', 'PENDIDIKAN JASMANI & OLAHRAGA', '#0F172A', '#38BDF8');

  const endBoardSpecs = [
    { x: -4.2, z: -13.2, yaw: 0, tex: banner1 },
    { x: 0, z: -13.2, yaw: 0, tex: banner3 },
    { x: 4.2, z: -13.2, yaw: 0, tex: banner2 },
    { x: -4.2, z: 13.2, yaw: Math.PI, tex: banner2 },
    { x: 0, z: 13.2, yaw: Math.PI, tex: banner1 },
    { x: 4.2, z: 13.2, yaw: Math.PI, tex: banner3 },
  ];
  for (const bs of endBoardSpecs) {
    const ab = buildABoard(bs.tex, 3.8);
    ab.position.set(bs.x, -0.35, bs.z);
    ab.rotation.y = bs.yaw;
    group.add(ab);
  }

  // 5. Team Benches, Coaches, Scorer's Table & Ball Carts on West Sideline (x = -8.7, flush on hardwood deck y = -0.35)
  const biruBench = buildTeamBench(0x0284c7, true);
  biruBench.position.set(-8.95, -0.35, 5.4);
  group.add(biruBench);

  const oranyeBench = buildTeamBench(0xea580c, false);
  oranyeBench.position.set(-8.95, -0.35, -5.4);
  group.add(oranyeBench);

  const scorerTable = buildScorerTable();
  scorerTable.position.set(-8.95, -0.35, 0);
  group.add(scorerTable);

  // Two wheeled ball carts with authentic swirl volleyballs
  const swirlBallTex = makeVolleyballSwirlTexture();
  const cart1 = buildBallCart(swirlBallTex);
  cart1.position.set(-8.65, -0.35, 9.2);
  group.add(cart1);

  const cart2 = buildBallCart(swirlBallTex);
  cart2.position.set(-8.65, -0.35, -9.2);
  group.add(cart2);

  // 6. Referee Figure standing atop the referee stand (x = +6.3, y = 1.58, z = 0)
  const refPerson = buildMiniFigure(0x0f172a, 0x334155, 0xd89f72, false);
  refPerson.position.set(COURT_DIMENSIONS.halfWidth + 1.8, 1.58, 0);
  refPerson.rotation.y = -Math.PI / 2;
  group.add(refPerson);

  // Two diagonal Line Judges (Hakim Garis) with flags
  const judgePositions: Array<[number, number, number]> = [
    [COURT_DIMENSIONS.halfWidth + 1.55, COURT_DIMENSIONS.halfLength + 1.55, -Math.PI * 0.75],
    [-(COURT_DIMENSIONS.halfWidth + 1.55), -(COURT_DIMENSIONS.halfLength + 1.55), Math.PI * 0.25],
  ];
  judgePositions.forEach(([jx, jz, jyaw]) => {
    const judge = buildMiniFigure(0x1e293b, 0x0f172a, 0xe8b48a, false);
    judge.position.set(jx, 0, jz);
    judge.rotation.y = jyaw;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.55, 6),
      new THREE.MeshStandardMaterial({ color: 0x0f172a }),
    );
    pole.position.set(0.28, 1.0, 0.25);
    pole.rotation.x = Math.PI * 0.35;
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xef4444, side: THREE.DoubleSide }),
    );
    flag.position.set(0.28, 1.15, 0.48);
    judge.add(pole);
    judge.add(flag);
    group.add(judge);
  });

  // 7. Potted Indoor Fan Palms at 4 corners flush on hardwood deck for warm organic contrast
  const palmSpots: Array<[number, number, number]> = [
    [-9.5, -13.5, 1],
    [9.5, -13.5, 2],
    [-9.5, 13.5, 3],
    [9.5, 13.5, 4],
  ];
  for (const [px, pz, seed] of palmSpots) {
    const palm = buildPlanterPalm(seed);
    palm.position.set(px, -0.35, pz);
    group.add(palm);
  }

  // 8. 4 Corner Stadium Floodlight Masts outside bleachers
  const lightCorners: Array<[number, number]> = [
    [-17.4, -17.4],
    [17.4, -17.4],
    [-17.4, 17.4],
    [17.4, 17.4],
  ];
  for (const [lx, lz] of lightCorners) {
    const tower = buildFloodlightTower();
    tower.position.set(lx, -0.35, lz);
    tower.lookAt(0, 0, 0);
    group.add(tower);
  }

  // Initial pose for instanced spectators
  const updateAmbient = (elapsed: number, cheerEnergy: number, pointSide: 'biru' | 'oranye' | null) => {
    for (let i = 0; i < spectatorTransforms.length; i++) {
      const sp = spectatorTransforms[i];
      const matchesPoint = pointSide && sp.side === pointSide;
      const bounceAmp = matchesPoint ? 0.14 : 0.02 + cheerEnergy * 0.05;
      const bob = Math.abs(Math.sin(elapsed * (matchesPoint ? 7.5 : 2.6) + sp.phase)) * bounceAmp;

      _dummy.position.set(sp.x, sp.y + 0.24 + bob, sp.z);
      _dummy.rotation.set(0, sp.yaw, Math.sin(elapsed * 1.8 + sp.phase) * 0.05);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      specTorsos.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(sp.x, sp.y + 0.59 + bob, sp.z);
      _dummy.updateMatrix();
      specHeads.setMatrixAt(i, _dummy.matrix);
    }
    specTorsos.instanceMatrix.needsUpdate = true;
    specHeads.instanceMatrix.needsUpdate = true;

    // Gentle sway on scoreboard pennants
    for (let i = 0; i < pennants.length; i++) {
      pennants[i].rotation.x = Math.sin(elapsed * 1.7 + i * 1.1) * 0.055;
    }

    // Subtle referee gesture
    refPerson.rotation.y = -Math.PI / 2 + Math.sin(elapsed * 0.8) * 0.12;
  };

  updateAmbient(0, 0, null);

  let lastScoreKey = '';
  const updateScoreboard = (biru: number, oranye: number, phaseLabel: string) => {
    const key = `${biru}-${oranye}-${phaseLabel}`;
    if (key === lastScoreKey) return;
    lastScoreKey = key;
    drawScoreboardCanvas(scoreCanvas, biru, oranye, phaseLabel);
    scoreTex.needsUpdate = true;
  };

  return { group, updateScoreboard, updateAmbient };
}

export function createSwirlVolleyballTexture(): THREE.CanvasTexture {
  return makeVolleyballSwirlTexture();
}
