import * as THREE from 'three';
import {
  PITCH_SPECS,
  type SoccerPitchSize,
  type SoccerWorldDims,
} from './soccerData';

export interface SoccerArenaDynamicRefs {
  group: THREE.Group;
  dims: SoccerWorldDims;
  updateScoreboard: (biru: number, oranye: number, phaseLabel: string) => void;
  updateAmbient: (
    elapsed: number,
    cheerEnergy: number,
    goalSide: 'biru' | 'oranye' | null,
    netRipple: number,
  ) => void;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export function makeClassicSoccerBallTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, w, h);

  // Subtle hex panel seams across full equirectangular wrap
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 2.5;
  for (let y = 0; y <= h; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let x = 0; x <= w; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, h);
    ctx.stroke();
  }

  // Crisp classic Telstar/FIFA black pentagon patches
  const drawPent = (cx: number, cy: number, r: number, rot = -Math.PI / 2) => {
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = rot + (i * Math.PI * 2) / 5;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r * 0.92;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Subtle metallic seam ring
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  };

  // Top & bottom polar pentagons (stretched slightly for equirectangular)
  drawPent(w * 0.16, 18, 22);
  drawPent(w * 0.5, 18, 22);
  drawPent(w * 0.84, 18, 22);
  drawPent(w * 0.16, h - 18, 22, Math.PI / 2);
  drawPent(w * 0.5, h - 18, 22, Math.PI / 2);
  drawPent(w * 0.84, h - 18, 22, Math.PI / 2);

  // Mid-upper & mid-lower bands
  for (let i = 0; i < 5; i++) {
    const x1 = ((i + 0.5) / 5) * w;
    drawPent(x1, h * 0.36, 26, -Math.PI / 2);
    const x2 = ((i + 0.0) / 5) * w;
    drawPent(x2, h * 0.66, 26, Math.PI / 2);
    if (i === 0) drawPent(w, h * 0.66, 26, Math.PI / 2);
  }

  // Subtle gold championship accent ring dots
  ctx.fillStyle = '#EAB308';
  for (let i = 0; i < 5; i++) {
    const x = ((i + 0.5) / 5) * w;
    ctx.beginPath();
    ctx.arc(x, h * 0.5, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeSoccerPitchTexture(
  maxAnisotropy: number,
  dims: SoccerWorldDims,
): THREE.CanvasTexture {
  const w = 2048;
  const h = 1320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const {
    length,
    halfLength,
    width,
    halfWidth,
    penaltyDepth,
    penaltyWidth,
    goalBoxDepth,
    goalBoxWidth,
    penaltySpotDist,
    centerRadius,
    cornerRadius,
  } = dims;
  const marginX = 1.8;
  const marginZ = 1.8;
  const totalL = length + marginX * 2;
  const totalW = width + marginZ * 2;

  const toX = (mx: number) => ((mx + totalL / 2) / totalL) * w;
  const toY = (mz: number) => ((mz + totalW / 2) / totalW) * h;
  const pxX = (m: number) => (m / totalL) * w;
  const pxY = (m: number) => (m / totalW) * h;

  // Base rich turf green apron
  ctx.fillStyle = '#255D37';
  ctx.fillRect(0, 0, w, h);

  // Checkered & vertical mowed lawn stripes inside playing pitch
  const pLeft = toX(-halfLength);
  const pRight = toX(halfLength);
  const pTop = toY(-halfWidth);
  const pBot = toY(halfWidth);
  const stripes = 14;
  const sw = (pRight - pLeft) / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2E7D47' : '#358F52';
    ctx.fillRect(pLeft + i * sw, pTop, sw + 1, pBot - pTop);
  }
  // Subtle horizontal mower bands for pro broadcast stadium look
  const hBands = 6;
  const bh = (pBot - pTop) / hBands;
  for (let j = 0; j < hBands; j++) {
    ctx.fillStyle = j % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(10,36,18,0.045)';
    ctx.fillRect(pLeft, pTop + j * bh, pRight - pLeft, bh);
  }

  // Fine grass blade micro-grain
  for (let i = 0; i < 2400; i++) {
    const gx = Math.random() * w;
    const gy = Math.random() * h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(15,40,20,0.045)';
    ctx.fillRect(gx, gy, 3 + Math.random() * 5, 1.5);
  }

  // Crisp chalk-white FIFA pitch lines
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.96)';
  ctx.lineWidth = 7;

  // Outer touchlines & goal lines
  ctx.strokeRect(pLeft, pTop, pRight - pLeft, pBot - pTop);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(toX(0), pTop);
  ctx.lineTo(toX(0), pBot);
  ctx.stroke();

  // Center circle & spot
  ctx.beginPath();
  ctx.ellipse(toX(0), toY(0), pxX(centerRadius), pxY(centerRadius), 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(toX(0), toY(0), 10, 0, Math.PI * 2);
  ctx.fill();

  // Both Penalty boxes, 6-yard boxes, penalty spots & penalty arcs
  for (const side of [-1, 1]) {
    const glX = side * halfLength;
    const boxLeft = side < 0 ? toX(glX) : toX(glX - penaltyDepth);
    const boxTop = toY(-penaltyWidth / 2);
    ctx.strokeRect(boxLeft, boxTop, pxX(penaltyDepth), pxY(penaltyWidth));

    const gLeft = side < 0 ? toX(glX) : toX(glX - goalBoxDepth);
    const gTop = toY(-goalBoxWidth / 2);
    ctx.strokeRect(gLeft, gTop, pxX(goalBoxDepth), pxY(goalBoxWidth));

    const spotX = toX(glX - side * penaltySpotDist);
    ctx.beginPath();
    ctx.arc(spotX, toY(0), 8, 0, Math.PI * 2);
    ctx.fill();

    // Penalty arc (D-shape outside box)
    const arcR = pxX(2.8);
    ctx.beginPath();
    if (side < 0) {
      ctx.arc(spotX, toY(0), arcR, -0.92, 0.92);
    } else {
      ctx.arc(spotX, toY(0), arcR, Math.PI - 0.92, Math.PI + 0.92);
    }
    ctx.stroke();
  }

  // 4 Corner arcs
  const cR = Math.max(22, pxX(cornerRadius * 1.1));
  ctx.beginPath();
  ctx.arc(pLeft, pTop, cR, 0, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pRight, pTop, cR, Math.PI / 2, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pRight, pBot, cR, Math.PI, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pLeft, pBot, cR, Math.PI * 1.5, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeGoalNetTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.lineWidth = 7;
  const step = 32;
  for (let i = -size; i <= size * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, size);
    ctx.lineTo(i + size, 0);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 3);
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
  ctx.fillRect(0, 0, 512, 7);
  ctx.fillRect(0, 121, 512, 7);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 40px "Outfit", sans-serif';
  ctx.fillText(text, 256, 52);

  ctx.fillStyle = '#FEF08A';
  ctx.font = '600 20px "Outfit", sans-serif';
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
  ctx.fillRect(0, 0, 160, 30);
  ctx.fillRect(0, 322, 160, 18);
  ctx.fillRect(14, 0, 8, 384);
  ctx.fillRect(138, 0, 8, 384);

  // Small classic soccer ball emblem
  ctx.save();
  ctx.translate(80, 108);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
    const px = Math.cos(a) * 14;
    const py = Math.sin(a) * 14;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 28px "Outfit", sans-serif';
  title.split(' ').forEach((word, i) => {
    ctx.fillText(word, 80, 206 + i * 38);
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

  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.fillStyle = '#1E293B';
  ctx.fillRect(22, 22, w - 44, 62);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FACC15';
  ctx.font = 'bold 28px "Outfit", sans-serif';
  ctx.fillText('KKG PJOK KEC. SUKOMORO · STADION SEPAK BOLA', w / 2, 54);

  // Biru box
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

  // Oranye box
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

  // Center status panel
  ctx.fillStyle = '#0F172A';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(302, 104, w - 604, 178, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 24px "Outfit", sans-serif';
  ctx.fillText('BABAK 1', w / 2, 142);

  ctx.fillStyle = '#34D399';
  ctx.font = 'bold 40px "Outfit", sans-serif';
  ctx.fillText('VS', w / 2, 194);

  ctx.fillStyle = '#FDE047';
  ctx.font = 'bold 22px "Outfit", sans-serif';
  ctx.fillText((phaseLabel || 'SIAP BERTANDING').slice(0, 18), w / 2, 248);
}

export function buildSoccerSkyDome(): THREE.Mesh {
  const skyGeo = new THREE.SphereGeometry(125, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x285a94) },
      midColor: { value: new THREE.Color(0x6da1cc) },
      horizonColor: { value: new THREE.Color(0xc4d5de) },
      groundColor: { value: new THREE.Color(0x4b6e52) },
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
          float t1 = smoothstep(0.0, 0.25, h);
          float t2 = smoothstep(0.22, 0.85, h);
          col = mix(horizonColor, midColor, t1);
          col = mix(col, topColor, t2);
        } else {
          col = mix(horizonColor, groundColor, smoothstep(0.0, -0.22, h));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(skyGeo, skyMat);
}

function buildProGoal(
  side: -1 | 1,
  netTex: THREE.CanvasTexture,
  dims: SoccerWorldDims,
): { group: THREE.Group; backNet: THREE.Mesh } {
  const { halfLength, goalWidth, goalHeight, goalDepth } = dims;
  const g = new THREE.Group();

  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.28,
    metalness: 0.22,
  });
  const stanchionMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.72,
  });

  const postGeo = new THREE.CylinderGeometry(0.09, 0.09, goalHeight, 14);
  const barGeo = new THREE.CylinderGeometry(0.09, 0.09, goalWidth, 14);
  barGeo.rotateX(Math.PI / 2);

  // Main front white uprights & crossbar
  const pLeft = new THREE.Mesh(postGeo, postMat);
  pLeft.position.set(0, goalHeight / 2, -goalWidth / 2);
  pLeft.castShadow = true;
  const pRight = new THREE.Mesh(postGeo, postMat);
  pRight.position.set(0, goalHeight / 2, goalWidth / 2);
  pRight.castShadow = true;
  const crossbar = new THREE.Mesh(barGeo, postMat);
  crossbar.position.set(0, goalHeight, 0);
  crossbar.castShadow = true;
  g.add(pLeft, pRight, crossbar);

  // Corner joint elbows
  const elbowGeo = new THREE.SphereGeometry(0.095, 10, 10);
  for (const sz of [-1, 1]) {
    const elbow = new THREE.Mesh(elbowGeo, postMat);
    elbow.position.set(0, goalHeight, sz * (goalWidth / 2));
    g.add(elbow);
  }

  // Rear structural frame (angled stanchions & base bar)
  const topDepth = goalDepth * 0.65;
  const diagLen = Math.hypot(goalHeight, goalDepth - topDepth);
  const diagGeo = new THREE.CylinderGeometry(0.045, 0.045, diagLen, 8);
  const topBarGeo = new THREE.CylinderGeometry(0.045, 0.045, topDepth, 8);
  topBarGeo.rotateZ(Math.PI / 2);
  const baseSideGeo = new THREE.CylinderGeometry(0.045, 0.045, goalDepth, 8);
  baseSideGeo.rotateZ(Math.PI / 2);
  const backBottomGeo = new THREE.CylinderGeometry(0.048, 0.048, goalWidth, 10);
  backBottomGeo.rotateX(Math.PI / 2);

  for (const sz of [-1, 1]) {
    const zPos = sz * (goalWidth / 2);
    const tSide = new THREE.Mesh(topBarGeo, stanchionMat);
    tSide.position.set((side * topDepth) / 2, goalHeight, zPos);
    const bSide = new THREE.Mesh(baseSideGeo, stanchionMat);
    bSide.position.set((side * goalDepth) / 2, 0.05, zPos);

    const diag = new THREE.Mesh(diagGeo, stanchionMat);
    diag.position.set(side * (topDepth + (goalDepth - topDepth) / 2), goalHeight / 2, zPos);
    diag.rotation.z = side * Math.atan2(goalDepth - topDepth, goalHeight);
    g.add(tSide, bSide, diag);
  }
  const backBottom = new THREE.Mesh(backBottomGeo, stanchionMat);
  backBottom.position.set(side * goalDepth, 0.05, 0);
  g.add(backBottom);

  // Alpha-mapped diamond netting
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    alphaTest: 0.14,
    side: THREE.DoubleSide,
    roughness: 0.85,
    metalness: 0.0,
  });

  const backNet = new THREE.Mesh(new THREE.PlaneGeometry(goalWidth, goalHeight, 10, 6), netMat);
  backNet.rotation.y = Math.PI / 2;
  backNet.position.set(side * (goalDepth * 0.88), goalHeight / 2, 0);
  backNet.rotation.z = -side * 0.25;
  g.add(backNet);

  const topNet = new THREE.Mesh(new THREE.PlaneGeometry(topDepth, goalWidth, 4, 8), netMat);
  topNet.rotation.x = -Math.PI / 2;
  topNet.position.set((side * topDepth) / 2, goalHeight, 0);
  g.add(topNet);

  for (const sz of [-1, 1]) {
    const sNet = new THREE.Mesh(new THREE.PlaneGeometry(goalDepth, goalHeight, 4, 4), netMat);
    sNet.position.set((side * goalDepth) / 2, goalHeight / 2, sz * (goalWidth / 2));
    g.add(sNet);
  }

  g.position.set(side * halfLength, 0, 0);
  return { group: g, backNet };
}

