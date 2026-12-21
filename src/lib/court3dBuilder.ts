import * as THREE from 'three';
import {
  COURT_DIMENSIONS,
  NET_HEIGHTS,
  type NetCategory,
  type PlayerTokenData,
} from './courtData';
import { createSwirlVolleyballTexture } from './courtArenaBuilder';

function makeCourtSurfaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const totalW = COURT_DIMENSIONS.width + COURT_DIMENSIONS.freeZoneSide * 2;
  const totalL = COURT_DIMENSIONS.length + COURT_DIMENSIONS.freeZoneEnd * 2;
  const toX = (m: number) => ((m + totalW / 2) / totalW) * w;
  const toY = (m: number) => ((m + totalL / 2) / totalL) * h;

  // Free zone (calm matte deep ocean teal synthetic mat)
  ctx.fillStyle = '#0A566E';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.03)';
    ctx.fillRect(0, (i * h) / 60, w, h / 120);
  }

  // Playing court (rich warm matte terracotta — comfortable on eyes & PID boards)
  const courtLeft = toX(-COURT_DIMENSIONS.halfWidth);
  const courtRight = toX(COURT_DIMENSIONS.halfWidth);
  const courtTop = toY(-COURT_DIMENSIONS.halfLength);
  const courtBottom = toY(COURT_DIMENSIONS.halfLength);
  ctx.fillStyle = '#B86135';
  ctx.fillRect(courtLeft, courtTop, courtRight - courtLeft, courtBottom - courtTop);

  const stripCount = 12;
  const stripW = (courtRight - courtLeft) / stripCount;
  for (let i = 0; i < stripCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,240,220,0.032)' : 'rgba(60,22,6,0.05)';
    ctx.fillRect(courtLeft + i * stripW, courtTop, stripW, courtBottom - courtTop);
  }

  const linePx = Math.max(4, Math.round((0.08 / totalW) * w));
  ctx.strokeStyle = '#E8EDF2';
  ctx.lineWidth = linePx;
  ctx.strokeRect(
    courtLeft + linePx * 0.5,
    courtTop + linePx * 0.5,
    courtRight - courtLeft - linePx,
    courtBottom - courtTop - linePx,
  );

  ctx.beginPath();
  ctx.moveTo(courtLeft, toY(0));
  ctx.lineTo(courtRight, toY(0));
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(courtLeft, toY(-COURT_DIMENSIONS.attackLine));
  ctx.lineTo(courtRight, toY(-COURT_DIMENSIONS.attackLine));
  ctx.moveTo(courtLeft, toY(COURT_DIMENSIONS.attackLine));
  ctx.lineTo(courtRight, toY(COURT_DIMENSIONS.attackLine));
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([12, 12]);
  ctx.lineWidth = Math.max(3, Math.round(linePx * 0.72));
  for (const z of [-COURT_DIMENSIONS.attackLine, COURT_DIMENSIONS.attackLine]) {
    ctx.beginPath();
    ctx.moveTo(courtLeft - 110, toY(z));
    ctx.lineTo(courtLeft, toY(z));
    ctx.moveTo(courtRight, toY(z));
    ctx.lineTo(courtRight + 110, toY(z));
    ctx.stroke();
  }
  ctx.restore();

  ctx.lineWidth = Math.max(3, Math.round(linePx * 0.8));
  for (const sign of [-1, 1]) {
    const baseY = toY(sign * COURT_DIMENSIONS.halfLength);
    const outY = baseY + sign * 24;
    ctx.beginPath();
    ctx.moveTo(courtLeft + linePx * 0.5, baseY + sign * 6);
    ctx.lineTo(courtLeft + linePx * 0.5, outY);
    ctx.moveTo(courtRight - linePx * 0.5, baseY + sign * 6);
    ctx.lineTo(courtRight - linePx * 0.5, outY);
    ctx.stroke();
  }

  ctx.font = 'bold 44px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  const drawZoneNums = (sideSign: number) => {
    const backZ = sideSign * 6.3;
    const frontZ = sideSign * 1.55;
    const rightX = sideSign * 3.0;
    const leftX = -sideSign * 3.0;
    ctx.fillText('1', toX(rightX), toY(backZ));
    ctx.fillText('6', toX(0), toY(backZ));
    ctx.fillText('5', toX(leftX), toY(backZ));
    ctx.fillText('2', toX(rightX), toY(frontZ));
    ctx.fillText('3', toX(0), toY(frontZ));
    ctx.fillText('4', toX(leftX), toY(frontZ));
  };
  drawZoneNums(1);
  drawZoneNums(-1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeNetMeshTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(25, 32, 44, 0.92)';
  ctx.lineWidth = 10;
  const step = 32;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeAntennaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#DC2626' : '#FFFFFF';
    ctx.fillRect(0, i * 16, 16, 16);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeJerseyTexture(
  jerseyHex: string,
  accentHex: string,
  numStr: string,
  textHex: string,
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = jerseyHex;
  ctx.fillRect(0, 0, w, h);

  // Athletic diagonal side stripe trim
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, w, 26); // collar band
  ctx.fillRect(0, h - 18, w, 18); // bottom hem
  ctx.fillRect(118, 0, 18, h); // side stripe 1
  ctx.fillRect(376, 0, 18, h); // side stripe 2

  // Cylinder UV wraps: front (+Z) sits around u=0.0 (left/right edges) and back (-Z) around u=0.5 (center)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textHex;
  ctx.font = 'bold 118px "Outfit", sans-serif';
  // Back number (center)
  ctx.fillText(numStr, w * 0.5, h * 0.53);
  // Front number (seam at 0/w -> draw halves at both edges, wait: Rotate cylinder so seam is at side, or draw at 0.25 & 0.75!)
  ctx.fillText(numStr, w * 0.0, h * 0.53);
  ctx.fillText(numStr, w * 1.0, h * 0.53);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawBadgeCanvas(canvas: HTMLCanvasElement, player: PlayerTokenData) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const bgColor = player.team === 'biru' ? '#0284C7' : '#EA580C';
  const borderColor = player.isLibero ? '#FDE047' : '#FFFFFF';
  const custom = player.customName.trim();
  const topText = custom ? custom.slice(0, 12) : player.role;
  const subText = custom ? `#${player.number} · ${player.role}` : `Posisi #${player.number}`;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, h - 20, 26);
  ctx.fill();
  ctx.stroke();

  // Left color pill badge with jersey number
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(22, 22, 74, h - 44, 18);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = player.isLibero ? '#FEF08A' : '#FFFFFF';
  ctx.font = 'bold 46px "Outfit", sans-serif';
  ctx.fillText(`${player.number}`, 59, h / 2 + 2);

  // Right text: name / role
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = topText.length > 8 ? 'bold 34px "Outfit", sans-serif' : 'bold 40px "Outfit", sans-serif';
  ctx.fillText(topText, 114, 52);

  ctx.fillStyle = '#BAE6FD';
  ctx.font = '600 26px "Inter", sans-serif';
  ctx.fillText(subText, 114, 94);
}

