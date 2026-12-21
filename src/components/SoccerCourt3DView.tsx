import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Ruler,
  SlidersHorizontal,
  Square,
  Tag,
  UserPen,
  Users,
  X,
} from 'lucide-react';
import { DraggablePanel } from './DraggablePanel';
import {
  buildSoccerFormation,
  FORMAT_META,
  PITCH_SPECS,
  ROLE_MAP,
  SOCCER_DRILLS,
  SOCCER_ROLES,
  type SoccerDrillId,
  type SoccerFormat,
  type SoccerPitchSize,
  type SoccerPlayerData,
  type SoccerRoleCode,
  type SoccerWorldDims,
} from '../lib/soccerData';
import {
  buildSoccerArenaGroup,
  buildSoccerSkyDome,
  type SoccerArenaDynamicRefs,
} from '../lib/soccerArenaBuilder';
import {
  buildAnimatedSoccerBallRig,
  buildSoccerAthlete,
  buildSoccerDimensionOverlay,
  createSoccerShadowTexture,
  refreshSoccerPlayerBadge,
  type AnimatedSoccerBallRig,
  type SoccerAthleteRig,
} from '../lib/soccer3dBuilder';
import {
  applySoccerAthletePose,
  buildSoccerDrillSequence,
  computeDynamicMatchTarget,
  dampAngleY,
  sampleSoccerBallArc,
  type SoccerDrillPhase,
  type SoccerDrillSequence,
  type SoccerPoseType,
} from '../lib/soccerAnimation';

type CameraPreset = '3d' | 'atas' | 'samping' | 'gawang';

function getCameraPreset(
  preset: CameraPreset,
  dims: SoccerWorldDims,
): { pos: [number, number, number]; target: [number, number, number] } {
  const s = dims.halfLength / 17;
  if (preset === 'atas') {
    return { pos: [0, 42 * s, 0.1], target: [0, 0, 0] };
  }
  if (preset === 'samping') {
    return { pos: [27 * s, 9.6 * s, 19 * s], target: [4 * s, 0.8, 0] };
  }
  if (preset === 'gawang') {
    return {
      pos: [dims.halfLength - 13.5, 6.0, dims.halfWidth + 2.8],
      target: [dims.halfLength - 2.6, 1.05, 0],
    };
  }
  return { pos: [0, 17.6 * s, 29.5 * s], target: [0, 0.8, -0.5] };
}

// Pre-allocated math helpers outside render/event loops (zero GC pressure)
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _intersect = new THREE.Vector3();
const _ballPos = new THREE.Vector3();
const _trailPos = new THREE.Vector3();
const _beadDummy = new THREE.Object3D();

function updateArcBeads(
  phase: SoccerDrillPhase,
  bRig: AnimatedSoccerBallRig,
  dims: SoccerWorldDims,
) {
  if (!phase.showGuide || phase.isThrowHold) {
    bRig.arcBeads.visible = false;
    return;
  }
  const n = bRig.arcBeadCount;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    sampleSoccerBallArc(phase, t, _trailPos, dims);
    _beadDummy.position.copy(_trailPos);
    const pulse = phase.isStraightShot
      ? 0.58 + (1 - Math.abs(t - 0.5) * 0.4) * 0.25
      : 0.72 + Math.sin(t * Math.PI) * 0.42;
    _beadDummy.scale.setScalar(pulse);
    _beadDummy.updateMatrix();
    bRig.arcBeads.setMatrixAt(i, _beadDummy.matrix);
  }
  bRig.arcBeads.instanceMatrix.needsUpdate = true;
  (bRig.arcBeads.material as THREE.MeshBasicMaterial).color.setHex(phase.arcColor);
  bRig.arcBeads.visible = true;
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && 'map' in m && m.map instanceof THREE.Texture) {
          m.map.dispose();
        }
        m?.dispose();
      }
    } else if (obj instanceof THREE.Sprite) {
      if (obj.material.map) obj.material.map.dispose();
      obj.material.dispose();
    }
  });
}

