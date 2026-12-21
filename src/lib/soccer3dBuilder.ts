import * as THREE from 'three';
import {
  PITCH_DIMENSIONS,
  PITCH_SPECS,
  type SoccerPitchSize,
  type SoccerPlayerData,
} from './soccerData';
import { makeClassicSoccerBallTexture } from './soccerArenaBuilder';

const SKIN_TONES = [0xe8b48a, 0xd89f72, 0xf1c27d, 0xc68642];
const HAIR_COLORS = [0x1f2937, 0x3b2314, 0x111827, 0x4b2e19];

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

  // Subtle vertical football jersey stripes for authentic kit look
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < 8; i++) {
    if (i % 2 === 0) ctx.fillRect(i * (w / 8), 0, w / 16, h);
  }

  // Collar, hem & side accent stripes
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, w, 26);
  ctx.fillRect(0, h - 18, w, 18);
  ctx.fillRect(118, 0, 18, h);
  ctx.fillRect(376, 0, 18, h);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textHex;
  ctx.font = 'bold 116px "Outfit", sans-serif';
  ctx.fillText(numStr, w * 0.5, h * 0.53);
  ctx.fillText(numStr, 0, h * 0.53);
  ctx.fillText(numStr, w, h * 0.53);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawBadgeCanvas(canvas: HTMLCanvasElement, player: SoccerPlayerData) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const isGk = player.roleCode === 'GK';
  const bgColor = isGk ? '#059669' : player.team === 'biru' ? '#0284C7' : '#EA580C';
  const borderColor = isGk ? '#FDE047' : '#FFFFFF';
  const custom = player.customName.trim();
  const topText = custom ? custom.slice(0, 11) : player.roleCode;
  const subText = custom ? `#${player.number} · ${player.roleCode}` : `Posisi #${player.number}`;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, h - 20, 26);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(22, 22, 74, h - 44, 18);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isGk ? '#FEF08A' : '#FFFFFF';
  ctx.font = 'bold 46px "Outfit", sans-serif';
  ctx.fillText(`${player.number}`, 59, h / 2 + 2);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = topText.length > 8 ? 'bold 34px "Outfit", sans-serif' : 'bold 42px "Outfit", sans-serif';
  ctx.fillText(topText, 114, 52);

  ctx.fillStyle = '#BAE6FD';
  ctx.font = '600 25px "Outfit", sans-serif';
  ctx.fillText(subText, 114, 94);
}

function makeBadgeSprite(player: SoccerPlayerData): {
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
  sprite.scale.set(1.65, 0.62, 1);
  sprite.renderOrder = 22;
  return { sprite, canvas, texture };
}

function makeLabelSprite(text: string, bg = '#0F172A', accent = '#34D399'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 420;
  canvas.height = 88;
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
  sprite.scale.set(4.1, 0.86, 1);
  sprite.renderOrder = 25;
  return sprite;
}