function makeBadgeSprite(player: PlayerTokenData): {
  sprite: THREE.Sprite;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 136;
  drawBadgeCanvas(canvas, player);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.26, 0.48, 1);
  sprite.renderOrder = 22;
  return { sprite, canvas, texture };
}

function makeLabelSprite(text: string, bg = '#0F172A', accent = '#38BDF8'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 84;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = bg;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.35, 0.52, 1);
  sprite.renderOrder = 25;
  return sprite;
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
  g.addColorStop(0, 'rgba(15, 23, 42, 0.44)');
  g.addColorStop(0.55, 'rgba(15, 23, 42, 0.16)');
  g.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export function buildCourtFloorGroup(maxAnisotropy: number): THREE.Group {
  const group = new THREE.Group();
  const totalW = COURT_DIMENSIONS.width + COURT_DIMENSIONS.freeZoneSide * 2;
  const totalL = COURT_DIMENSIONS.length + COURT_DIMENSIONS.freeZoneEnd * 2;

  const slabGeo = new THREE.BoxGeometry(totalW + 1.0, 0.36, totalL + 1.0);
  const slabMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.62,
    metalness: 0.12,
  });
  const slab = new THREE.Mesh(slabGeo, slabMat);
  slab.position.y = -0.185;
  slab.receiveShadow = true;
  group.add(slab);

  // Subtle metallic bevel edge around the court mat
  const trimGeo = new THREE.BoxGeometry(totalW + 0.16, 0.03, totalL + 0.16);
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.38,
    metalness: 0.45,
  });
  const trim = new THREE.Mesh(trimGeo, trimMat);
  trim.position.y = -0.014;
  group.add(trim);

  const surfaceTex = makeCourtSurfaceTexture(maxAnisotropy);
  const surfaceGeo = new THREE.PlaneGeometry(totalW, totalL);
  const surfaceMat = new THREE.MeshStandardMaterial({
    map: surfaceTex,
    roughness: 0.78,
    metalness: 0.01,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const surface = new THREE.Mesh(surfaceGeo, surfaceMat);
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = 0.002;
  surface.receiveShadow = true;
  group.add(surface);

  return group;
}

export interface NetAssembly {
  group: THREE.Group;
  setHeight: (topHeight: number) => void;
}

export function buildNetAssembly(maxAnisotropy: number, initialHeight: number): NetAssembly {
  const group = new THREE.Group();

  const poleX = COURT_DIMENSIONS.halfWidth + 0.95;
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.3,
    metalness: 0.78,
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.68,
    metalness: 0.02,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.5,
    metalness: 0.45,
  });

  const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.7, 16);
  const padGeo = new THREE.CylinderGeometry(0.095, 0.095, 1.85, 16);
  const baseGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.08, 16);

  for (const sign of [-1, 1]) {
    const x = sign * poleX;
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.set(x, 0.04, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(x, 1.35, 0);
    pole.castShadow = true;
    group.add(pole);

    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(x, 0.96, 0);
    pad.castShadow = true;
    group.add(pad);
  }

  // Referee stand on right sideline with safety rails, seat, & ladder rungs
  const refGroup = new THREE.Group();
  const refMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.72,
  });
  const refLeg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.55, 0.06), refMat);
  for (const lx of [-0.32, 0.32]) {
    for (const lz of [-0.32, 0.32]) {
      const l = refLeg.clone();
      l.position.set(lx, 0.775, lz);
      l.castShadow = true;
      refGroup.add(l);
    }
  }
  // Ladder rungs on the back (+X) side
  for (const ry of [0.35, 0.72, 1.09, 1.42]) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.64), refMat);
    rung.position.set(0.34, ry, 0);
    refGroup.add(rung);
  }
  const refPlat = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.07, 0.8),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 }),
  );
  refPlat.position.y = 1.55;
  refPlat.castShadow = true;
  refGroup.add(refPlat);

  // Side safety guardrail + blue padded front bar
  for (const sz of [-0.35, 0.35]) {
    const railPost = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.9, 0.04), refMat);
    railPost.position.set(-0.32, 2.0, sz);
    refGroup.add(railPost);
  }
  const frontBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.07, 0.76),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.55 }),
  );
  frontBar.position.set(-0.32, 2.42, 0);
  refGroup.add(frontBar);

  // Crank winch box on near pole
  const winch = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.24, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.45 }),
  );
  winch.position.set(poleX + 0.12, 1.32, 0);
  group.add(winch);

  refGroup.position.set(poleX + 0.85, 0, 0);
  group.add(refGroup);

  const netPanel = new THREE.Group();
  const netTex = makeNetMeshTexture(maxAnisotropy);
  const netGeo = new THREE.PlaneGeometry(COURT_DIMENSIONS.netWidth, COURT_DIMENSIONS.netBandHeight);
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    side: THREE.DoubleSide,
    roughness: 0.85,
    metalness: 0.0,
    alphaTest: 0.15,
  });
  netPanel.add(new THREE.Mesh(netGeo, netMat));

  const bandMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const topBand = new THREE.Mesh(new THREE.BoxGeometry(COURT_DIMENSIONS.netWidth, 0.08, 0.03), bandMat);
  topBand.position.y = COURT_DIMENSIONS.netBandHeight / 2;
  topBand.castShadow = true;
  netPanel.add(topBand);

  const botBand = new THREE.Mesh(new THREE.BoxGeometry(COURT_DIMENSIONS.netWidth, 0.055, 0.025), bandMat);
  botBand.position.y = -COURT_DIMENSIONS.netBandHeight / 2;
  netPanel.add(botBand);

  for (const sign of [-1, 1]) {
    const sideBand = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, COURT_DIMENSIONS.netBandHeight, 0.03),
      bandMat,
    );
    sideBand.position.x = sign * COURT_DIMENSIONS.halfWidth;
    netPanel.add(sideBand);
  }

  const antTex = makeAntennaTexture();
  const antMat = new THREE.MeshStandardMaterial({ map: antTex, roughness: 0.45 });
  const antGeo = new THREE.CylinderGeometry(0.015, 0.015, 1.8, 10);
  for (const sign of [-1, 1]) {
    const ant = new THREE.Mesh(antGeo, antMat);
    ant.position.set(sign * COURT_DIMENSIONS.halfWidth, 0.4, 0);
    ant.castShadow = true;
    netPanel.add(ant);
  }

  const cableMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.8 });
  for (const sign of [-1, 1]) {
    const span = poleX - COURT_DIMENSIONS.netWidth / 2;
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, span, 6), cableMat);
    cable.rotation.z = Math.PI / 2;
    cable.position.set(sign * (COURT_DIMENSIONS.netWidth / 2 + span / 2), 0.49, 0);
    netPanel.add(cable);
  }

  group.add(netPanel);

  const setHeight = (topHeight: number) => {
    netPanel.position.y = topHeight - COURT_DIMENSIONS.netBandHeight / 2;
  };
  setHeight(initialHeight);

  return { group, setHeight };
}