function buildCornerFlag(): { group: THREE.Group; cloth: THREE.Mesh } {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.036, 1.48, 8),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.38 }),
  );
  pole.position.y = 0.74;
  pole.castShadow = true;
  g.add(pole);

  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.36, 4, 1),
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
      roughness: 0.68,
    }),
  );
  cloth.position.set(0.28, 1.28, 0);
  g.add(cloth);
  return { group: g, cloth };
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

function buildDugout(teamColor: number, isBiru: boolean): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.34,
    metalness: 0.78,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    transparent: true,
    opacity: 0.28,
    roughness: 0.2,
    side: THREE.DoubleSide,
  });
  const seatMat = new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.55 });

  // Covered dugout shelter frame (facing -Z toward pitch)
  const w = 4.8;
  const bench = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.56), seatMat);
  bench.position.set(0, 0.46, 0.35);
  bench.castShadow = true;
  g.add(bench);

  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(w, 1.85, 0.06), glassMat);
  backPanel.position.set(0, 0.95, 0.92);
  g.add(backPanel);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.08, 1.45), metalMat);
  roof.position.set(0, 1.98, 0.28);
  roof.rotation.x = 0.08;
  roof.castShadow = true;
  g.add(roof);

  for (const px of [-w / 2, 0, w / 2]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.98, 0.08), metalMat);
    post.position.set(px, 0.99, 0.9);
    post.castShadow = true;
    g.add(post);
  }

  // Colored fascia stripe along front roof edge
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.22, 0.14, 0.08),
    new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.42 }),
  );
  stripe.position.set(0, 1.92, -0.44);
  g.add(stripe);

  // Seated subs
  const sub1 = buildMiniFigure(teamColor, 0x0f172a, 0xe0a97c, true);
  sub1.position.set(-1.35, 0, 0.28);
  sub1.rotation.y = Math.PI;
  const sub2 = buildMiniFigure(teamColor, 0x0f172a, 0xc98a5b, true);
  sub2.position.set(0, 0, 0.28);
  sub2.rotation.y = Math.PI;
  const sub3 = buildMiniFigure(teamColor, 0x0f172a, 0xf1c27d, true);
  sub3.position.set(1.35, 0, 0.28);
  sub3.rotation.y = Math.PI;
  g.add(sub1, sub2, sub3);

  // Standing Coach holding clipboard
  const coach = buildMiniFigure(isBiru ? 0x0f172a : 0x334155, 0x1e293b, 0xd89f72, false);
  coach.position.set(isBiru ? 2.95 : -2.95, 0, -0.2);
  coach.rotation.y = Math.PI;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.32, 0.025),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.65 }),
  );
  board.position.set(0.22, 1.02, 0.24);
  coach.add(board);
  g.add(coach);

  return g;
}