export function SoccerCourt3DView() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [format, setFormat] = useState<SoccerFormat>('7v7');
  const [pitchSize, setPitchSize] = useState<SoccerPitchSize>('mini');
  const [drill, setDrill] = useState<SoccerDrillId>('dribble_shoot');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('3d');
  const [showDimensions, setShowDimensions] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [dockOpen, setDockOpen] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [players, setPlayers] = useState<SoccerPlayerData[]>(() =>
    buildSoccerFormation('7v7', 'mini'),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showRolePanel, setShowRolePanel] = useState(false);
  const [guideRoleCode, setGuideRoleCode] = useState<SoccerRoleCode>('ST');
  const [isPlaying, setIsPlaying] = useState(false);
  const [animSpeed, setAnimSpeed] = useState<0.5 | 1>(1);
  const [phaseBanner, setPhaseBanner] = useState<{ label: string; caption: string } | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Imperative Three.js refs
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const maxAnisoRef = useRef(1);
  const arenaRef = useRef<SoccerArenaDynamicRefs | null>(null);
  const playersGroupRef = useRef<THREE.Group | null>(null);
  const dimensionsGroupRef = useRef<THREE.Group | null>(null);
  const ballRigRef = useRef<AnimatedSoccerBallRig | null>(null);
  const shadowTexRef = useRef<THREE.CanvasTexture | null>(null);
  const playerRigsRef = useRef<Map<string, SoccerAthleteRig>>(new Map());
  const hitProxiesRef = useRef<THREE.Mesh[]>([]);
  const playersDataRef = useRef<SoccerPlayerData[]>(players);
  const dimsRef = useRef<SoccerWorldDims>(PITCH_SPECS.mini.world);
  const requestRenderRef = useRef<() => void>(() => {});
  const startCamTransitionRef = useRef<(preset: CameraPreset) => void>(() => {});
  const draggingIdRef = useRef<string | null>(null);
  const dragStartScreenRef = useRef<{ x: number; y: number } | null>(null);
  const didDragMoveRef = useRef(false);

  // Animation playback refs
  const isPlayingRef = useRef(false);
  const animSpeedRef = useRef<number>(1);
  const drillRef = useRef<SoccerDrillId>(drill);
  const pitchSizeRef = useRef<SoccerPitchSize>(pitchSize);
  const sequenceRef = useRef<SoccerDrillSequence | null>(null);
  const seqTimeRef = useRef(0);
  const lastPhaseIdxRef = useRef(-1);
  const ambientTimeRef = useRef(0);
  const scoreBiruRef = useRef(0);
  const scoreOranyeRef = useRef(0);
  const goalCheerSideRef = useRef<'biru' | 'oranye' | null>(null);
  const goalCheerTimerRef = useRef(0);
  const netRippleRef = useRef(0);
  const burstTimerRef = useRef(0);
  const selectedIdRef = useRef<string | null>(null);
  const showLabelsRef = useRef(showLabels);

  useEffect(() => {
    playersDataRef.current = players;
  }, [players]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
    requestRenderRef.current();
  }, [selectedId]);

  useEffect(() => {
    animSpeedRef.current = animSpeed;
  }, [animSpeed]);

  useEffect(() => {
    drillRef.current = drill;
  }, [drill]);

  useEffect(() => {
    pitchSizeRef.current = pitchSize;
    dimsRef.current = PITCH_SPECS[pitchSize].world;
  }, [pitchSize]);

  useEffect(() => {
    showLabelsRef.current = showLabels;
    playerRigsRef.current.forEach((rig) => {
      rig.badgeSprite.visible = showLabels;
    });
    requestRenderRef.current();
  }, [showLabels]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  }, []);

  const rebuildPlayerMeshes = useCallback((list: SoccerPlayerData[]) => {
    const group = playersGroupRef.current;
    const shadowTex = shadowTexRef.current;
    if (!group || !shadowTex) return;

    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      disposeObjectTree(child);
    }

    const map = new Map<string, SoccerAthleteRig>();
    const proxies: THREE.Mesh[] = [];

    for (const p of list) {
      const rig = buildSoccerAthlete(p, shadowTex);
      rig.badgeSprite.visible = showLabelsRef.current;
      applySoccerAthletePose(rig, p.roleCode === 'GK' ? 'gk_ready' : 'idle', 0, 0, 0.5);
      group.add(rig.group);
      map.set(p.id, rig);
      proxies.push(rig.hitProxy);
    }

    playerRigsRef.current = map;
    hitProxiesRef.current = proxies;
    requestRenderRef.current();
  }, []);

  const rebuildArena = useCallback((nextPitch: SoccerPitchSize) => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (arenaRef.current) {
      scene.remove(arenaRef.current.group);
      disposeObjectTree(arenaRef.current.group);
      arenaRef.current = null;
    }
    const arena = buildSoccerArenaGroup(maxAnisoRef.current, nextPitch);
    arenaRef.current = arena;
    dimsRef.current = arena.dims;
    scene.add(arena.group);
    arena.updateScoreboard(scoreBiruRef.current, scoreOranyeRef.current, 'SIAP BERTANDING');
    requestRenderRef.current();
  }, []);

  const rebuildDimensions = useCallback((nextPitch: SoccerPitchSize, visible: boolean) => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (dimensionsGroupRef.current) {
      scene.remove(dimensionsGroupRef.current);
      disposeObjectTree(dimensionsGroupRef.current);
      dimensionsGroupRef.current = null;
    }
    const dim = buildSoccerDimensionOverlay(nextPitch);
    dim.visible = visible;
    scene.add(dim);
    dimensionsGroupRef.current = dim;
    requestRenderRef.current();
  }, []);

  const resetPlayersToHomeAndIdle = useCallback(() => {
    const list = playersDataRef.current;
    const dims = dimsRef.current;
    for (const p of list) {
      const rig = playerRigsRef.current.get(p.id);
      if (rig) {
        rig.group.position.set(p.x, 0, p.z);
        rig.bodyPivot.position.y = 0;
        rig.bodyPivot.rotation.y = rig.baseFacingY;
        rig.bodyPivot.rotation.z = 0;
        applySoccerAthletePose(
          rig,
          p.roleCode === 'GK' ? 'gk_ready' : 'idle',
          0,
          ambientTimeRef.current,
          0.5,
        );
      }
    }
    const bRig = ballRigRef.current;
    if (bRig) {
      bRig.arcBeads.visible = false;
      bRig.targetRing.visible = false;
      bRig.burstRing.visible = false;
      bRig.ball.scale.set(1, 1, 1);
      for (const orb of bRig.trailOrbs) orb.visible = false;
      bRig.ball.position.set(0, dims.ballRadius, 0);
      bRig.shadow.position.set(0, 0.022, 0);
      bRig.shadow.scale.set(0.95, 0.95, 1);
    }
    goalCheerSideRef.current = null;
    goalCheerTimerRef.current = 0;
    netRippleRef.current = 0;
    arenaRef.current?.updateAmbient(ambientTimeRef.current, 0, null, 0);
    arenaRef.current?.updateScoreboard(scoreBiruRef.current, scoreOranyeRef.current, 'SIAP BERTANDING');
  }, []);

  const stopAnimation = useCallback(() => {
    isPlayingRef.current = false;
    setIsPlaying(false);
    setPhaseBanner(null);
    sequenceRef.current = null;
    lastPhaseIdxRef.current = -1;
    resetPlayersToHomeAndIdle();
    requestRenderRef.current();
  }, [resetPlayersToHomeAndIdle]);

  const startAnimation = useCallback((overrideDrill?: SoccerDrillId) => {
    const drillToPlay = overrideDrill ?? drillRef.current;
    const seq = buildSoccerDrillSequence(drillToPlay, playersDataRef.current, dimsRef.current);
    if (!seq) return;
    sequenceRef.current = seq;
    seqTimeRef.current = 0;
    lastPhaseIdxRef.current = -1;
    isPlayingRef.current = true;
    setIsPlaying(true);
    setSelectedId(null);
    requestRenderRef.current();
  }, []);

  // Main WebGL mount (strictly once)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    rendererRef.current = renderer;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xc4d5de);
    scene.fog = new THREE.Fog(0xc4d5de, 54, 128);
    scene.environmentIntensity = 0.44;
    sceneRef.current = scene;

    // Bright outdoor sky dome matching horizon fog seamlessly
    scene.add(buildSoccerSkyDome());

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const initDims = PITCH_SPECS[pitchSizeRef.current].world;
    const initCam = getCameraPreset('3d', initDims);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.25, 220);
    camera.position.set(...initCam.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.target.set(...initCam.target);
    controls.minDistance = 8;
    controls.maxDistance = 68;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.update();

    const hemi = new THREE.HemisphereLight(0xc2dcf2, 0x3b633c, 0.62);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 1.55);
    sun.position.set(22, 34, 24);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.left = -28;
      sun.shadow.camera.right = 28;
      sun.shadow.camera.top = 26;
      sun.shadow.camera.bottom = -26;
      sun.shadow.camera.near = 6;
      sun.shadow.camera.far = 92;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.025;
    }
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0xaad0f5, 0.48);
    rim.position.set(-24, 18, -22);
    scene.add(rim);

    maxAnisoRef.current = renderer.capabilities.getMaxAnisotropy();

    // Outdoor stadium built dynamically for current pitchSize
    const arena = buildSoccerArenaGroup(maxAnisoRef.current, pitchSizeRef.current);
    arenaRef.current = arena;
    dimsRef.current = arena.dims;
    scene.add(arena.group);

    const shadowTex = createSoccerShadowTexture();
    shadowTexRef.current = shadowTex;

    const ballRig = buildAnimatedSoccerBallRig(shadowTex);
    ballRigRef.current = ballRig;
    scene.add(ballRig.group);

    const pGroup = new THREE.Group();
    playersGroupRef.current = pGroup;
    scene.add(pGroup);

    rebuildPlayerMeshes(playersDataRef.current);
    resetPlayersToHomeAndIdle();
    rebuildDimensions(pitchSizeRef.current, true);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let camTransition: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
    let lastTs = performance.now();

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lost = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed || lost) {
          gl.deleteSync(sync);
          return;
        }
        const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function updateHighlightRings(activeA: string | null, activeB: string | null) {
      const selId = selectedIdRef.current ?? draggingIdRef.current;
      playerRigsRef.current.forEach((rig, id) => {
        const mat = rig.ring.material as THREE.MeshBasicMaterial;
        if (id === selId || id === activeA) {
          mat.opacity = 1;
          rig.ring.scale.set(1.28, 1.28, 1);
        } else if (id === activeB) {
          mat.opacity = 0.92;
          rig.ring.scale.set(1.16, 1.16, 1);
        } else {
          mat.opacity = 0.52;
          rig.ring.scale.set(1, 1, 1);
        }
      });
    }

    function requestRender() {
      if (disposed || lost) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed || lost) {
          renderBusy = false;
          return;
        }
        const now = performance.now();
        const dt = Math.min(0.033, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;
        renderDirty = false;

        let keepGoing = false;

        if (camTransition) {
          const lambda = 7.5;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, camTransition.pos.x, lambda, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, camTransition.pos.y, lambda, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, camTransition.pos.z, lambda, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, camTransition.target.x, lambda, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, camTransition.target.y, lambda, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, camTransition.target.z, lambda, dt);
          if (
            camera.position.distanceTo(camTransition.pos) < 0.08 &&
            controls.target.distanceTo(camTransition.target) < 0.04
          ) {
            camera.position.copy(camTransition.pos);
            controls.target.copy(camTransition.target);
            camTransition = null;
          } else {
            keepGoing = true;
          }
        }

        // Advance articulated soccer drill + FULL live-match simulation for ALL players
        const seq = sequenceRef.current;
        const dims = dimsRef.current;
        if (isPlayingRef.current && seq && seq.phases.length > 0) {
          ambientTimeRef.current += dt;
          const prevSeqTime = seqTimeRef.current;
          seqTimeRef.current = (seqTimeRef.current + dt * animSpeedRef.current) % seq.totalDuration;
          if (seqTimeRef.current < prevSeqTime) {
            lastPhaseIdxRef.current = -1;
          }

          let acc = 0;
          let phaseIdx = 0;
          let localT = 0;
          for (let i = 0; i < seq.phases.length; i++) {
            const dur = seq.phases[i].duration;
            if (seqTimeRef.current < acc + dur) {
              phaseIdx = i;
              localT = (seqTimeRef.current - acc) / dur;
              break;
            }
            acc += dur;
          }

          const phase = seq.phases[phaseIdx];
          if (phaseIdx !== lastPhaseIdxRef.current) {
            lastPhaseIdxRef.current = phaseIdx;
            const nextBanner = { label: phase.label, caption: phase.caption };
            queueMicrotask(() => {
              if (!disposed && isPlayingRef.current) {
                setPhaseBanner(nextBanner);
              }
            });

            if (phase.isGoal === 'biru') {
              scoreBiruRef.current = (scoreBiruRef.current + 1) % 20;
              goalCheerSideRef.current = 'biru';
              goalCheerTimerRef.current = 2.0;
              netRippleRef.current = 1.0;
            } else if (phase.isGoal === 'oranye') {
              scoreOranyeRef.current = (scoreOranyeRef.current + 1) % 20;
              goalCheerSideRef.current = 'oranye';
              goalCheerTimerRef.current = 2.0;
              netRippleRef.current = 1.0;
            }
            arenaRef.current?.updateScoreboard(
              scoreBiruRef.current,
              scoreOranyeRef.current,
              phase.label,
            );

            if (ballRigRef.current) {
              updateArcBeads(phase, ballRigRef.current, dims);
              if (!phase.isDribbleCarry && !phase.isThrowHold) {
                burstTimerRef.current = 0.34;
                const bx = phase.isGoal ? phase.ballEnd.x : phase.ballStart.x;
                const by = phase.isGoal ? phase.ballEnd.y : phase.ballStart.y;
                const bz = phase.isGoal ? phase.ballEnd.z : phase.ballStart.z;
                ballRigRef.current.burstRing.position.set(bx, by, bz);
                ballRigRef.current.burstRing.lookAt(camera.position);
                (ballRigRef.current.burstRing.material as THREE.MeshBasicMaterial).color.setHex(
                  phase.isGoal ? 0xfacc15 : phase.arcColor,
                );
                ballRigRef.current.burstRing.visible = true;
              }
              if (phase.showGuide && !phase.isDribbleCarry && !phase.isThrowHold) {
                ballRigRef.current.targetRing.position.set(phase.ballEnd.x, 0.03, phase.ballEnd.z);
                (ballRigRef.current.targetRing.material as THREE.MeshBasicMaterial).color.setHex(
                  phase.arcColor,
                );
                ballRigRef.current.targetRing.visible = true;
              } else {
                ballRigRef.current.targetRing.visible = false;
              }
            }
          }

          // Sample ball position first so BOTH teams react realistically to it!
          sampleSoccerBallArc(phase, localT, _ballPos, dims);

          const isPowerShot =
            Boolean(phase.isStraightShot) ||
            phase.actorPose === 'shoot_kick' ||
            phase.actorPose === 'cross_kick';

          let dribbleDx = 1;
          let dribbleDz = 0;
          if (phase.isDribbleCarry) {
            const vx = phase.ballEnd.x - phase.ballStart.x;
            const vz = phase.ballEnd.z - phase.ballStart.z;
            const len = Math.hypot(vx, vz) || 1;
            dribbleDx = vx / len;
            dribbleDz = vz / len;
          }

          // Find closest uninvolved Oranye outfield player to actively press the ball!
          const list = playersDataRef.current;
          const extraMap = new Map(
            (phase.extras ?? []).map((ex) => [ex.id, ex]),
          );
          let nearestPresserId: string | null = null;
          let nearestDist = Infinity;
          for (const p of list) {
            if (p.team !== 'oranye' || p.roleCode === 'GK') continue;
            if (p.id === phase.defenderId || p.id === phase.gkId || extraMap.has(p.id)) continue;
            const rig = playerRigsRef.current.get(p.id);
            const px = rig ? rig.group.position.x : p.x;
            const pz = rig ? rig.group.position.z : p.z;
            const d = Math.hypot(px - _ballPos.x, pz - _ballPos.z);
            if (d < nearestDist) {
              nearestDist = d;
              nearestPresserId = p.id;
            }
          }

          // Move EVERY athlete organically (scripted actors + dynamic team shape/pressing/marking!)
          for (const p of list) {
            const rig = playerRigsRef.current.get(p.id);
            if (!rig) continue;

            let tx = p.x;
            let tz = p.z;
            let pose: SoccerPoseType = p.roleCode === 'GK' ? 'gk_ready' : 'ready';
            let moveLambda = 4.2;

            const extraSpec = extraMap.get(p.id);
            if (p.id === phase.actorId) {
              pose = phase.actorPose;
              if (phase.isDribbleCarry) {
                tx = _ballPos.x - dribbleDx * 0.58;
                tz = _ballPos.z - dribbleDz * 0.58;
                moveLambda = 18;
              } else if (phase.actorMoveTo) {
                tx = phase.actorMoveTo.x;
                tz = phase.actorMoveTo.z;
                moveLambda = 8.5;
              }
            } else if (p.id === phase.receiverId) {
              pose = phase.receiverPose ?? 'ready';
              if (phase.receiverMoveTo) {
                tx = phase.receiverMoveTo.x;
                tz = phase.receiverMoveTo.z;
                moveLambda = 6.2;
              }
            } else if (p.id === phase.defenderId) {
              pose = phase.defenderPose ?? 'jockey';
              if (phase.defenderMoveTo) {
                tx = phase.defenderMoveTo.x;
                tz = phase.defenderMoveTo.z;
                moveLambda = 5.6;
              }
            } else if (p.id === phase.gkId) {
              pose = phase.gkPose ?? 'gk_ready';
              if (phase.gkMoveTo) {
                tx = phase.gkMoveTo.x;
                tz = phase.gkMoveTo.z;
                moveLambda = pose === 'gk_dive_left' || pose === 'gk_dive_right' ? 7.2 : 6.0;
              }
            } else if (extraSpec) {
              pose = extraSpec.pose;
              tx = extraSpec.moveTo.x;
              tz = extraSpec.moveTo.z;
              moveLambda = 4.8;
            } else {
              // Real live-match shifting, support runs, pressing & marking!
              const dyn = computeDynamicMatchTarget(
                p,
                list,
                _ballPos,
                dims,
                phase,
                nearestPresserId,
                ambientTimeRef.current,
              );
              tx = dyn.x;
              tz = dyn.z;
              pose = dyn.pose;
              moveLambda = dyn.lambda;
            }

            rig.group.position.x = THREE.MathUtils.damp(rig.group.position.x, tx, moveLambda, dt);
            rig.group.position.z = THREE.MathUtils.damp(rig.group.position.z, tz, moveLambda, dt);

            // Smooth shortest-angle facing
            let lookX = _ballPos.x;
            let lookZ = _ballPos.z;
            if (p.id === phase.actorId && phase.isThrowHold) {
              // Face straight onto the pitch during throw-in
              lookX = rig.group.position.x;
              lookZ = 0;
            } else if (p.id === phase.actorId && !phase.isDribbleCarry && pose !== 'celebrate') {
              lookX = phase.ballEnd.x;
              lookZ = phase.ballEnd.z;
            } else if (p.id === phase.actorId && phase.isDribbleCarry) {
              lookX = _ballPos.x + dribbleDx * 2;
              lookZ = _ballPos.z + dribbleDz * 2;
            } else if (pose === 'celebrate') {
              lookX = camera.position.x;
              lookZ = camera.position.z;
            }
            const dx = lookX - rig.group.position.x;
            const dz = lookZ - rig.group.position.z;
            const desiredYaw = dx * dx + dz * dz > 0.04 ? Math.atan2(dx, dz) : rig.baseFacingY;
            rig.bodyPivot.rotation.y = dampAngleY(rig.bodyPivot.rotation.y, desiredYaw, 8.8, dt);

            applySoccerAthletePose(rig, pose, localT, ambientTimeRef.current, dt);
          }

          // Animate soccer ball, spin, squash-stretch, comet trail & burst shockwave
          if (ballRigRef.current) {
            const bRig = ballRigRef.current;
            bRig.ball.position.copy(_ballPos);

            const impactFactor =
              !phase.isDribbleCarry && !phase.isThrowHold && localT < 0.14
                ? Math.sin((localT / 0.14) * Math.PI) * (isPowerShot ? 0.24 : 0.11)
                : 0;
            bRig.ball.scale.set(1 + impactFactor * 0.5, 1 - impactFactor, 1 + impactFactor * 0.5);

            const spinSpeed = phase.isThrowHold
              ? 0
              : isPowerShot
                ? 16
                : phase.isDribbleCarry
                  ? 9.5
                  : 8.0;
            bRig.ball.rotation.x += dt * spinSpeed * animSpeedRef.current;
            bRig.ball.rotation.z += dt * (spinSpeed * 0.42) * animSpeedRef.current;

            bRig.shadow.position.set(_ballPos.x, 0.022, _ballPos.z);
            const s = Math.max(0.32, 1.0 - _ballPos.y * 0.12);
            bRig.shadow.scale.set(s, s, 1);

            const trailStep = isPowerShot ? 0.048 : 0.026;
            for (let i = 0; i < bRig.trailOrbs.length; i++) {
              const orb = bRig.trailOrbs[i];
              const tt = localT - (i + 1) * trailStep;
              if (tt >= 0 && !phase.isDribbleCarry && !phase.isThrowHold) {
                sampleSoccerBallArc(phase, tt, _trailPos, dims);
                orb.position.copy(_trailPos);
                (orb.material as THREE.MeshBasicMaterial).color.setHex(phase.arcColor);
                orb.visible = true;
              } else {
                orb.visible = false;
              }
            }

            if (bRig.targetRing.visible) {
              const pulse = 0.9 + Math.sin(ambientTimeRef.current * 9) * 0.16;
              bRig.targetRing.scale.set(pulse, pulse, 1);
            }

            if (burstTimerRef.current > 0) {
              burstTimerRef.current = Math.max(0, burstTimerRef.current - dt);
              const k = 1 - burstTimerRef.current / 0.34;
              bRig.burstRing.scale.setScalar(
                phase.isGoal ? 0.8 + k * 3.4 : isPowerShot ? 0.7 + k * 2.5 : 0.6 + k * 1.9,
              );
              bRig.burstRing.lookAt(camera.position);
              (bRig.burstRing.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.88;
              if (burstTimerRef.current <= 0) bRig.burstRing.visible = false;
            }
          }

          if (goalCheerTimerRef.current > 0) {
            goalCheerTimerRef.current = Math.max(0, goalCheerTimerRef.current - dt);
            if (goalCheerTimerRef.current <= 0) goalCheerSideRef.current = null;
          }
          if (netRippleRef.current > 0) {
            netRippleRef.current = Math.max(0, netRippleRef.current - dt * 0.65);
          }
          const cheerEnergy = isPowerShot || goalCheerSideRef.current ? 1 : 0.25;
          arenaRef.current?.updateAmbient(
            ambientTimeRef.current,
            cheerEnergy,
            goalCheerSideRef.current,
            netRippleRef.current,
          );

          updateHighlightRings(
            phase.actorId,
            phase.receiverId ?? phase.gkId ?? phase.defenderId ?? null,
          );
          keepGoing = true;
        } else {
          updateHighlightRings(null, null);
        }

        const dampedMoving = controls.update();
        if (dampedMoving && !isSoftwareGl) keepGoing = true;

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (!disposed && !lost && (renderDirty || keepGoing)) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    requestRenderRef.current = requestRender;
    startCamTransitionRef.current = (preset: CameraPreset) => {
      const p = getCameraPreset(preset, dimsRef.current);
      camTransition = {
        pos: new THREE.Vector3(...p.pos),
        target: new THREE.Vector3(...p.target),
      };
      requestRender();
    };

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      camTransition = null;
    });

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      lost = true;
      setContextLost(true);
    };
    const onContextRestored = () => {
      lost = false;
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      _pointer.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      updatePointer(ev);
      _raycaster.setFromCamera(_pointer, camera);
      const hits = _raycaster.intersectObjects(hitProxiesRef.current, false);
      if (hits.length > 0) {
        const pid = hits[0].object.userData.playerId as string | undefined;
        if (!pid) return;
        if (isPlayingRef.current) {
          stopAnimation();
        }
        draggingIdRef.current = pid;
        dragStartScreenRef.current = { x: ev.clientX, y: ev.clientY };
        didDragMoveRef.current = false;
        controls.enabled = false;
        renderer.domElement.setPointerCapture(ev.pointerId);
        renderer.domElement.style.cursor = 'grabbing';

        setSelectedId(pid);
        requestRender();
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      const pid = draggingIdRef.current;
      updatePointer(ev);
      _raycaster.setFromCamera(_pointer, camera);

      if (!pid) {
        const hits = _raycaster.intersectObjects(hitProxiesRef.current, false);
        renderer.domElement.style.cursor = hits.length > 0 ? 'grab' : 'default';
        return;
      }

      if (dragStartScreenRef.current) {
        const dist = Math.hypot(
          ev.clientX - dragStartScreenRef.current.x,
          ev.clientY - dragStartScreenRef.current.y,
        );
        if (dist > 6) {
          didDragMoveRef.current = true;
          const rig = playerRigsRef.current.get(pid);
          if (rig) rig.group.position.y = 0.16;
        }
      }

      if (didDragMoveRef.current && _raycaster.ray.intersectPlane(_groundPlane, _intersect)) {
        const rig = playerRigsRef.current.get(pid);
        if (!rig) return;

        const maxX = dimsRef.current.halfLength - 0.6;
        const maxZ = dimsRef.current.halfWidth - 0.6;
        rig.group.position.x = THREE.MathUtils.clamp(_intersect.x, -maxX, maxX);
        rig.group.position.z = THREE.MathUtils.clamp(_intersect.z, -maxZ, maxZ);
        requestRender();
      }
    };

    const finishDrag = (ev: PointerEvent) => {
      const pid = draggingIdRef.current;
      if (!pid) return;
      draggingIdRef.current = null;
      dragStartScreenRef.current = null;
      controls.enabled = true;
      renderer.domElement.style.cursor = 'default';
      if (renderer.domElement.hasPointerCapture(ev.pointerId)) {
        renderer.domElement.releasePointerCapture(ev.pointerId);
      }

      const rig = playerRigsRef.current.get(pid);
      if (rig) {
        rig.group.position.y = 0;
        if (didDragMoveRef.current) {
          const nextX = Number(rig.group.position.x.toFixed(2));
          const nextZ = Number(rig.group.position.z.toFixed(2));
          setPlayers((prev) =>
            prev.map((p) => (p.id === pid ? { ...p, x: nextX, z: nextZ } : p)),
          );
        }
      }
      requestRender();
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', finishDrag);
    renderer.domElement.addEventListener('pointercancel', finishDrag);

    const ro = new ResizeObserver(() => {
      if (disposed) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', finishDrag);
      renderer.domElement.removeEventListener('pointercancel', finishDrag);
      controls.dispose();
      disposeObjectTree(scene);
      shadowTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [rebuildPlayerMeshes, rebuildDimensions, resetPlayersToHomeAndIdle, stopAnimation]);

  // Toggle dimension overlay visibility cleanly
  useEffect(() => {
    if (dimensionsGroupRef.current) {
      dimensionsGroupRef.current.visible = showDimensions;
      requestRenderRef.current();
    }
  }, [showDimensions]);

  const applyPitchAndFormat = (nextFormat: SoccerFormat, nextPitch: SoccerPitchSize) => {
    stopAnimation();
    setFormat(nextFormat);
    setPitchSize(nextPitch);
    pitchSizeRef.current = nextPitch;
    rebuildArena(nextPitch);
    rebuildDimensions(nextPitch, showDimensions);
    const fresh = buildSoccerFormation(nextFormat, nextPitch);
    setPlayers(fresh);
    playersDataRef.current = fresh;
    setSelectedId(null);
    rebuildPlayerMeshes(fresh);
    resetPlayersToHomeAndIdle();
    startCamTransitionRef.current(cameraPreset);
  };

  const handleChangeFormat = (next: SoccerFormat) => {
    applyPitchAndFormat(next, FORMAT_META[next].defaultPitch);
  };

  const handleChangePitchSize = (next: SoccerPitchSize) => {
    applyPitchAndFormat(format, next);
  };

  const handleReset = () => {
    stopAnimation();
    const fresh = buildSoccerFormation(format, pitchSize);
    setPlayers(fresh);
    playersDataRef.current = fresh;
    setSelectedId(null);
    rebuildPlayerMeshes(fresh);
    resetPlayersToHomeAndIdle();
    setCameraPreset('3d');
    startCamTransitionRef.current('3d');
  };

  const handlePreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    startCamTransitionRef.current(preset);
  };

  const handleSelectDrill = (next: SoccerDrillId) => {
    setDrill(next);
    drillRef.current = next;
    if (isPlaying) {
      startAnimation(next);
    }
  };

  const updateSelectedPlayer = (patch: Partial<Pick<SoccerPlayerData, 'customName' | 'roleCode'>>) => {
    if (!selectedId) return;
    if (patch.roleCode) {
      setGuideRoleCode(patch.roleCode);
    }
    setPlayers((prev) =>
      prev.map((p) => {
        if (p.id !== selectedId) return p;
        const updated: SoccerPlayerData = {
          ...p,
          customName: patch.customName !== undefined ? patch.customName : p.customName,
          roleCode: patch.roleCode ?? p.roleCode,
        };
        const rig = playerRigsRef.current.get(updated.id);
        if (rig) {
          refreshSoccerPlayerBadge(rig, updated);
          requestRenderRef.current();
        }
        return updated;
      }),
    );
  };

  const selectedPlayer = selectedId ? players.find((p) => p.id === selectedId) ?? null : null;
  const isRolePanelVisible = Boolean(selectedPlayer) || showRolePanel;
  const activeRoleCode: SoccerRoleCode = selectedPlayer ? selectedPlayer.roleCode : guideRoleCode;
  const activeRoleMeta = ROLE_MAP[activeRoleCode] ?? SOCCER_ROLES[0];
  const activeDrillMeta = SOCCER_DRILLS.find((d) => d.id === drill) ?? SOCCER_DRILLS[0];
  const fMeta = FORMAT_META[format];
  const pSpec = PITCH_SPECS[pitchSize];

  return (
    <div ref={rootRef} className="relative flex-1 w-full h-full overflow-hidden bg-[#C4D5DE] select-none">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0F172A]/90 text-white p-6 text-center">
          <p className="text-sm font-bold">
            Tampilan 3D sedang dipulihkan. Mohon tunggu sebentar atau muat ulang halaman.
          </p>
        </div>
      )}

      {/* Draggable Top-Left Pitch Spec & Live Tactical Caption Badge */}
      <DraggablePanel
        initialCorner="top-left"
        title="Stadion Sepak Bola 3D"
        subtitle="Geser"
        className="w-[min(300px,calc(100vw-24px))] sm:w-[min(345px,82vw)]"
        headerRight={
          <span className="px-2 py-0.5 rounded bg-emerald-600 text-[10px] font-bold">
            {pSpec.shortLabel} · {format}
          </span>
        }
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-200 font-medium">
            <span>{pSpec.summary}</span>
            <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
              <Users className="w-3 h-3" />
              {fMeta.total}
            </span>
          </div>
          {isPlaying && phaseBanner ? (
            <div className="pt-1.5 border-t border-white/15 space-y-0.5">
              <span className="inline-block px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-extrabold tracking-wide">
                {phaseBanner.label}
              </span>
              <p className="text-[11px] text-slate-100 font-medium leading-snug">
                {phaseBanner.caption}
              </p>
            </div>
          ) : (
            <div className="pt-1.5 border-t border-white/15 space-y-0.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-extrabold text-amber-300">
                  {activeDrillMeta.label}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-white/10 text-slate-200 text-[9.5px] font-bold">
                  {activeDrillMeta.tempo}
                </span>
              </div>
              <p className="text-[10.5px] text-slate-200 leading-snug">
                {activeDrillMeta.desc}
              </p>
            </div>
          )}
        </div>
      </DraggablePanel>

      {/* Draggable Player Editor + Role Explanation Panel (Top-Right) */}
      {isRolePanelVisible && (
        <DraggablePanel
          initialCorner="top-right"
          title={
            selectedPlayer
              ? `Edit Pemain · Tim ${selectedPlayer.team === 'biru' ? 'Biru' : 'Oranye'} #${selectedPlayer.number}`
              : 'Penjelasan Posisi Sepak Bola'
          }
          subtitle="Seret"
          className="w-[min(365px,92vw)] max-h-[min(68vh,540px)] flex flex-col"
          headerRight={
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                setShowRolePanel(false);
              }}
              className="inline-flex items-center gap-1 h-6 px-2 rounded bg-slate-700 hover:bg-rose-600 text-[10px] font-bold text-white cursor-pointer transition-colors"
            >
              <X className="w-3 h-3" />
              <span>{selectedPlayer ? 'Selesai' : 'Tutup'}</span>
            </button>
          }
        >
          <div className="space-y-2.5 overflow-y-auto max-h-[min(56vh,470px)] pr-0.5">
            {selectedPlayer && (
              <div className="flex items-center gap-2">
                <UserPen className="w-4 h-4 text-emerald-400 shrink-0" />
                <input
                  type="text"
                  maxLength={14}
                  value={selectedPlayer.customName}
                  onChange={(e) => updateSelectedPlayer({ customName: e.target.value })}
                  placeholder="Nama pemain (opsional, mis. Dimas)"
                  className="flex-1 h-8 px-2.5 rounded-lg bg-slate-800 border border-slate-600 text-xs font-semibold text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-400"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {SOCCER_ROLES.map((r) => {
                const active = activeRoleCode === r.code;
                return (
                  <button
                    key={r.code}
                    type="button"
                    title={r.desc}
                    onClick={() => {
                      if (selectedPlayer) {
                        updateSelectedPlayer({ roleCode: r.code });
                      } else {
                        setGuideRoleCode(r.code);
                      }
                    }}
                    className={`h-7 px-2.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>

            <div className="rounded-lg bg-slate-800/85 border border-slate-700 p-2.5 space-y-2 text-[11px] leading-relaxed">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{activeRoleMeta.label}</span>
                </span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                  {activeRoleMeta.code}
                </span>
              </div>

              <p className="text-slate-100 font-medium">{activeRoleMeta.desc}</p>

              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  Tugas Utama
                </div>
                <ul className="list-disc pl-4 space-y-0.5 text-slate-200">
                  {activeRoleMeta.duties.map((duty) => (
                    <li key={duty}>{duty}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-md bg-amber-500/12 border border-amber-400/30 px-2 py-1.5 text-amber-100">
                <span className="font-bold text-amber-300">Aturan: </span>
                {activeRoleMeta.ruleNote}
              </div>

              <div className="rounded-md bg-sky-500/12 border border-sky-400/30 px-2 py-1.5 text-sky-100">
                <span className="font-bold text-sky-300">Zona Ideal: </span>
                {activeRoleMeta.zoneTip}
              </div>
            </div>
          </div>
        </DraggablePanel>
      )}

      {/* Slim TV-Friendly Bottom Broadcast Dock (zero backdrop-blur over WebGL) */}
      {!dockOpen ? (
        <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => (isPlaying ? stopAnimation() : startAnimation())}
            className={`inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl text-xs font-extrabold shadow-lg cursor-pointer transition-colors ${
              isPlaying
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-emerald-500 hover:bg-emerald-600 text-slate-950'
            }`}
          >
            {isPlaying ? (
              <Square className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>{isPlaying ? 'Stop' : 'Putar'}</span>
          </button>
          <button
            type="button"
            onClick={() => setDockOpen(true)}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#0F172A]/92 hover:bg-slate-800 border border-white/15 text-white text-xs font-bold shadow-lg cursor-pointer"
          >
            <ChevronUp className="w-4 h-4" />
            <span>Kontrol</span>
          </button>
        </div>
      ) : (
        <div className="absolute bottom-2 left-2 right-2 sm:bottom-2.5 sm:left-3 sm:right-3 z-20 flex flex-col items-center gap-1.5 pointer-events-none">
          {/* Compact Floating Settings Popover */}
          {settingsOpen && (
            <div className="pointer-events-auto self-end w-[min(370px,94vw)] rounded-xl bg-[#0F172A]/96 border border-white/15 shadow-2xl p-3 text-white space-y-2.5">
              <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-300">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Pengaturan Stadion</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="p-1 rounded-md hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                  aria-label="Tutup pengaturan"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Ukuran Lapangan
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {(['mini', 'standar'] as SoccerPitchSize[]).map((ps) => (
                    <button
                      key={ps}
                      type="button"
                      onClick={() => handleChangePitchSize(ps)}
                      className={`h-8 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                        pitchSize === ps
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {PITCH_SPECS[ps].label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] text-slate-300 bg-slate-800/70 rounded-lg px-2.5 py-1.5">
                  <span>{pSpec.lengthLabel}</span>
                  <span>{pSpec.widthLabel}</span>
                  <span>{pSpec.goalWidthLabel}</span>
                  <span>{pSpec.goalHeightLabel}</span>
                  <span>{pSpec.penaltySpotLabel}</span>
                  <span>{pSpec.cornerLabel}</span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Jumlah Pemain
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['5v5', '7v7', '11v11'] as SoccerFormat[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => handleChangeFormat(f)}
                      className={`h-8 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        format === f
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {FORMAT_META[f].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Sudut Kamera
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: '3d', label: '3D TV' },
                      { id: 'atas', label: 'Atas' },
                      { id: 'samping', label: 'Samping' },
                      { id: 'gawang', label: 'Gawang' },
                    ] as const
                  ).map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => handlePreset(cam.id)}
                      className={`h-8 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                        cameraPreset === cam.id
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowLabels((v) => !v)}
                  className={`inline-flex items-center justify-center gap-1 h-8 rounded-lg text-[11px] font-bold cursor-pointer ${
                    showLabels
                      ? 'bg-emerald-500/25 border border-emerald-400/50 text-emerald-200'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  <Tag className="w-3.5 h-3.5" />
                  <span>{showLabels ? 'Label' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowDimensions((v) => !v)}
                  className={`inline-flex items-center justify-center gap-1 h-8 rounded-lg text-[11px] font-bold cursor-pointer ${
                    showDimensions
                      ? 'bg-emerald-500/25 border border-emerald-400/50 text-emerald-200'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  <Ruler className="w-3.5 h-3.5" />
                  <span>{showDimensions ? 'Ukuran' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center justify-center gap-1 h-8 rounded-lg bg-slate-800 hover:bg-rose-600/80 text-slate-200 hover:text-white text-[11px] font-bold cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          )}

          {/* Main Single-Row Widescreen Broadcast Strip */}
          <div className="pointer-events-auto max-w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-2xl bg-[#0F172A]/92 border border-white/15 shadow-2xl overflow-x-auto">
            {/* Left: Play / Stop + Speed */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => (isPlaying ? stopAnimation() : startAnimation())}
                className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors whitespace-nowrap ${
                  isPlaying
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-emerald-500 hover:bg-emerald-600 text-slate-950'
                }`}
              >
                {isPlaying ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
                <span>{isPlaying ? 'Stop' : 'Putar'}</span>
              </button>

              <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-800/90 border border-white/10">
                {([0.5, 1] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setAnimSpeed(sp)}
                    className={`h-8 px-2 rounded-md text-[11px] font-bold cursor-pointer ${
                      animSpeed === sp
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {sp}×
                  </button>
                ))}
              </div>
            </div>

            {/* Center: All 7 Soccer Drill Tabs (incl. Throw-In & Corner Kick!) */}
            <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-800/90 border border-white/10 shrink-0">
              {SOCCER_DRILLS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  title={d.desc}
                  onClick={() => handleSelectDrill(d.id)}
                  className={`h-8 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
                    drill === d.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {d.shortLabel}
                </button>
              ))}
            </div>

            {/* Right: Position Info, Settings Popover, Fullscreen TV, Hide Bar */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (isRolePanelVisible) {
                    setShowRolePanel(false);
                    setSelectedId(null);
                  } else {
                    setShowRolePanel(true);
                  }
                }}
                title="Penjelasan Posisi Sepak Bola"
                className={`inline-flex items-center gap-1 h-9 px-2.5 rounded-xl text-[11px] font-bold cursor-pointer whitespace-nowrap transition-colors ${
                  isRolePanelVisible
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800 text-slate-100 hover:bg-slate-700 border border-white/10'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Posisi</span>
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen((v) => !v)}
                title="Pengaturan Ukuran Lapangan, Formasi & Kamera"
                className={`inline-flex items-center gap-1 h-9 px-2.5 rounded-xl text-[11px] font-bold cursor-pointer whitespace-nowrap transition-colors ${
                  settingsOpen
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-100 hover:bg-slate-700 border border-white/10'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Atur</span>
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                title={isFullscreen ? 'Keluar Layar Penuh TV' : 'Mode Layar Penuh TV'}
                className="inline-flex items-center justify-center h-9 w-9 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-100 cursor-pointer"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  setDockOpen(false);
                }}
                title="Sembunyikan kontrol agar layar penuh bersih"
                className="inline-flex items-center justify-center h-9 w-9 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