export interface PlayerAthleteRig {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  ring: THREE.Mesh;
  shadow: THREE.Mesh;
  bodyPivot: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftKneePivot: THREE.Group;
  rightKneePivot: THREE.Group;
  badgeSprite: THREE.Sprite;
  badgeCanvas: HTMLCanvasElement;
  badgeTexture: THREE.CanvasTexture;
  torsoMat: THREE.MeshStandardMaterial;
  sleeveMat: THREE.MeshStandardMaterial;
  baseFacingY: number;
}

const SKIN_TONES = [0xe8b48a, 0xd89f72, 0xf1c27d, 0xc68642];
const HAIR_COLORS = [0x1f2937, 0x3b2314, 0x111827, 0x4b2e19];

function buildLeg(
  side: -1 | 1,
  skinMat: THREE.MeshStandardMaterial,
  shortsMat: THREE.MeshStandardMaterial,
  sockMat: THREE.MeshStandardMaterial,
  shoeMat: THREE.MeshStandardMaterial,
  soleMat: THREE.MeshStandardMaterial,
  kneePadMat: THREE.MeshStandardMaterial,
): { hipPivot: THREE.Group; kneePivot: THREE.Group } {
  const hipPivot = new THREE.Group();
  hipPivot.position.set(side * 0.125, 0.88, 0);

  // Shorts upper leg cuff
  const shortCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.095, 0.22, 12), shortsMat);
  shortCuff.position.y = -0.09;
  shortCuff.castShadow = true;
  hipPivot.add(shortCuff);

  // Thigh
  const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.24, 12), skinMat);
  thigh.position.y = -0.26;
  thigh.castShadow = true;
  hipPivot.add(thigh);

  const kneePivot = new THREE.Group();
  kneePivot.position.set(0, -0.38, 0);
  hipPivot.add(kneePivot);

  // Volleyball knee pad
  const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 10), kneePadMat);
  kneePad.scale.set(0.95, 1.05, 1.05);
  kneePad.position.z = 0.015;
  kneePivot.add(kneePad);

  // Calf / shin
  const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.24, 12), skinMat);
  calf.position.y = -0.14;
  calf.castShadow = true;
  kneePivot.add(calf);

  // Athletic crew sock
  const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.054, 0.16, 12), sockMat);
  sock.position.y = -0.32;
  sock.castShadow = true;
  kneePivot.add(sock);

  // Athletic sneaker upper + flat grounded sole (bottom sits cleanly at y = -0.50 -> world 0.88 - 0.38 - 0.50 = 0.00)
  const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.075, 0.25), shoeMat);
  shoeUpper.position.set(0, -0.435, 0.045);
  shoeUpper.castShadow = true;
  kneePivot.add(shoeUpper);

  const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.032, 0.265), soleMat);
  shoeSole.position.set(0, -0.484, 0.045);
  shoeSole.receiveShadow = true;
  kneePivot.add(shoeSole);

  return { hipPivot, kneePivot };
}

