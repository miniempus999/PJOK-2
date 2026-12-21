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
  RotateCw,
  Ruler,
  Send,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Square,
  Tag,
  UserPen,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  buildFormation,
  COURT_DIMENSIONS,
  FEINT_META_MAP,
  FEINT_TECHNIQUES,
  NET_HEIGHTS,
  PASSING_META_MAP,
  PASSING_TECHNIQUES,
  PLAYER_ROLES,
  RALLY_MODES,
  ROLE_META_MAP,
  rotatePlayersClockwise,
  SERVE_META_MAP,
  SERVE_TECHNIQUES,
  SPIKE_META_MAP,
  SPIKE_TECHNIQUES,
  TEAM_FORMAT_META,
  type FeintTechniqueId,
  type NetCategory,
  type PassingTechniqueId,
  type PlayerRoleCode,
  type PlayerTokenData,
  type RallyMode,
  type ServeTechniqueId,
  type SpikeTechniqueId,
  type TeamFormat,
} from '../lib/courtData';
import { DraggablePanel } from './DraggablePanel';
import {
  buildAnimatedBallRig,
  buildCourtFloorGroup,
  buildDimensionOverlay,
  buildNetAssembly,
  buildPlayerToken,
  createShadowTexture,
  refreshPlayerBadge,
  type AnimatedBallRig,
  type NetAssembly,
  type PlayerAthleteRig,
} from '../lib/court3dBuilder';
import {
  applyAthletePose,
  buildRallySequence,
  dampAngleY,
  resolveTeamSeparation,
  sampleBallArc,
  type ActionPoseType,
  type RallyPhase,
  type RallySequence,
  type RallySubOptions,
} from '../lib/courtAnimation';
import {
  buildGymArenaGroup,
  buildSkyDome,
  type ArenaDynamicRefs,
} from '../lib/courtArenaBuilder';

type CameraPreset = '3d' | 'atas' | 'samping';

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  '3d': { pos: [17.8, 13.6, 21.8], target: [0, 0.7, -0.4] },
  atas: { pos: [0, 30, 2.2], target: [0, 0, -0.5] },
  samping: { pos: [22.2, 6.4, 0.2], target: [0, 1.2, -0.6] },
};

// Pre-allocated math helpers outside render/event loops
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _intersect = new THREE.Vector3();
const _ballPos = new THREE.Vector3();
const _trailPos = new THREE.Vector3();
const _beadDummy = new THREE.Object3D();