export function createSoccerShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
  g.addColorStop(0, 'rgba(15, 23, 42, 0.48)');
  g.addColorStop(0.55, 'rgba(15, 23, 42, 0.18)');
  g.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export interface SoccerAthleteRig {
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

function buildSoccerLeg(
  side: -1 | 1,
  skinMat: THREE.MeshStandardMaterial,
  shortsMat: THREE.MeshStandardMaterial,
  sockMat: THREE.MeshStandardMaterial,
  cleatMat: THREE.MeshStandardMaterial,
  studMat: THREE.MeshStandardMaterial,
): { hipPivot: THREE.Group; kneePivot: THREE.Group } {
  const hipPivot = new THREE.Group();
  hipPivot.position.set(side * 0.125, 0.88, 0);

  const shortCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.095, 0.22, 12), shortsMat);
  shortCuff.position.y = -0.09;
  shortCuff.castShadow = true;
  hipPivot.add(shortCuff);

  const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.24, 12), skinMat);
  thigh.position.y = -0.26;
  thigh.castShadow = true;
  hipPivot.add(thigh);

  const kneePivot = new THREE.Group();
  kneePivot.position.set(0, -0.38, 0);
  hipPivot.add(kneePivot);

  const knee = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), skinMat);
  kneePivot.add(knee);

  // High soccer knee-sock covering the shin + shin guard silhouette
  const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.36, 12), sockMat);
  sock.position.y = -0.2;
  sock.castShadow = true;
  kneePivot.add(sock);

  // Contrast sock fold band near knee
  const sockBand = new THREE.Mesh(new THREE.CylinderGeometry(0.071, 0.07, 0.05, 12), cleatMat);
  sockBand.position.y = -0.05;
  kneePivot.add(sockBand);

  // Sleek football cleat + grounded sole (bottom flush at y = -0.50 -> world y = 0.00)
  const cleatUpper = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.072, 0.26), cleatMat);
  cleatUpper.position.set(0, -0.435, 0.05);
  cleatUpper.castShadow = true;
  kneePivot.add(cleatUpper);

  const cleatSole = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.032, 0.27), studMat);
  cleatSole.position.set(0, -0.484, 0.05);
  kneePivot.add(cleatSole);

  return { hipPivot, kneePivot };
}

function buildSoccerArm(
  side: -1 | 1,
  skinMat: THREE.MeshStandardMaterial,
  sleeveMat: THREE.MeshStandardMaterial,
  gloveMat: THREE.MeshStandardMaterial | null,
): { armPivot: THREE.Group; forearmPivot: THREE.Group } {
  const armPivot = new THREE.Group();
  armPivot.position.set(side * 0.255, 0.48, 0);

  const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), sleeveMat);
  shoulderCap.castShadow = true;
  armPivot.add(shoulderCap);

  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.068, 0.14, 12), sleeveMat);
  sleeve.position.y = -0.07;
  sleeve.castShadow = true;
  armPivot.add(sleeve);

  const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.054, 0.19, 12), skinMat);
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

  // Larger cushioned goalkeeper gloves for GK!
  const hand = new THREE.Mesh(
    new THREE.SphereGeometry(gloveMat ? 0.068 : 0.052, 10, 10),
    gloveMat ?? skinMat,
  );
  hand.scale.set(gloveMat ? 0.95 : 0.85, 1.15, gloveMat ? 0.78 : 0.65);
  hand.position.y = -0.26;
  hand.castShadow = true;
  forearmPivot.add(hand);

  return { armPivot, forearmPivot };
}