function buildArm(
  side: -1 | 1,
  skinMat: THREE.MeshStandardMaterial,
  sleeveMat: THREE.MeshStandardMaterial,
): { armPivot: THREE.Group; forearmPivot: THREE.Group } {
  const armPivot = new THREE.Group();
  armPivot.position.set(side * 0.255, 0.48, 0);

  // Rounded shoulder cap + jersey sleeve
  const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), sleeveMat);
  shoulderCap.castShadow = true;
  armPivot.add(shoulderCap);

  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.068, 0.13, 12), sleeveMat);
  sleeve.position.y = -0.07;
  sleeve.castShadow = true;
  armPivot.add(sleeve);

  const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.054, 0.2, 12), skinMat);
  upperArm.position.y = -0.18;
  upperArm.castShadow = true;
  armPivot.add(upperArm);

  const forearmPivot = new THREE.Group();
  forearmPivot.position.set(0, -0.28, 0);
  armPivot.add(forearmPivot);

  const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), skinMat);
  forearmPivot.add(elbow);

  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.042, 0.24, 12), skinMat);
  forearm.position.y = -0.125;
  forearm.castShadow = true;
  forearmPivot.add(forearm);

  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), skinMat);
  hand.scale.set(0.85, 1.15, 0.65);
  hand.position.y = -0.26;
  hand.castShadow = true;
  forearmPivot.add(hand);

  return { armPivot, forearmPivot };
}