function buildFloodlightTower(): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.32,
    metalness: 0.85,
  });
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.6,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfef08a,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.8, 0.65, 8),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 }),
  );
  base.position.y = 0.325;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.26, 13.8, 10), steelMat);
  pole.position.y = 7.45;
  pole.castShadow = true;
  g.add(pole);

  const head = new THREE.Group();
  head.position.set(0, 14.4, 0.18);
  head.rotation.x = 0.5;
  const rack = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.05, 0.22), housingMat);
  head.add(rack);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.34, 0.08), lampMat);
      lamp.position.set(-1.05 + c * 0.7, -0.22 + r * 0.44, 0.14);
      head.add(lamp);
    }
  }
  g.add(head);
  return g;
}

function buildStadiumTree(seed: number): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.94 });
  const greens = [0x1e5631, 0x2a6f3f, 0x357f4b, 0x184728];

  const h = 2.6 + (seed % 3) * 0.55;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, h, 8), trunkMat);
  trunk.position.y = h / 2;
  trunk.castShadow = true;
  g.add(trunk);

  for (let i = 0; i < 4; i++) {
    const r = (i === 0 ? 1.55 : 1.15) + ((seed + i) % 2) * 0.2;
    const crown = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 1),
      new THREE.MeshStandardMaterial({
        color: greens[(seed + i) % greens.length],
        roughness: 0.85,
      }),
    );
    crown.position.set(
      i === 0 ? 0 : Math.cos(i * 2.1 + seed) * 0.85,
      h + (i === 0 ? 1.05 : 0.45 + (i % 2) * 0.35),
      i === 0 ? 0 : Math.sin(i * 2.1 + seed) * 0.85,
    );
    crown.castShadow = true;
    g.add(crown);
  }
  return g;
}