export function buildSoccerAthlete(
  player: SoccerPlayerData,
  shadowTex: THREE.CanvasTexture,
): SoccerAthleteRig {
  const group = new THREE.Group();
  group.position.set(player.x, 0, player.z);
  group.userData.playerId = player.id;

  const isBiru = player.team === 'biru';
  const isGk = player.roleCode === 'GK';
  const jerseyHex = isGk
    ? isBiru
      ? '#10B981'
      : '#FACC15'
    : isBiru
      ? '#0284C7'
      : '#EA580C';
  const jerseyNumHex = isGk && !isBiru ? '#0F172A' : '#FFFFFF';
  const accentHex = isGk ? '#FFFFFF' : isBiru ? '#FACC15' : '#FFEDD5';
  const ringColor = new THREE.Color(jerseyHex);

  const skinMat = new THREE.MeshStandardMaterial({
    color: SKIN_TONES[(player.number + (isBiru ? 0 : 2)) % SKIN_TONES.length],
    roughness: 0.68,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: HAIR_COLORS[(player.number + (isBiru ? 1 : 0)) % HAIR_COLORS.length],
    roughness: 0.85,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: isBiru ? 0x0f172a : 0x1e293b,
    roughness: 0.78,
  });
  const sockMat = new THREE.MeshStandardMaterial({
    color: isGk ? 0x065f46 : isBiru ? 0x0369a1 : 0xf8fafc,
    roughness: 0.76,
  });
  const cleatMat = new THREE.MeshStandardMaterial({
    color: isBiru ? 0xfacc15 : 0x0f172a,
    roughness: 0.42,
    metalness: 0.12,
  });
  const studMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 });
  const gloveMat = isGk
    ? new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.45 })
    : null;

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

  // Soft contact shadow stays flush on turf when player jumps for headers!
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 1.18),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  group.add(shadow);

  // Interactive turf ring
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.48, 0.6, 32),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.62,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.018;
  group.add(ring);

  // Slightly larger athlete scale so players pop crisply on the bigger football pitch
  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(1.18);
  group.add(bodyPivot);

  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.2, 0.19, 14), shortsMat);
  hips.position.y = 0.88;
  hips.castShadow = true;
  bodyPivot.add(hips);

  const leftLeg = buildSoccerLeg(-1, skinMat, shortsMat, sockMat, cleatMat, studMat);
  const rightLeg = buildSoccerLeg(1, skinMat, shortsMat, sockMat, cleatMat, studMat);
  bodyPivot.add(leftLeg.hipPivot, rightLeg.hipPivot);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.94, 0);
  bodyPivot.add(torsoPivot);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.18, 0.56, 18), torsoMat);
  torso.scale.set(1.05, 1, 0.72);
  torso.position.y = 0.27;
  torso.castShadow = true;
  torsoPivot.add(torso);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.1, 10), skinMat);
  neck.position.y = 0.59;
  torsoPivot.add(neck);

  const leftArm = buildSoccerArm(-1, skinMat, sleeveMat, gloveMat);
  const rightArm = buildSoccerArm(1, skinMat, sleeveMat, gloveMat);
  torsoPivot.add(leftArm.armPivot, rightArm.armPivot);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.64, 0);
  torsoPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 20, 16), skinMat);
  head.position.y = 0.14;
  head.scale.set(0.95, 1.06, 0.98);
  head.castShadow = true;
  headPivot.add(head);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.172, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hairCap.position.set(0, 0.165, -0.015);
  hairCap.rotation.x = -0.18;
  hairCap.castShadow = true;
  headPivot.add(hairCap);

  // Sporty headband accent
  const headband = new THREE.Mesh(
    new THREE.TorusGeometry(0.158, 0.018, 8, 20),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(jerseyHex), roughness: 0.6 }),
  );
  headband.position.set(0, 0.215, 0);
  headband.rotation.x = Math.PI / 2 - 0.16;
  headPivot.add(headband);

  // Eyes facing +Z so students immediately read orientation
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (const sx of [-0.055, 0.055]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), eyeMat);
    eye.position.set(sx, 0.145, 0.15);
    headPivot.add(eye);
  }

  const badge = makeBadgeSprite(player);
  badge.sprite.position.set(0, 2.86, 0);
  group.add(badge.sprite);

  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 0.85, 3.0, 12),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  hitProxy.position.y = 1.5;
  hitProxy.userData.playerId = player.id;
  group.add(hitProxy);

  // Biru faces right goal (+X -> yaw +PI/2), Oranye faces left goal (-X -> yaw -PI/2)
  const baseFacingY = isBiru ? Math.PI / 2 : -Math.PI / 2;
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

export function refreshSoccerPlayerBadge(rig: SoccerAthleteRig, player: SoccerPlayerData) {
  drawBadgeCanvas(rig.badgeCanvas, player);
  rig.badgeTexture.needsUpdate = true;

  const isBiru = player.team === 'biru';
  const isGk = player.roleCode === 'GK';
  const jerseyHex = isGk
    ? isBiru
      ? '#10B981'
      : '#FACC15'
    : isBiru
      ? '#0284C7'
      : '#EA580C';
  const jerseyNumHex = isGk && !isBiru ? '#0F172A' : '#FFFFFF';
  const accentHex = isGk ? '#FFFFFF' : isBiru ? '#FACC15' : '#FFEDD5';

  if (rig.torsoMat.map) rig.torsoMat.map.dispose();
  rig.torsoMat.map = makeJerseyTexture(jerseyHex, accentHex, `${player.number}`, jerseyNumHex);
  rig.torsoMat.needsUpdate = true;
  rig.sleeveMat.color.set(jerseyHex);
  (rig.ring.material as THREE.MeshBasicMaterial).color.set(jerseyHex);
}