export function buildPlayerToken(
  player: PlayerTokenData,
  shadowTex: THREE.CanvasTexture,
): PlayerAthleteRig {
  const group = new THREE.Group();
  group.position.set(player.x, 0, player.z);
  group.userData.playerId = player.id;

  const isBiru = player.team === 'biru';
  const jerseyHex = player.isLibero
    ? isBiru
      ? '#FACC15'
      : '#10B981'
    : isBiru
      ? '#0284C7'
      : '#EA580C';
  const jerseyNumHex = player.isLibero && isBiru ? '#0F172A' : '#FFFFFF';
  const accentHex = player.isLibero ? '#FFFFFF' : isBiru ? '#E0F2FE' : '#FFEDD5';
  const ringColor = new THREE.Color(jerseyHex);

  const skinMat = new THREE.MeshStandardMaterial({
    color: SKIN_TONES[(player.number + (isBiru ? 0 : 2)) % SKIN_TONES.length],
    roughness: 0.68,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: HAIR_COLORS[(player.number + (isBiru ? 1 : 0)) % HAIR_COLORS.length],
    roughness: 0.85,
    metalness: 0.02,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: isBiru ? 0x0f172a : 0x1e293b,
    roughness: 0.78,
    metalness: 0.04,
  });
  const sockMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.82 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: isBiru ? 0x0369a1 : 0xc2410c,
    roughness: 0.48,
    metalness: 0.08,
  });
  const kneePadMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.86 });

  const jerseyTex = makeJerseyTexture(jerseyHex, accentHex, `${player.number}`, jerseyNumHex);
  const torsoMat = new THREE.MeshStandardMaterial({
    map: jerseyTex,
    roughness: 0.56,
    metalness: 0.05,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(jerseyHex),
    roughness: 0.56,
    metalness: 0.05,
  });

  // 1. Contact shadow flush on floor (stays on ground when athlete jumps!)
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.05, 1.05),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.008;
  group.add(shadow);

  // 2. Interactive ring on court
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.52, 32),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.62,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.015;
  group.add(ring);

  // 3. Articulated athlete body pivot (local +Z = facing forward)
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // Pelvis / hips block
  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.2, 0.19, 14), shortsMat);
  hips.position.y = 0.88;
  hips.castShadow = true;
  bodyPivot.add(hips);

  // Left & right articulated legs
  const leftLeg = buildLeg(-1, skinMat, shortsMat, sockMat, shoeMat, soleMat, kneePadMat);
  const rightLeg = buildLeg(1, skinMat, shortsMat, sockMat, shoeMat, soleMat, kneePadMat);
  bodyPivot.add(leftLeg.hipPivot);
  bodyPivot.add(rightLeg.hipPivot);

  // Torso pivot
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.94, 0);
  bodyPivot.add(torsoPivot);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.18, 0.56, 18), torsoMat);
  torso.scale.set(1.05, 1, 0.72);
  torso.position.y = 0.27;
  torso.castShadow = true;
  torsoPivot.add(torso);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.1, 10), skinMat);
  neck.position.y = 0.59;
  torsoPivot.add(neck);

  // Arms
  const leftArm = buildArm(-1, skinMat, sleeveMat);
  const rightArm = buildArm(1, skinMat, sleeveMat);
  torsoPivot.add(leftArm.armPivot);
  torsoPivot.add(rightArm.armPivot);

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.64, 0);
  torsoPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 20, 16), skinMat);
  head.position.y = 0.14;
  head.scale.set(0.95, 1.06, 0.98);
  head.castShadow = true;
  headPivot.add(head);

  // Hair cap
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.172, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hairCap.position.set(0, 0.165, -0.015);
  hairCap.rotation.x = -0.18;
  hairCap.castShadow = true;
  headPivot.add(hairCap);

  // Varied ponytail for alternating players
  if (player.number % 2 === 0) {
    const ponytail = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.22, 10), hairMat);
    ponytail.position.set(0, 0.15, -0.2);
    ponytail.rotation.x = -Math.PI * 0.62;
    headPivot.add(ponytail);
  }

  // Sporty headband accent
  const headband = new THREE.Mesh(
    new THREE.TorusGeometry(0.158, 0.018, 8, 20),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(jerseyHex), roughness: 0.6 }),
  );
  headband.position.set(0, 0.215, 0);
  headband.rotation.x = Math.PI / 2 - 0.16;
  headPivot.add(headband);

  // Subtle eyes on front (+Z) so students see facing direction
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (const sx of [-0.055, 0.055]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), eyeMat);
    eye.position.set(sx, 0.145, 0.15);
    headPivot.add(eye);
  }

  // 4. Floating crisp editable name & role badge
  const badge = makeBadgeSprite(player);
  badge.sprite.position.set(0, 2.38, 0);
  group.add(badge.sprite);

  // 5. Invisible generous hit proxy for easy mouse & PID touch click/drag
  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.68, 2.6, 12),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  hitProxy.position.y = 1.3;
  hitProxy.userData.playerId = player.id;
  group.add(hitProxy);

  // Default facing across the net
  const baseFacingY = isBiru ? Math.PI : 0;
  bodyPivot.rotation.y = baseFacingY;

  return {
    group,
    hitProxy,
    ring,
    shadow,
    bodyPivot,
    torsoPivot,
    headPivot,
    leftArmPivot: leftArm.armPivot,
    rightArmPivot: rightArm.armPivot,
    leftForearmPivot: leftArm.forearmPivot,
    rightForearmPivot: rightArm.forearmPivot,
    leftLegPivot: leftLeg.hipPivot,
    rightLegPivot: rightLeg.hipPivot,
    leftKneePivot: leftLeg.kneePivot,
    rightKneePivot: rightLeg.kneePivot,
    badgeSprite: badge.sprite,
    badgeCanvas: badge.canvas,
    badgeTexture: badge.texture,
    torsoMat,
    sleeveMat,
    baseFacingY,
  };
}