function updateArcBeads(phase: RallyPhase, bRig: AnimatedBallRig) {
  if (!phase.showGuide) {
    bRig.arcBeads.visible = false;
    return;
  }
  const n = bRig.arcBeadCount;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    sampleBallArc(phase, t, _trailPos);
    _beadDummy.position.copy(_trailPos);
    const pulse = phase.isStraightDrive
      ? 0.58 + (1 - Math.abs(t - 0.5) * 0.4) * 0.2
      : 0.8 + Math.sin(t * Math.PI) * 0.45;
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

export function Court3DView() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [format, setFormat] = useState<TeamFormat>('6v6');
  const [netCategory, setNetCategory] = useState<NetCategory>('putra');
  const [showDimensions, setShowDimensions] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [dockOpen, setDockOpen] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('3d');
  const [players, setPlayers] = useState<PlayerTokenData[]>(() => buildFormation('6v6'));
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Rally animation UI state
  const [rallyMode, setRallyMode] = useState<RallyMode>('reli');
  const [serveTechnique, setServeTechnique] = useState<ServeTechniqueId>('atas');
  const [passingTechnique, setPassingTechnique] = useState<PassingTechniqueId>('bawah');
  const [spikeTechnique, setSpikeTechnique] = useState<SpikeTechniqueId>('open');
  const [feintTechnique, setFeintTechnique] = useState<FeintTechniqueId>('tip_dink');
  const [showRolePanel, setShowRolePanel] = useState(false);
  const [guideRoleCode, setGuideRoleCode] = useState<PlayerRoleCode>('L');
  const [isPlaying, setIsPlaying] = useState(false);
  const [animSpeed, setAnimSpeed] = useState<0.5 | 1>(1);
  const [phaseBanner, setPhaseBanner] = useState<{ label: string; caption: string } | null>(null);

  // Imperative Three.js refs
  const sceneRef = useRef<THREE.Scene | null>(null);
  const netRef = useRef<NetAssembly | null>(null);
  const arenaRef = useRef<ArenaDynamicRefs | null>(null);
  const playersGroupRef = useRef<THREE.Group | null>(null);
  const dimensionsGroupRef = useRef<THREE.Group | null>(null);
  const ballRigRef = useRef<AnimatedBallRig | null>(null);
  const shadowTexRef = useRef<THREE.CanvasTexture | null>(null);
  const playerRigsRef = useRef<Map<string, PlayerAthleteRig>>(new Map());
  const hitProxiesRef = useRef<THREE.Mesh[]>([]);
  const playersDataRef = useRef<PlayerTokenData[]>(players);
  const requestRenderRef = useRef<() => void>(() => {});
  const startCamTransitionRef = useRef<(preset: CameraPreset) => void>(() => {});
  const draggingIdRef = useRef<string | null>(null);
  const dragStartScreenRef = useRef<{ x: number; y: number } | null>(null);
  const didDragMoveRef = useRef(false);

  // Animation playback refs
  const isPlayingRef = useRef(false);
  const animSpeedRef = useRef<number>(1);
  const sequenceRef = useRef<RallySequence | null>(null);
  const seqTimeRef = useRef(0);
  const lastPhaseIdxRef = useRef(-1);
  const ambientTimeRef = useRef(0);
  const scoreBiruRef = useRef(0);
  const scoreOranyeRef = useRef(0);
  const pointCheerSideRef = useRef<'biru' | 'oranye' | null>(null);
  const pointCheerTimerRef = useRef(0);
  const burstTimerRef = useRef(0);
  const selectedIdRef = useRef<string | null>(null);
  const netCategoryRef = useRef<NetCategory>(netCategory);
  const rallyModeRef = useRef<RallyMode>(rallyMode);
  const serveTechniqueRef = useRef<ServeTechniqueId>(serveTechnique);
  const passingTechniqueRef = useRef<PassingTechniqueId>(passingTechnique);
  const spikeTechniqueRef = useRef<SpikeTechniqueId>(spikeTechnique);
  const feintTechniqueRef = useRef<FeintTechniqueId>(feintTechnique);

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
    netCategoryRef.current = netCategory;
  }, [netCategory]);
  useEffect(() => {
    rallyModeRef.current = rallyMode;
  }, [rallyMode]);
  useEffect(() => {
    serveTechniqueRef.current = serveTechnique;
  }, [serveTechnique]);
  useEffect(() => {
    passingTechniqueRef.current = passingTechnique;
  }, [passingTechnique]);
  useEffect(() => {
    spikeTechniqueRef.current = spikeTechnique;
  }, [spikeTechnique]);
  useEffect(() => {
    feintTechniqueRef.current = feintTechnique;
  }, [feintTechnique]);

  const showLabelsRef = useRef(showLabels);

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

  const rebuildPlayerMeshes = useCallback((list: PlayerTokenData[]) => {
    const group = playersGroupRef.current;
    const shadowTex = shadowTexRef.current;
    if (!group || !shadowTex) return;

    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      disposeObjectTree(child);
    }

    const map = new Map<string, PlayerAthleteRig>();
    const proxies: THREE.Mesh[] = [];

    for (const p of list) {
      const rig = buildPlayerToken(p, shadowTex);
      rig.badgeSprite.visible = showLabelsRef.current;
      applyAthletePose(rig, 'idle', 0, 0, 0.5);
      group.add(rig.group);
      map.set(p.id, rig);
      proxies.push(rig.hitProxy);
    }

    playerRigsRef.current = map;
    hitProxiesRef.current = proxies;
    requestRenderRef.current();
  }, []);

  const rebuildDimensions = useCallback((cat: NetCategory, visible: boolean) => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (dimensionsGroupRef.current) {
      scene.remove(dimensionsGroupRef.current);
      disposeObjectTree(dimensionsGroupRef.current);
      dimensionsGroupRef.current = null;
    }
    const dim = buildDimensionOverlay(cat);
    dim.visible = visible;
    scene.add(dim);
    dimensionsGroupRef.current = dim;
    requestRenderRef.current();
  }, []);

  const resetPlayersToHomeAndIdle = useCallback(() => {
    const list = playersDataRef.current;
    for (const p of list) {
      const rig = playerRigsRef.current.get(p.id);
      if (rig) {
        rig.group.position.set(p.x, 0, p.z);
        rig.bodyPivot.position.y = 0;
        rig.bodyPivot.rotation.y = rig.baseFacingY;
        applyAthletePose(rig, 'idle', 0, ambientTimeRef.current, 0.5);
      }
    }
    const bRig = ballRigRef.current;
    if (bRig) {
      bRig.arcBeads.visible = false;
      bRig.targetRing.visible = false;
      bRig.burstRing.visible = false;
      bRig.ball.scale.set(1, 1, 1);
      for (const orb of bRig.trailOrbs) orb.visible = false;
      const server = list.find((p) => p.team === 'biru' && (p.roleCode === 'SV' || p.roleCode === 'S')) ?? list[0];
      if (server) {
        bRig.ball.position.set(server.x - 0.14, 1.34, server.z - 0.34);
        bRig.shadow.position.set(server.x - 0.14, 0.02, server.z - 0.34);
        bRig.shadow.scale.set(0.85, 0.85, 1);
      }
    }
    pointCheerSideRef.current = null;
    pointCheerTimerRef.current = 0;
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

  const startAnimation = useCallback(
    (overrideMode?: RallyMode, overrideOpts?: RallySubOptions) => {
      const modeToPlay = overrideMode ?? rallyModeRef.current;
      const options: RallySubOptions = {
        serve: overrideOpts?.serve ?? serveTechniqueRef.current,
        passing: overrideOpts?.passing ?? passingTechniqueRef.current,
        spike: overrideOpts?.spike ?? spikeTechniqueRef.current,
        feint: overrideOpts?.feint ?? feintTechniqueRef.current,
      };
      const seq = buildRallySequence(
        modeToPlay,
        playersDataRef.current,
        NET_HEIGHTS[netCategoryRef.current].height,
        options,
      );
      if (!seq) return;
      sequenceRef.current = seq;
      seqTimeRef.current = 0;
      lastPhaseIdxRef.current = -1;
      isPlayingRef.current = true;
      setIsPlaying(true);
      setSelectedId(null);
      requestRenderRef.current();
    },
    [],
  );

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
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.82;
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
    scene.background = new THREE.Color(0x8ea9c4);
    scene.fog = new THREE.Fog(0x9bb3c9, 48, 102);
    scene.environmentIntensity = 0.42;
    sceneRef.current = scene;

    // Calm late-afternoon sports pavilion sky dome (comfortable on eyes)
    scene.add(buildSkyDome());

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 180);
    camera.position.set(...CAMERA_PRESETS['3d'].pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.target.set(...CAMERA_PRESETS['3d'].target);
    controls.minDistance = 7;
    controls.maxDistance = 48;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.update();

    const hemi = new THREE.HemisphereLight(0x9fb8d1, 0x5c4b3b, 0.52);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xf5e8d0, 1.25);
    key.position.set(16, 26, 18);
    if (!isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.camera.left = -22;
      key.shadow.camera.right = 22;
      key.shadow.camera.top = 24;
      key.shadow.camera.bottom = -24;
      key.shadow.camera.near = 4;
      key.shadow.camera.far = 68;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.025;
    }
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x93b4d8, 0.42);
    rim.position.set(-18, 14, -18);
    scene.add(rim);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Rich surrounding Indonesian school volleyball arena
    const arena = buildGymArenaGroup(maxAniso);
    arenaRef.current = arena;
    scene.add(arena.group);

    scene.add(buildCourtFloorGroup(maxAniso));

    const netAssembly = buildNetAssembly(maxAniso, NET_HEIGHTS.putra.height);
    netRef.current = netAssembly;
    scene.add(netAssembly.group);

    const shadowTex = createShadowTexture();
    shadowTexRef.current = shadowTex;

    const ballRig = buildAnimatedBallRig(shadowTex);
    ballRigRef.current = ballRig;
    scene.add(ballRig.group);

    const pGroup = new THREE.Group();
    playersGroupRef.current = pGroup;
    scene.add(pGroup);

    rebuildPlayerMeshes(playersDataRef.current);
    resetPlayersToHomeAndIdle();
    rebuildDimensions('putra', true);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let camTransition: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
    let lastTs = performance.now();

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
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
          rig.ring.scale.set(1.26, 1.26, 1);
        } else if (id === activeB) {
          mat.opacity = 0.9;
          rig.ring.scale.set(1.16, 1.16, 1);
        } else {
          mat.opacity = 0.52;
          rig.ring.scale.set(1, 1, 1);
        }
      });
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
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

        // Advance volleyball rally choreography
        const seq = sequenceRef.current;
        if (isPlayingRef.current && seq && seq.phases.length > 0) {
          ambientTimeRef.current += dt;
          const prevSeqTime = seqTimeRef.current;
          seqTimeRef.current = (seqTimeRef.current + dt * animSpeedRef.current) % seq.totalDuration;
          // Wrap-around forces phase-0 re-entry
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

            if (phase.isPointEnd === 'biru') {
              scoreBiruRef.current = (scoreBiruRef.current + 1) % 26;
              pointCheerSideRef.current = 'biru';
              pointCheerTimerRef.current = 1.6;
            } else if (phase.isPointEnd === 'oranye') {
              scoreOranyeRef.current = (scoreOranyeRef.current + 1) % 26;
              pointCheerSideRef.current = 'oranye';
              pointCheerTimerRef.current = 1.6;
            }
            arenaRef.current?.updateScoreboard(
              scoreBiruRef.current,
              scoreOranyeRef.current,
              phase.label,
            );

            if (ballRigRef.current) {
              updateArcBeads(phase, ballRigRef.current);
              // Trigger crisp contact shockwave burst right at ballStart!
              if (!phase.isToss && !phase.bounceFloor) {
                burstTimerRef.current = 0.34;
                ballRigRef.current.burstRing.position.set(
                  phase.ballStart.x,
                  phase.ballStart.y,
                  phase.ballStart.z,
                );
                ballRigRef.current.burstRing.lookAt(camera.position);
                (ballRigRef.current.burstRing.material as THREE.MeshBasicMaterial).color.setHex(
                  phase.arcColor,
                );
                ballRigRef.current.burstRing.visible = true;
              }
              // Position floor landing target ring
              if (phase.showGuide && !phase.bounceFloor) {
                ballRigRef.current.targetRing.position.set(phase.ballEnd.x, 0.025, phase.ballEnd.z);
                (ballRigRef.current.targetRing.material as THREE.MeshBasicMaterial).color.setHex(
                  phase.arcColor,
                );
                ballRigRef.current.targetRing.visible = true;
              } else {
                ballRigRef.current.targetRing.visible = false;
              }
            }
          }

          // Sample current ball position first so every player smoothly faces it
          sampleBallArc(phase, localT, _ballPos);

          // Compute desired targets + separate teammates so nobody ever overlaps
          const list = playersDataRef.current;
          const targetMap = new Map<string, { x: number; z: number }>();
          const lockedIds = new Set<string>();
          const poseMap = new Map<string, { pose: ActionPoseType; isReceiver: boolean }>();

          for (const p of list) {
            let tx = p.x;
            let tz = p.z;
            let pose: ActionPoseType = 'ready';
            let isReceiver = false;

            if (p.id === phase.actorId) {
              pose = phase.actorPose;
              if (phase.actorMoveTo) {
                tx = phase.actorMoveTo.x;
                tz = phase.actorMoveTo.z;
                lockedIds.add(p.id);
              }
            } else if (p.id === phase.receiverId) {
              pose = phase.receiverPose ?? 'ready';
              isReceiver = true;
              if (phase.receiverMoveTo) {
                tx = phase.receiverMoveTo.x;
                tz = phase.receiverMoveTo.z;
                lockedIds.add(p.id);
              }
            } else if (p.id === phase.blockerId) {
              pose = phase.blockerPose ?? 'block_prep';
              if (phase.blockerMoveTo) {
                tx = phase.blockerMoveTo.x;
                tz = phase.blockerMoveTo.z;
                lockedIds.add(p.id);
              }
            } else if (p.id === phase.decoyId) {
              pose = phase.decoyPose ?? 'fake_jump';
              if (phase.decoyMoveTo) {
                tx = phase.decoyMoveTo.x;
                tz = phase.decoyMoveTo.z;
                lockedIds.add(p.id);
              }
            }

            targetMap.set(p.id, { x: tx, z: tz });
            poseMap.set(p.id, { pose, isReceiver });
          }

          resolveTeamSeparation(list, targetMap, lockedIds, 1.65);

          for (const p of list) {
            const rig = playerRigsRef.current.get(p.id);
            const tgt = targetMap.get(p.id);
            const metaPose = poseMap.get(p.id);
            if (!rig || !tgt || !metaPose) continue;

            // Active actors glide swiftly into place so hands ALWAYS match ball contact!
            const moveLambda = lockedIds.has(p.id) ? 9.5 : 4.2;
            rig.group.position.x = THREE.MathUtils.damp(rig.group.position.x, tgt.x, moveLambda, dt);
            rig.group.position.z = THREE.MathUtils.damp(rig.group.position.z, tgt.z, moveLambda, dt);

            // Smooth shortest-angle facing toward ball (or target when setting/serving)
            let lookX = _ballPos.x;
            let lookZ = _ballPos.z;
            if (p.id === phase.actorId && !phase.isToss && !phase.bounceFloor) {
              lookX = phase.ballEnd.x;
              lookZ = phase.ballEnd.z;
            }
            const dx = lookX - rig.group.position.x;
            const dz = lookZ - rig.group.position.z;
            const desiredYaw =
              dx * dx + dz * dz > 0.04 ? Math.atan2(dx, dz) : rig.baseFacingY;
            rig.bodyPivot.rotation.y = dampAngleY(rig.bodyPivot.rotation.y, desiredYaw, 8.5, dt);

            applyAthletePose(
              rig,
              metaPose.pose,
              localT,
              ambientTimeRef.current,
              dt,
              metaPose.isReceiver,
            );
          }

          // Animate ball smoothly along continuous path (straight laser drive or arc) + spin + squash-stretch + comet trail
          const isAttackDrive =
            Boolean(phase.isStraightDrive) ||
            phase.actorPose === 'smash' ||
            phase.actorPose === 'jump_serve';

          if (ballRigRef.current) {
            const bRig = ballRigRef.current;
            bRig.ball.position.copy(_ballPos);

            // Subtle tactile squash & stretch at impact on fast hits
            const impactFactor =
              !phase.isToss && !phase.bounceFloor && localT < 0.14
                ? Math.sin((localT / 0.14) * Math.PI) * (isAttackDrive ? 0.22 : 0.11)
                : 0;
            bRig.ball.scale.set(1 + impactFactor * 0.5, 1 - impactFactor, 1 + impactFactor * 0.5);

            const spinSpeed = isAttackDrive
              ? 14.5
              : phase.floatWobble
                ? 1.4
                : phase.isToss
                  ? 2.8
                  : 7.0;
            bRig.ball.rotation.x += dt * spinSpeed * animSpeedRef.current;
            bRig.ball.rotation.z += dt * (spinSpeed * 0.35) * animSpeedRef.current;

            bRig.shadow.position.set(_ballPos.x, 0.02, _ballPos.z);
            const s = Math.max(0.32, 1.08 - _ballPos.y * 0.11);
            bRig.shadow.scale.set(s, s, 1);

            // Update comet trail orbs strictly behind current localT (crisp longer streak on straight smash!)
            const trailStep = isAttackDrive ? 0.044 : 0.028;
            for (let i = 0; i < bRig.trailOrbs.length; i++) {
              const orb = bRig.trailOrbs[i];
              const tt = localT - (i + 1) * trailStep;
              if (tt >= 0 && !phase.isToss) {
                sampleBallArc(phase, tt, _trailPos);
                orb.position.copy(_trailPos);
                (orb.material as THREE.MeshBasicMaterial).color.setHex(phase.arcColor);
                orb.visible = true;
              } else {
                orb.visible = false;
              }
            }

            // Pulse target ring gently
            if (bRig.targetRing.visible) {
              const pulse = 0.92 + Math.sin(ambientTimeRef.current * 9) * 0.16;
              bRig.targetRing.scale.set(pulse, pulse, 1);
            }

            // Animate contact burst shockwave
            if (burstTimerRef.current > 0) {
              burstTimerRef.current = Math.max(0, burstTimerRef.current - dt);
              const k = 1 - burstTimerRef.current / 0.34;
              bRig.burstRing.scale.setScalar(isAttackDrive ? 0.7 + k * 2.5 : 0.65 + k * 2.0);
              bRig.burstRing.lookAt(camera.position);
              (bRig.burstRing.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85;
              if (burstTimerRef.current <= 0) bRig.burstRing.visible = false;
            }
          }

          // Cheer spectators during smash/point moments!
          if (pointCheerTimerRef.current > 0) {
            pointCheerTimerRef.current = Math.max(0, pointCheerTimerRef.current - dt);
            if (pointCheerTimerRef.current <= 0) pointCheerSideRef.current = null;
          }
          const cheerEnergy = isAttackDrive || phase.isPointEnd ? 1 : 0.25;
          arenaRef.current?.updateAmbient(
            ambientTimeRef.current,
            cheerEnergy,
            pointCheerSideRef.current,
          );

          updateHighlightRings(
            phase.actorId,
            phase.receiverId ?? phase.blockerId ?? phase.decoyId ?? null,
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
          if (!disposed && (renderDirty || keepGoing)) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    requestRenderRef.current = requestRender;
    startCamTransitionRef.current = (preset: CameraPreset) => {
      const p = CAMERA_PRESETS[preset];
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
        const data = playersDataRef.current.find((p) => p.id === pid);
        const rig = playerRigsRef.current.get(pid);
        if (!data || !rig) return;

        const maxX = COURT_DIMENSIONS.halfWidth + 2.2;
        const maxZ = COURT_DIMENSIONS.halfLength + 2.6;
        const clampedX = THREE.MathUtils.clamp(_intersect.x, -maxX, maxX);
        const clampedZ =
          data.team === 'biru'
            ? THREE.MathUtils.clamp(_intersect.z, 0.75, maxZ)
            : THREE.MathUtils.clamp(_intersect.z, -maxZ, -0.75);

        rig.group.position.x = clampedX;
        rig.group.position.z = clampedZ;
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

  // Update net height + dimension callout when toggled
  useEffect(() => {
    netRef.current?.setHeight(NET_HEIGHTS[netCategory].height);
    rebuildDimensions(netCategory, showDimensions);
    if (isPlayingRef.current) {
      startAnimation(rallyModeRef.current);
    }
  }, [netCategory, showDimensions, rebuildDimensions, startAnimation]);

  const handleChangeFormat = (next: TeamFormat) => {
    stopAnimation();
    setFormat(next);
    const fresh = buildFormation(next);
    setPlayers(fresh);
    setSelectedId(null);
    rebuildPlayerMeshes(fresh);
    resetPlayersToHomeAndIdle();
  };

  const handleRotateClockwise = () => {
    stopAnimation();
    setPlayers((prev) => {
      const next = rotatePlayersClockwise(prev);
      playersDataRef.current = next;
      rebuildPlayerMeshes(next);
      resetPlayersToHomeAndIdle();
      return next;
    });
  };

  const handleReset = () => {
    stopAnimation();
    const fresh = buildFormation(format);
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

  const handleSelectRallyMode = (mode: RallyMode) => {
    setRallyMode(mode);
    rallyModeRef.current = mode;
    if (isPlaying) {
      startAnimation(mode);
    }
  };

  const handleSelectServeTechnique = (tech: ServeTechniqueId) => {
    setServeTechnique(tech);
    serveTechniqueRef.current = tech;
    setRallyMode('servis');
    rallyModeRef.current = 'servis';
    startAnimation('servis', { serve: tech });
  };

  const handleSelectPassingTechnique = (tech: PassingTechniqueId) => {
    setPassingTechnique(tech);
    passingTechniqueRef.current = tech;
    setRallyMode('passing');
    rallyModeRef.current = 'passing';
    startAnimation('passing', { passing: tech });
  };

  const handleSelectSpikeTechnique = (tech: SpikeTechniqueId) => {
    setSpikeTechnique(tech);
    spikeTechniqueRef.current = tech;
    setRallyMode('smash');
    rallyModeRef.current = 'smash';
    startAnimation('smash', { spike: tech });
  };

  const handleSelectFeintTechnique = (tech: FeintTechniqueId) => {
    setFeintTechnique(tech);
    feintTechniqueRef.current = tech;
    setRallyMode('tipuan');
    rallyModeRef.current = 'tipuan';
    startAnimation('tipuan', { feint: tech });
  };

  const updateSelectedPlayer = (patch: Partial<Pick<PlayerTokenData, 'customName' | 'roleCode'>>) => {
    if (!selectedId) return;
    if (patch.roleCode) {
      setGuideRoleCode(patch.roleCode);
    }
    setPlayers((prev) =>
      prev.map((p) => {
        if (p.id !== selectedId) return p;
        const roleMeta = patch.roleCode ? ROLE_META_MAP[patch.roleCode] : null;
        const updated: PlayerTokenData = {
          ...p,
          customName: patch.customName !== undefined ? patch.customName : p.customName,
          roleCode: roleMeta ? roleMeta.code : p.roleCode,
          role: roleMeta ? roleMeta.label : p.role,
          roleFull: roleMeta ? `${roleMeta.label} — ${roleMeta.desc}` : p.roleFull,
          isLibero: roleMeta ? Boolean(roleMeta.isLibero) : p.isLibero,
        };
        const rig = playerRigsRef.current.get(updated.id);
        if (rig) {
          refreshPlayerBadge(rig, updated);
          requestRenderRef.current();
        }
        return updated;
      }),
    );
  };

  const selectedPlayer = selectedId ? players.find((p) => p.id === selectedId) ?? null : null;
  const isRolePanelVisible = Boolean(selectedPlayer) || showRolePanel;
  const activeRoleCode: PlayerRoleCode = selectedPlayer ? selectedPlayer.roleCode : guideRoleCode;
  const activeRoleMeta = ROLE_META_MAP[activeRoleCode] ?? PLAYER_ROLES[0];
  const activeServeMeta = SERVE_META_MAP[serveTechnique];
  const activePassingMeta = PASSING_META_MAP[passingTechnique];
  const activeSpikeMeta = SPIKE_META_MAP[spikeTechnique];
  const activeFeintMeta = FEINT_META_MAP[feintTechnique];
  const meta = TEAM_FORMAT_META[format];

  const activeTechniqueMeta =
    rallyMode === 'servis'
      ? activeServeMeta
      : rallyMode === 'passing'
        ? activePassingMeta
        : rallyMode === 'smash'
          ? activeSpikeMeta
          : rallyMode === 'tipuan'
            ? activeFeintMeta
            : null;

  return (
    <div ref={rootRef} className="relative flex-1 w-full h-full overflow-hidden bg-[#8EA9C4] select-none">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Draggable Top-Left Court Spec & Live Rally Caption Badge (compact for TV) */}
      <DraggablePanel
        initialCorner="top-left"
        title="Lapangan Voli 3D"
        subtitle="Geser"
        className="w-[min(280px,calc(100vw-24px))] sm:w-[min(320px,80vw)]"
        headerRight={
          <span className="px-2 py-0.5 rounded bg-[#0284C7] text-[10px] font-bold">
            {meta.label}
          </span>
        }
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-200 font-medium">
            <span>18 × 9 m</span>
            <span>Serang 3 m</span>
            <span>Net {NET_HEIGHTS[netCategory].short}</span>
            <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
              <Users className="w-3 h-3" />
              {meta.total}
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
          ) : activeTechniqueMeta ? (
            <div className="pt-1.5 border-t border-white/15 space-y-0.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-extrabold text-amber-300">
                  {activeTechniqueMeta.label}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-white/10 text-slate-200 text-[9.5px] font-bold">
                  {activeTechniqueMeta.tempo}
                </span>
              </div>
              <p className="text-[10.5px] text-slate-200 leading-snug">
                {activeTechniqueMeta.desc}
              </p>
            </div>
          ) : (
            <p className="text-[10px] text-slate-300 leading-snug">
              Klik pemain untuk info posisi & ganti nama · Seret untuk geser
            </p>
          )}
        </div>
      </DraggablePanel>

      {/* Draggable Player Editor + Position Explanation Panel (default Top-Right, never blocking court center!) */}
      {isRolePanelVisible && (
        <DraggablePanel
          initialCorner="top-right"
          title={
            selectedPlayer
              ? `Edit Pemain · Tim ${selectedPlayer.team === 'biru' ? 'Biru' : 'Oranye'} #${selectedPlayer.number}`
              : 'Penjelasan Posisi Pemain'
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
            {/* Optional Player Name Editor when a specific athlete is clicked */}
            {selectedPlayer && (
              <div className="flex items-center gap-2">
                <UserPen className="w-4 h-4 text-sky-400 shrink-0" />
                <input
                  type="text"
                  maxLength={14}
                  value={selectedPlayer.customName}
                  onChange={(e) => updateSelectedPlayer({ customName: e.target.value })}
                  placeholder="Nama pemain (opsional, mis. Budi)"
                  className="flex-1 h-8 px-2.5 rounded-lg bg-slate-800 border border-slate-600 text-xs font-semibold text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
                />
              </div>
            )}

            {/* Role selector chips (edits player role if selected, or switches guide tab) */}
            <div className="flex flex-wrap items-center gap-1.5">
              {PLAYER_ROLES.map((r) => {
                const active = activeRoleCode === r.code;
                return (
                  <button
                    key={r.code}
                    type="button"
                    title={r.desc}
                    onClick={() => {
                      if (selectedPlayer) {
                        updateSelectedPlayer({ roleCode: r.code as PlayerRoleCode });
                      } else {
                        setGuideRoleCode(r.code as PlayerRoleCode);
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

            {/* Dedicated Position Explanation Column */}
            <div className="rounded-lg bg-slate-800/85 border border-slate-700 p-2.5 space-y-2 text-[11px] leading-relaxed">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{activeRoleMeta.label}</span>
                </span>
                <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                  {activeRoleMeta.code}
                </span>
              </div>

              <p className="text-slate-100 font-medium">
                {activeRoleMeta.detailedDesc}
              </p>

              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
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

      {/* Slim TV-Friendly Bottom Broadcast Dock */}
      {!dockOpen ? (
        <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => (isPlaying ? stopAnimation() : startAnimation())}
            className={`inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl text-xs font-extrabold shadow-lg cursor-pointer transition-colors ${
              isPlaying
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
          >
            {isPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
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
          {/* Compact Floating Settings Popover (Format, Net, Camera, Rotation, Labels, Size, Reset) */}
          {settingsOpen && (
            <div className="pointer-events-auto self-end w-[min(360px,94vw)] rounded-xl bg-[#0F172A]/96 border border-white/15 shadow-2xl p-3 text-white space-y-2.5">
              <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-sky-300">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Pengaturan Lapangan</span>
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
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Formasi Tim</div>
                <div className="grid grid-cols-3 gap-1">
                  {(['6v6', '4v4', '2v2'] as TeamFormat[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => handleChangeFormat(f)}
                      className={`h-8 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        format === f
                          ? 'bg-[#0284C7] text-white'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {TEAM_FORMAT_META[f].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Tinggi Net</div>
                <div className="grid grid-cols-2 gap-1">
                  {(['putra', 'putri', 'sd_putra', 'sd_putri'] as NetCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      title={NET_HEIGHTS[cat].label}
                      onClick={() => setNetCategory(cat)}
                      className={`h-8 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                        netCategory === cat
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {NET_HEIGHTS[cat].short}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Sudut Kamera</div>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    { id: '3d', label: '3D TV' },
                    { id: 'atas', label: 'Atas' },
                    { id: 'samping', label: 'Samping' },
                  ] as const).map((cam) => (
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

              <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/10">
                <button
                  type="button"
                  onClick={handleRotateClockwise}
                  className="inline-flex items-center justify-center gap-1.5 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Putar Posisi</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowLabels((v) => !v)}
                  className={`inline-flex items-center justify-center gap-1.5 h-8 rounded-lg text-[11px] font-bold cursor-pointer ${
                    showLabels
                      ? 'bg-sky-500/25 border border-sky-400/50 text-sky-200'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  <Tag className="w-3.5 h-3.5" />
                  <span>Label: {showLabels ? 'Ya' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowDimensions((v) => !v)}
                  className={`inline-flex items-center justify-center gap-1.5 h-8 rounded-lg text-[11px] font-bold cursor-pointer ${
                    showDimensions
                      ? 'bg-sky-500/25 border border-sky-400/50 text-sky-200'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  <Ruler className="w-3.5 h-3.5" />
                  <span>Ukuran: {showDimensions ? 'Ya' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center justify-center gap-1.5 h-8 rounded-lg bg-slate-800 hover:bg-rose-600/80 text-slate-200 hover:text-white text-[11px] font-bold cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          )}

          {/* Optional Single-Line Technique Chip Strip (only when Servis / Passing / Spike / Tipuan is active) */}
          {rallyMode === 'servis' && (
            <div className="pointer-events-auto max-w-full overflow-x-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0F172A]/90 border border-sky-400/35 shadow-lg">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-sky-300 shrink-0 pr-1">
                <Send className="w-3.5 h-3.5" />
                <span>Servis:</span>
              </span>
              {SERVE_TECHNIQUES.map((st) => {
                const active = serveTechnique === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    title={`${st.label} — ${st.desc}`}
                    onClick={() => handleSelectServeTechnique(st.id)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-sky-500 text-white'
                        : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {st.shortLabel}
                  </button>
                );
              })}
            </div>
          )}

          {rallyMode === 'passing' && (
            <div className="pointer-events-auto max-w-full overflow-x-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0F172A]/90 border border-emerald-400/35 shadow-lg">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-300 shrink-0 pr-1">
                <Shield className="w-3.5 h-3.5" />
                <span>Passing:</span>
              </span>
              {PASSING_TECHNIQUES.map((pt) => {
                const active = passingTechnique === pt.id;
                return (
                  <button
                    key={pt.id}
                    type="button"
                    title={`${pt.label} — ${pt.desc}`}
                    onClick={() => handleSelectPassingTechnique(pt.id)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {pt.shortLabel}
                  </button>
                );
              })}
            </div>
          )}

          {rallyMode === 'smash' && (
            <div className="pointer-events-auto max-w-full overflow-x-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0F172A]/90 border border-orange-400/35 shadow-lg">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-orange-300 shrink-0 pr-1">
                <Zap className="w-3.5 h-3.5" />
                <span>Spike:</span>
              </span>
              {SPIKE_TECHNIQUES.map((st) => {
                const active = spikeTechnique === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    title={`${st.label} — ${st.desc}`}
                    onClick={() => handleSelectSpikeTechnique(st.id)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-orange-500 text-white'
                        : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {st.shortLabel}
                  </button>
                );
              })}
            </div>
          )}

          {rallyMode === 'tipuan' && (
            <div className="pointer-events-auto max-w-full overflow-x-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0F172A]/90 border border-violet-400/35 shadow-lg">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-violet-300 shrink-0 pr-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Tipuan:</span>
              </span>
              {FEINT_TECHNIQUES.map((ft) => {
                const active = feintTechnique === ft.id;
                return (
                  <button
                    key={ft.id}
                    type="button"
                    title={`${ft.label} — ${ft.desc}`}
                    onClick={() => handleSelectFeintTechnique(ft.id)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-violet-500 text-white'
                        : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {ft.shortLabel}
                  </button>
                );
              })}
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
                {isPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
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

            {/* Center: Rally Mode Tabs */}
            <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-800/90 border border-white/10 shrink-0">
              {RALLY_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  title={m.desc}
                  onClick={() => handleSelectRallyMode(m.id)}
                  className={`h-8 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
                    rallyMode === m.id
                      ? 'bg-[#0284C7] text-white'
                      : 'text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {m.label}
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
                title="Penjelasan Posisi Pemain"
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
                title="Pengaturan Formasi, Net, Kamera & Label"
                className={`inline-flex items-center gap-1 h-9 px-2.5 rounded-xl text-[11px] font-bold cursor-pointer whitespace-nowrap transition-colors ${
                  settingsOpen
                    ? 'bg-sky-500 text-white'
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
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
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