function buildABoard(tex: THREE.CanvasTexture, width = 4.6): THREE.Group {
  const g = new THREE.Group();
  const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.46, metalness: 0.05 });
  const backMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });
  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.86, 0.09),
    [backMat, backMat, backMat, backMat, faceMat, faceMat],
  );
  panel.position.y = 0.46;
  panel.rotation.x = -0.12;
  panel.castShadow = true;
  panel.receiveShadow = true;
  g.add(panel);

  const legMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.65 });
  for (const sx of [-width * 0.38, width * 0.38]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.46), legMat);
    base.position.set(sx, 0.03, -0.05);
    g.add(base);
  }
  return g;
}

export function buildSoccerArenaGroup(
  maxAnisotropy: number,
  pitchSize: SoccerPitchSize = 'standar',
): SoccerArenaDynamicRefs {
  const spec = PITCH_SPECS[pitchSize];
  const dims = spec.world;
  const group = new THREE.Group();
  const { length, halfLength, width, halfWidth } = dims;

  // 1. Extended outer stadium grass ground extending cleanly into horizon fog
  const outerGrass = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 220),
    new THREE.MeshStandardMaterial({ color: 0x38613d, roughness: 0.98 }),
  );
  outerGrass.rotation.x = -Math.PI / 2;
  outerGrass.position.y = -0.14;
  outerGrass.receiveShadow = true;
  group.add(outerGrass);

  // 2. Classic terracotta athletic running track apron framing the pitch
  const trackMat = new THREE.MeshStandardMaterial({
    color: 0x9b4f3a,
    roughness: 0.88,
    metalness: 0.02,
  });
  const trackSlab = new THREE.Mesh(new THREE.BoxGeometry(length + 9.2, 0.14, width + 9.2), trackMat);
  trackSlab.position.y = -0.08;
  trackSlab.receiveShadow = true;
  group.add(trackSlab);

  // White athletic track lanes trim
  const laneTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const laneBorder = new THREE.Mesh(new THREE.RingGeometry(24, 24.18, 4), laneTrimMat);
  laneBorder.visible = false;
  group.add(laneBorder);

  // Low perimeter concrete curb around the running track
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 });
  for (const sz of [-1, 1]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(length + 9.6, 0.24, 0.35), curbMat);
    curb.position.set(0, -0.02, sz * (width / 2 + 4.7));
    curb.receiveShadow = true;
    group.add(curb);
  }
  for (const sx of [-1, 1]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.24, width + 9.6), curbMat);
    curb.position.set(sx * (length / 2 + 4.7), -0.02, 0);
    curb.receiveShadow = true;
    group.add(curb);
  }

  // 3. Detailed mowed FIFA Pitch Surface (flush above track with crisp anisotropy)
  const pitchTex = makeSoccerPitchTexture(maxAnisotropy, dims);
  const pitchMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(length + 3.6, width + 3.6),
    new THREE.MeshStandardMaterial({
      map: pitchTex,
      roughness: 0.9,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  pitchMesh.rotation.x = -Math.PI / 2;
  pitchMesh.position.y = 0.002;
  pitchMesh.receiveShadow = true;
  group.add(pitchMesh);

  // 4. Two Pro Goals with diamond netting (ripples on goal!)
  const netTex = makeGoalNetTexture(maxAnisotropy);
  const leftGoal = buildProGoal(-1, netTex, dims);
  const rightGoal = buildProGoal(1, netTex, dims);
  group.add(leftGoal.group, rightGoal.group);

  // 5. Four Corner Flags
  const flags: THREE.Mesh[] = [];
  const cornerSpots: Array<[number, number]> = [
    [-halfLength, -halfWidth],
    [halfLength, -halfWidth],
    [halfLength, halfWidth],
    [-halfLength, halfWidth],
  ];
  for (const [cx, cz] of cornerSpots) {
    const cf = buildCornerFlag();
    cf.group.position.set(cx, 0, cz);
    group.add(cf.group);
    flags.push(cf.cloth);
  }

  // 6. Stepped Spectator Bleachers (Tribun Penonton) on North & South sidelines
  const tierCount = 4;
  const standLen = 30;
  const tierDepth = 1.25;
  const tierHeight = 0.66;
  const standBaseZ = halfWidth + 5.6;

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x8b98a8, roughness: 0.9 });
  const riserMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.3,
    metalness: 0.82,
  });

  const seatsPerRow = 32;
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

  // Put full 4-tier grandstands on FAR side (-Z) and slightly lower 2-tier stand on NEAR side (+Z)
  // so the default 3D broadcast camera NEVER gets obstructed!
  for (const sideSign of [-1, 1]) {
    const tiers = sideSign < 0 ? tierCount : 2;
    const yaw = sideSign < 0 ? 0 : Math.PI;
    const standGroup = new THREE.Group();

    for (let t = 0; t < tiers; t++) {
      const stepH = (t + 1) * tierHeight;
      const stepZ = sideSign * (standBaseZ + t * tierDepth);
      const stepMesh = new THREE.Mesh(
        new THREE.BoxGeometry(standLen, stepH, tierDepth + 0.05),
        t % 2 === 0 ? concreteMat : riserMat,
      );
      stepMesh.position.set(0, stepH / 2 - 0.14, stepZ);
      stepMesh.castShadow = true;
      stepMesh.receiveShadow = true;
      standGroup.add(stepMesh);

      for (let s = 0; s < seatsPerRow; s++) {
        const x = -standLen / 2 + 1.0 + (s / (seatsPerRow - 1)) * (standLen - 2.0);
        if (Math.abs(x) < 1.05) continue;

        const seatColor =
          x < 0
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

        const seatY = stepH - 0.14 + 0.14;
        seatTransforms.push({ x, y: seatY, z: stepZ, yaw, color: seatColor });

        const hash = Math.abs(Math.sin(sideSign * 19.3 + t * 29.7 + s * 13.1) * 43758.5453) % 1;
        if (hash < (sideSign < 0 ? 0.48 : 0.34)) {
          const isBlueSide = x < 0;
          const palette = isBlueSide ? shirtPaletteBiru : shirtPaletteOranye;
          spectatorTransforms.push({
            x,
            y: seatY + 0.08,
            z: stepZ - sideSign * 0.06,
            yaw,
            shirt: palette[Math.floor(hash * 100) % palette.length],
            skin: skinPalette[Math.floor(hash * 53) % skinPalette.length],
            phase: hash * Math.PI * 2,
            side: isBlueSide ? 'biru' : 'oranye',
          });
        }
      }
    }

    // Back canopy overhang on far grandstand (-Z)
    if (sideSign < 0) {
      const backZ = sideSign * (standBaseZ + (tiers - 0.5) * tierDepth);
      const backTopY = tiers * tierHeight - 0.14;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(standLen, 0.08, 0.08), railMat);
      rail.position.set(0, backTopY + 0.9, backZ);
      standGroup.add(rail);
      for (let px = -14; px <= 14; px += 7) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.3, 0.14), railMat);
        post.position.set(px, backTopY + 1.5, backZ);
        standGroup.add(post);
      }
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(standLen + 0.8, 0.14, 4.8),
        new THREE.MeshStandardMaterial({ color: 0x131a4d, roughness: 0.55, metalness: 0.3 }),
      );
      canopy.position.set(0, backTopY + 3.1, backZ + 2.0);
      canopy.rotation.x = 0.08;
      canopy.castShadow = true;
      standGroup.add(canopy);
      const goldTrim = new THREE.Mesh(
        new THREE.BoxGeometry(standLen + 0.82, 0.16, 0.14),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42 }),
      );
      goldTrim.position.set(0, backTopY + 2.9, backZ + 4.35);
      standGroup.add(goldTrim);
    }

    group.add(standGroup);
  }

  // Instanced stadium seats
  const seatGeo = new THREE.BoxGeometry(0.55, 0.1, 0.44);
  const seatBackGeo = new THREE.BoxGeometry(0.52, 0.34, 0.1);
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

    const sideSign = st.z > 0 ? 1 : -1;
    _dummy.position.set(st.x, st.y + 0.18, st.z + sideSign * 0.18);
    _dummy.updateMatrix();
    backInst.setMatrixAt(idx, _dummy.matrix);
    backInst.setColorAt(idx, _color);
  });
  seatInst.computeBoundingSphere();
  backInst.computeBoundingSphere();
  group.add(seatInst, backInst);

  // Instanced cheering spectators
  const torsoGeo = new THREE.CylinderGeometry(0.16, 0.14, 0.46, 8);
  const headGeo = new THREE.SphereGeometry(0.13, 10, 8);
  const specTorsos = new THREE.InstancedMesh(
    torsoGeo,
    new THREE.MeshStandardMaterial({ roughness: 0.68 }),
    spectatorTransforms.length,
  );
  const specHeads = new THREE.InstancedMesh(
    headGeo,
    new THREE.MeshStandardMaterial({ roughness: 0.72 }),
    spectatorTransforms.length,
  );
  specTorsos.frustumCulled = false;
  specHeads.frustumCulled = false;
  spectatorTransforms.forEach((sp, idx) => {
    _color.setHex(sp.shirt);
    specTorsos.setColorAt(idx, _color);
    _color.setHex(sp.skin);
    specHeads.setColorAt(idx, _color);
  });
  group.add(specTorsos, specHeads);

  // 7. Far-Side Digital Scoreboard Gantry & Swaying Pennants (behind North grandstand)
  const gantry = new THREE.Group();
  const gantryMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.78,
  });
  for (const gx of [-4.6, 4.6]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.36, 7.6, 0.36), gantryMat);
    col.position.set(gx, 3.8, 0);
    col.castShadow = true;
    gantry.add(col);
  }
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.34, 0.4), gantryMat);
  topBeam.position.set(0, 7.6, 0);
  gantry.add(topBeam);

  const scoreCanvas = document.createElement('canvas');
  scoreCanvas.width = 1024;
  scoreCanvas.height = 320;
  drawScoreboardCanvas(scoreCanvas, 0, 0, 'SIAP BERTANDING');
  const scoreTex = new THREE.CanvasTexture(scoreCanvas);
  scoreTex.colorSpace = THREE.SRGBColorSpace;
  scoreTex.anisotropy = maxAnisotropy;

  const boardFrame = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 2.85, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 }),
  );
  boardFrame.position.set(0, 6.2, 0.12);
  boardFrame.castShadow = true;
  gantry.add(boardFrame);

  const boardScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(8.4, 2.6),
    new THREE.MeshBasicMaterial({ map: scoreTex }),
  );
  boardScreen.position.set(0, 6.2, 0.34);
  gantry.add(boardScreen);

  const pennantConfigs = [
    { x: -7.8, text: 'FAIR PLAY', bg: '#0284C7', stripe: '#FACC15' },
    { x: -9.8, text: 'KKG PJOK', bg: '#131A4D', stripe: '#10B981' },
    { x: 7.8, text: 'SPORTIF', bg: '#EA580C', stripe: '#FEF08A' },
    { x: 9.8, text: 'JUARA', bg: '#131A4D', stripe: '#FACC15' },
  ];
  const pennants: THREE.Mesh[] = [];
  for (const pc of pennantConfigs) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 7.4, 8), gantryMat);
    pole.position.set(pc.x, 3.7, 0);
    gantry.add(pole);

    const pMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2, 2.8, 1, 4),
      new THREE.MeshStandardMaterial({
        map: makePennantTexture(pc.text, pc.bg, pc.stripe),
        side: THREE.DoubleSide,
        roughness: 0.72,
      }),
    );
    pMesh.position.set(pc.x, 5.4, 0.14);
    gantry.add(pMesh);
    pennants.push(pMesh);
  }
  gantry.position.set(0, 0, -(halfWidth + 11.4));
  group.add(gantry);

  // 8. Sideline A-Board Advertising Panels (KKG PJOK Kec. Sukomoro Identity)
  const b1 = makeBannerTexture('KKG PJOK SUKOMORO', 'PEMBELAJARAN SEPAK BOLA INTERAKTIF', '#131A4D', '#FACC15');
  const b2 = makeBannerTexture('FAIR PLAY & SPORTIF', 'PASSING · KONTROL · SHOOTING · SUNDULAN', '#065F46', '#F8FAFC');
  const b3 = makeBannerTexture('SEMANGAT JUARA', 'KURIKULUM MERDEKA · SD & SMP', '#EA580C', '#FEF08A');

  const boardSpots: Array<{ x: number; z: number; yaw: number; tex: THREE.CanvasTexture }> = [
    { x: -10.5, z: -(halfWidth + 2.35), yaw: 0, tex: b1 },
    { x: -5.25, z: -(halfWidth + 2.35), yaw: 0, tex: b2 },
    { x: 0, z: -(halfWidth + 2.35), yaw: 0, tex: b1 },
    { x: 5.25, z: -(halfWidth + 2.35), yaw: 0, tex: b3 },
    { x: 10.5, z: -(halfWidth + 2.35), yaw: 0, tex: b2 },
    { x: -halfLength - 2.35, z: -6.2, yaw: Math.PI / 2, tex: b1 },
    { x: -halfLength - 2.35, z: 6.2, yaw: Math.PI / 2, tex: b3 },
    { x: halfLength + 2.35, z: -6.2, yaw: -Math.PI / 2, tex: b2 },
    { x: halfLength + 2.35, z: 6.2, yaw: -Math.PI / 2, tex: b1 },
  ];
  for (const bs of boardSpots) {
    const ab = buildABoard(bs.tex, 4.7);
    ab.position.set(bs.x, 0, bs.z);
    ab.rotation.y = bs.yaw;
    group.add(ab);
  }

  // 9. Covered Team Dugouts & Coaches on Far Sideline (facing pitch)
  const dugoutBiru = buildDugout(0x0284c7, true);
  dugoutBiru.position.set(-7.6, 0, halfWidth + 3.2);
  dugoutBiru.rotation.y = Math.PI;
  group.add(dugoutBiru);

  const dugoutOranye = buildDugout(0xea580c, false);
  dugoutOranye.position.set(7.6, 0, halfWidth + 3.2);
  dugoutOranye.rotation.y = Math.PI;
  group.add(dugoutOranye);

  // Orange training cones beside center technical zone
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
  for (let i = 0; i < 4; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 12), coneMat);
    cone.position.set(-1.5 + i * 1.0, 0.17, halfWidth + 2.35);
    cone.castShadow = true;
    group.add(cone);
  }

  // 10. 4 Corner Stadium Floodlight Masts
  const lightSpots: Array<[number, number]> = [
    [-halfLength - 6.8, -halfWidth - 9.2],
    [halfLength + 6.8, -halfWidth - 9.2],
    [-halfLength - 6.8, halfWidth + 8.8],
    [halfLength + 6.8, halfWidth + 8.8],
  ];
  for (const [lx, lz] of lightSpots) {
    const tower = buildFloodlightTower();
    tower.position.set(lx, 0, lz);
    tower.lookAt(0, 0, 0);
    group.add(tower);
  }

  // 11. Lush Perimeter Trees surrounding the outdoor school stadium complex
  const treeCoords: Array<[number, number, number]> = [
    [-26, -24, 1],
    [-19, -26, 2],
    [-12, -28, 3],
    [12, -28, 4],
    [19, -26, 5],
    [26, -24, 6],
    [-27, -14, 7],
    [-28, 0, 8],
    [-27, 14, 9],
    [27, -14, 10],
    [28, 0, 11],
    [27, 14, 12],
    [-24, 24, 13],
    [24, 24, 14],
  ];
  for (const [tx, tz, seed] of treeCoords) {
    const tree = buildStadiumTree(seed);
    tree.position.set(tx, -0.14, tz);
    group.add(tree);
  }

  const updateAmbient = (
    elapsed: number,
    cheerEnergy: number,
    goalSide: 'biru' | 'oranye' | null,
    netRipple: number,
  ) => {
    for (let i = 0; i < spectatorTransforms.length; i++) {
      const sp = spectatorTransforms[i];
      const matchesGoal = goalSide && sp.side === goalSide;
      const bounceAmp = matchesGoal ? 0.2 : 0.02 + cheerEnergy * 0.06;
      const bob = Math.abs(Math.sin(elapsed * (matchesGoal ? 8.5 : 2.6) + sp.phase)) * bounceAmp;

      _dummy.position.set(sp.x, sp.y + 0.25 + bob, sp.z);
      _dummy.rotation.set(0, sp.yaw, Math.sin(elapsed * 1.9 + sp.phase) * 0.05);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      specTorsos.setMatrixAt(idxSafe(i), _dummy.matrix);

      _dummy.position.set(sp.x, sp.y + 0.6 + bob, sp.z);
      _dummy.updateMatrix();
      specHeads.setMatrixAt(idxSafe(i), _dummy.matrix);
    }
    specTorsos.instanceMatrix.needsUpdate = true;
    specHeads.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < pennants.length; i++) {
      pennants[i].rotation.x = Math.sin(elapsed * 1.7 + i * 1.1) * 0.055;
    }
    for (let i = 0; i < flags.length; i++) {
      flags[i].rotation.y = Math.sin(elapsed * 2.8 + i * 0.9) * 0.22;
    }

    // Ripple goal net dramatically when ball crashes in!
    const netShake = netRipple > 0.01 ? Math.sin(elapsed * 34) * 0.24 * netRipple : 0;
    rightGoal.backNet.rotation.z = -0.25 - netShake;
    leftGoal.backNet.rotation.z = 0.25 + netShake * 0.3;
  };

  updateAmbient(0, 0, null, 0);

  let lastKey = '';
  const updateScoreboard = (biru: number, oranye: number, phaseLabel: string) => {
    const key = `${biru}-${oranye}-${phaseLabel}`;
    if (key === lastKey) return;
    lastKey = key;
    drawScoreboardCanvas(scoreCanvas, biru, oranye, phaseLabel);
    scoreTex.needsUpdate = true;
  };

  return { group, dims, updateScoreboard, updateAmbient };
}

function idxSafe(i: number): number {
  return i;
}