export function refreshPlayerBadge(rig: PlayerAthleteRig, player: PlayerTokenData) {
  drawBadgeCanvas(rig.badgeCanvas, player);
  rig.badgeTexture.needsUpdate = true;

  const isBiru = player.team === 'biru';
  const jerseyHex = player.isLibero
    ? isBiru
      ? '#FACC15'
      : '#10B981'
    : isBiru
      ? '#0284C7'
      : '#EA580C';
  const jerseyNumHex = player.isLibero && isBiru ? '#0F172A' : '#FFFFFF';
  const accentHex = player.isLibero ? '#FFFFFF' : isBiru ? '#E0F2FE' : '#FFEDD5';

  if (rig.torsoMat.map) rig.torsoMat.map.dispose();
  rig.torsoMat.map = makeJerseyTexture(jerseyHex, accentHex, `${player.number}`, jerseyNumHex);
  rig.torsoMat.needsUpdate = true;
  rig.sleeveMat.color.set(jerseyHex);
  (rig.ring.material as THREE.MeshBasicMaterial).color.set(jerseyHex);
}

export interface AnimatedBallRig {
  group: THREE.Group;
  ball: THREE.Mesh;
  shadow: THREE.Mesh;
  arcBeads: THREE.InstancedMesh;
  arcBeadCount: number;
  trailOrbs: THREE.Mesh[];
  targetRing: THREE.Mesh;
  burstRing: THREE.Mesh;
}