export interface AnimatedSoccerBallRig {
  group: THREE.Group;
  ball: THREE.Mesh;
  shadow: THREE.Mesh;
  arcBeads: THREE.InstancedMesh;
  arcBeadCount: number;
  trailOrbs: THREE.Mesh[];
  targetRing: THREE.Mesh;
  burstRing: THREE.Mesh;
}

export function buildAnimatedSoccerBallRig(shadowTex: THREE.CanvasTexture): AnimatedSoccerBallRig {
  const group = new THREE.Group();
  const r = PITCH_DIMENSIONS.ballRadius;

  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(r, 28, 24),
    new THREE.MeshStandardMaterial({
      map: makeClassicSoccerBallTexture(),
      roughness: 0.34,
      metalness: 0.05,
    }),
  );
  ball.castShadow = true;
  group.add(ball);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.56 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.022;
  group.add(shadow);

  // Crisp glowing trajectory guide beads (matching Bola Voli!)
  const arcBeadCount = 20;
  const beadGeo = new THREE.SphereGeometry(0.085, 10, 8);
  const beadMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.78,
  });
  const arcBeads = new THREE.InstancedMesh(beadGeo, beadMat, arcBeadCount);
  arcBeads.frustumCulled = false;
  arcBeads.visible = false;
  group.add(arcBeads);

  // Dynamic comet motion trail behind speeding shots & passes
  const trailOrbs: THREE.Mesh[] = [];
  const trailCount = 7;
  const trailGeo = new THREE.SphereGeometry(r * 0.85, 12, 10);
  for (let i = 0; i < trailCount; i++) {
    const ratio = (i + 1) / trailCount;
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: (1 - ratio) * 0.44,
      depthWrite: false,
    });
    const orb = new THREE.Mesh(trailGeo, mat);
    orb.scale.setScalar(1 - ratio * 0.58);
    orb.visible = false;
    group.add(orb);
    trailOrbs.push(orb);
  }

  // Pulsing target landing ring on turf
  const targetRing = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.64, 28),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    }),
  );
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.03;
  targetRing.visible = false;
  group.add(targetRing);

  // Contact shockwave burst ring at kick / header / goal impact!
  const burstRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.48, 28),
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
  color = 0xf8fafc,
) {
  const mat = new THREE.LineBasicMaterial({ color });
  parent.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([start, end]), mat));
  const dir = new THREE.Vector3().subVectors(end, start).normalize();
  const perp = new THREE.Vector3(-dir.z * 0.45, 0, dir.x * 0.45);
  for (const pt of [start, end]) {
    parent.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([pt.clone().sub(perp), pt.clone().add(perp)]),
        mat,
      ),
    );
  }
}

function addVerticalBracket(
  parent: THREE.Group,
  x: number,
  z: number,
  height: number,
  color = 0x34d399,
) {
  const mat = new THREE.LineBasicMaterial({ color });
  parent.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x, 0, z),
        new THREE.Vector3(x, height, z),
      ]),
      mat,
    ),
  );
  for (const y of [0.02, height]) {
    parent.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(x - 0.35, y, z),
          new THREE.Vector3(x + 0.35, y, z),
        ]),
        mat,
      ),
    );
  }
}