export function buildAnimatedBallRig(shadowTex: THREE.CanvasTexture): AnimatedBallRig {
  const group = new THREE.Group();

  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.23, 28, 24),
    new THREE.MeshStandardMaterial({
      map: createSwirlVolleyballTexture(),
      roughness: 0.36,
      metalness: 0.04,
    }),
  );
  ball.castShadow = true;
  group.add(ball);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 0.76),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.52 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  // Smooth glowing 3D dotted parabola beads (crisp on every screen & PID board!)
  const arcBeadCount = 18;
  const beadGeo = new THREE.SphereGeometry(0.055, 10, 8);
  const beadMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.75,
  });
  const arcBeads = new THREE.InstancedMesh(beadGeo, beadMat, arcBeadCount);
  arcBeads.frustumCulled = false;
  arcBeads.visible = false;
  group.add(arcBeads);

  // Dynamic comet motion trail following directly behind the moving ball
  const trailOrbs: THREE.Mesh[] = [];
  const trailCount = 7;
  const trailGeo = new THREE.SphereGeometry(0.18, 12, 10);
  for (let i = 0; i < trailCount; i++) {
    const ratio = (i + 1) / trailCount;
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: (1 - ratio) * 0.42,
      depthWrite: false,
    });
    const orb = new THREE.Mesh(trailGeo, mat);
    orb.scale.setScalar(1 - ratio * 0.58);
    orb.visible = false;
    group.add(orb);
    trailOrbs.push(orb);
  }

  // Animated floor landing target ring
  const targetRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.46, 28),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    }),
  );
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.025;
  targetRing.visible = false;
  group.add(targetRing);

  // Expanding contact shockwave burst ring at each touch point!
  const burstRing = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.38, 28),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  burstRing.visible = false;
  group.add(burstRing);

  return { group, ball, shadow, arcBeads, arcBeadCount, trailOrbs, targetRing, burstRing };
}

function addDimensionLine(
  parent: THREE.Group,
  start: THREE.Vector3,
  end: THREE.Vector3,
  color = 0x0f172a,
) {
  const mat = new THREE.LineBasicMaterial({ color });
  const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
  parent.add(new THREE.Line(geo, mat));

  const dir = new THREE.Vector3().subVectors(end, start).normalize();
  const isVertical = Math.abs(dir.y) > 0.7;
  const perp = isVertical ? new THREE.Vector3(0.28, 0, 0) : new THREE.Vector3(-dir.z * 0.28, 0, dir.x * 0.28);

  for (const pt of [start, end]) {
    const tGeo = new THREE.BufferGeometry().setFromPoints([
      pt.clone().sub(perp),
      pt.clone().add(perp),
    ]);
    parent.add(new THREE.Line(tGeo, mat));
  }
}

export function buildDimensionOverlay(netCategory: NetCategory): THREE.Group {
  const group = new THREE.Group();
  const y = 0.08;
  const halfW = COURT_DIMENSIONS.halfWidth;
  const halfL = COURT_DIMENSIONS.halfLength;
  const netH = NET_HEIGHTS[netCategory].height;

  const lenX = -halfW - 1.9;
  addDimensionLine(group, new THREE.Vector3(lenX, y, -halfL), new THREE.Vector3(lenX, y, halfL), 0xf8fafc);
  const lenLabel = makeLabelSprite('Panjang: 18 m', '#0F172A', '#38BDF8');
  lenLabel.position.set(lenX - 0.9, 0.55, 0);
  group.add(lenLabel);

  const widZ = halfL + 1.5;
  addDimensionLine(group, new THREE.Vector3(-halfW, y, widZ), new THREE.Vector3(halfW, y, widZ), 0xf8fafc);
  const widLabel = makeLabelSprite('Lebar: 9 m', '#0F172A', '#38BDF8');
  widLabel.position.set(0, 0.55, widZ + 0.7);
  group.add(widLabel);

  const atkX = halfW + 1.35;
  addDimensionLine(
    group,
    new THREE.Vector3(atkX, y, 0),
    new THREE.Vector3(atkX, y, COURT_DIMENSIONS.attackLine),
    0xfde047,
  );
  const atkLabel = makeLabelSprite('Garis Serang: 3 m', '#0F172A', '#FACC15');
  atkLabel.position.set(atkX + 1.15, 0.5, COURT_DIMENSIONS.attackLine * 0.5);
  atkLabel.scale.set(2.9, 0.58, 1);
  group.add(atkLabel);

  const nhX = -halfW - 1.6;
  addDimensionLine(
    group,
    new THREE.Vector3(nhX, 0.02, 0),
    new THREE.Vector3(nhX, netH, 0),
    0xfacc15,
  );
  const netLabel = makeLabelSprite(`Net: ${NET_HEIGHTS[netCategory].short}`, '#0284C7', '#FFFFFF');
  netLabel.position.set(nhX - 0.3, netH + 0.55, 0);
  netLabel.scale.set(2.75, 0.58, 1);
  group.add(netLabel);

  const fzLabel = makeLabelSprite('Zona Bebas: 3 m', '#0F172A', '#10B981');
  fzLabel.position.set(halfW + 1.5, 0.45, -6.2);
  fzLabel.scale.set(2.55, 0.54, 1);
  group.add(fzLabel);

  return group;
}

export function createShadowTexture(): THREE.CanvasTexture {
  return makeContactShadowTexture();
}