export function buildSoccerDimensionOverlay(pitchSize: SoccerPitchSize): THREE.Group {
  const group = new THREE.Group();
  const spec = PITCH_SPECS[pitchSize];
  const {
    halfLength,
    halfWidth,
    penaltyDepth,
    penaltySpotDist,
    centerRadius,
    goalWidth,
    goalHeight,
  } = spec.world;
  const y = 0.1;

  // 1. Pitch length line along near touchline (+Z)
  addDimensionLine(
    group,
    new THREE.Vector3(-halfLength, y, halfWidth + 1.1),
    new THREE.Vector3(halfLength, y, halfWidth + 1.1),
    0xf8fafc,
  );
  const lenLabel = makeLabelSprite(spec.lengthLabel, '#0F172A', '#34D399');
  lenLabel.position.set(0, 0.72, halfWidth + 1.75);
  group.add(lenLabel);

  // 2. Pitch width line along right goal line (+X)
  addDimensionLine(
    group,
    new THREE.Vector3(halfLength + 1.25, y, -halfWidth),
    new THREE.Vector3(halfLength + 1.25, y, halfWidth),
    0xf8fafc,
  );
  const widLabel = makeLabelSprite(spec.widthLabel, '#0F172A', '#34D399');
  widLabel.position.set(halfLength + 3.4, 0.72, 0);
  group.add(widLabel);

  // 3. Penalty box depth callout (far side of right box)
  addDimensionLine(
    group,
    new THREE.Vector3(halfLength - penaltyDepth, y, -halfWidth - 1.05),
    new THREE.Vector3(halfLength, y, -halfWidth - 1.05),
    0xfde047,
  );
  const penLabel = makeLabelSprite(spec.penaltyBoxLabel, '#0F172A', '#FACC15');
  penLabel.position.set(halfLength - penaltyDepth * 0.5, 0.72, -halfWidth - 1.75);
  penLabel.scale.set(4.5, 0.88, 1);
  group.add(penLabel);

  // 4. Penalty spot distance line (exact from goal line to penalty spot on RIGHT box)
  addDimensionLine(
    group,
    new THREE.Vector3(halfLength - penaltySpotDist, 0.16, 0),
    new THREE.Vector3(halfLength, 0.16, 0),
    0xf59e0b,
  );
  const spotLabel = makeLabelSprite(spec.penaltySpotLabel, '#78350F', '#FDE047');
  spotLabel.position.set(halfLength - penaltySpotDist * 0.5, 0.92, 1.35);
  spotLabel.scale.set(3.45, 0.74, 1);
  group.add(spotLabel);

  // 5. Left Goal: Width bracket + Height vertical bracket + combined clear callout
  addDimensionLine(
    group,
    new THREE.Vector3(-halfLength - 0.55, 0.12, -goalWidth / 2),
    new THREE.Vector3(-halfLength - 0.55, 0.12, goalWidth / 2),
    0x34d399,
  );
  addVerticalBracket(group, -halfLength - 0.15, goalWidth / 2 + 0.55, goalHeight, 0xfde047);

  const gwLabel = makeLabelSprite(spec.goalWidthLabel, '#065F46', '#FFFFFF');
  gwLabel.position.set(-halfLength - 1.4, goalHeight + 1.05, 0);
  gwLabel.scale.set(3.85, 0.78, 1);
  group.add(gwLabel);

  const ghLabel = makeLabelSprite(spec.goalHeightLabel, '#78350F', '#FDE047');
  ghLabel.position.set(-halfLength - 0.8, goalHeight * 0.52, goalWidth / 2 + 1.65);
  ghLabel.scale.set(2.85, 0.66, 1);
  group.add(ghLabel);

  // 6. Center circle radius callout
  addDimensionLine(
    group,
    new THREE.Vector3(0, 0.14, 0),
    new THREE.Vector3(0, 0.14, -centerRadius),
    0x38bdf8,
  );
  const centerLabel = makeLabelSprite(spec.centerCircleLabel, '#0C4A6E', '#38BDF8');
  centerLabel.position.set(0, 0.72, -centerRadius - 1.05);
  centerLabel.scale.set(4.35, 0.8, 1);
  group.add(centerLabel);

  // 7. Right Goal concise summary badge
  const rightGoalLabel = makeLabelSprite(spec.goalSummaryLabel, '#065F46', '#FFFFFF');
  rightGoalLabel.position.set(halfLength + 1.35, goalHeight + 1.05, 0);
  rightGoalLabel.scale.set(3.9, 0.78, 1);
  group.add(rightGoalLabel);

  return group;
}
