import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eraser,
  EyeOff,
  FlipHorizontal2,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type {
  CalibrationConfig,
  InputSourceMode,
  MediaRect,
  MetricStatus,
  PosePoint,
  ReferencePoseRecord,
  TechniqueEvaluation,
  TechniqueId,
  ViewAngle,
} from '../types/pjok';
import {
  computeMediaRect,
  PoseSmoother,
  selectPrimaryPose,
} from '../lib/poseMapping';
import {
  loadPoseLandmarker,
  type DelegateMode,
  type ModelQuality,
} from '../lib/poseLandmarker';
import {
  buildDemoPose,
  evaluateTechnique,
  getTechniquesForSport,
} from '../lib/volleyballRules';
import {
  drawAlignmentGuide,
  drawDemoBackdrop,
  drawReferenceGhost,
  drawSkeletonOverlay,
} from '../lib/skeletonRenderer';
import { VolleyballGameEngine, type BallEvent } from '../lib/volleyballPhysics';

interface Stroke {
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

interface PoseStageProps {
  activeSport: 'bola_voli' | 'sepak_bola';
  onChangeSport: (sport: 'bola_voli' | 'sepak_bola') => void;
  techniqueId: TechniqueId;
  onSelectTechnique: (id: TechniqueId) => void;
  sourceMode: InputSourceMode;
  onChangeSourceMode: (mode: InputSourceMode) => void;
  calibration: CalibrationConfig;
  onToggleMirror: () => void;
  onChangeViewAngle: (angle: ViewAngle) => void;
  onToggleBall: () => void;
  onToggleGuide: () => void;
  onToggleAngles: () => void;
  onOpenCalibration: () => void;
  modelQuality: ModelQuality;
  selectedDeviceId: string;
  onDevicesLoaded: (devices: MediaDeviceInfo[]) => void;
  evaluation: TechniqueEvaluation | null;
  onEvaluation: (evaluation: TechniqueEvaluation | null) => void;
  onBallEvent: (evt: BallEvent) => void;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  sessionAvgScore: number;
  validReps: number;
  holdProgress: number;
  onResetSession: () => void;
  resetSignal: number;
  referencePose: ReferencePoseRecord | null;
  onSaveReference: (record: ReferencePoseRecord) => void;
  onDeleteReference: () => void;
  onToggleReferenceGhost: () => void;
  testModeActive: boolean;
  testResults: Array<'hit_ideal' | 'hit_weak' | 'miss'>;
  testTargetCount: number;
  ballPaused: boolean;
  onStartTest: () => void;
  onCancelTest: () => void;
}

const PEN_COLORS = [
  { hex: '#EF4444', label: 'Merah' },
  { hex: '#FACC15', label: 'Kuning' },
  { hex: '#38BDF8', label: 'Biru' },
];

const STATUS_META: Record<
  MetricStatus,
  { label: string; badgeClass: string; Icon: typeof CheckCircle2 }
> = {
  ideal: {
    label: 'Ideal',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
    Icon: CheckCircle2,
  },
  hampir: {
    label: 'Hampir',
    badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    Icon: AlertTriangle,
  },
  koreksi: {
    label: 'Koreksi',
    badgeClass: 'bg-red-500/20 text-red-200 border-red-400/40',
    Icon: XCircle,
  },
  tidak_terlihat: {
    label: 'Siap',
    badgeClass: 'bg-slate-700/70 text-slate-200 border-slate-500/40',
    Icon: EyeOff,
  },
};

export function PoseStage({
  activeSport,
  onChangeSport,
  techniqueId,
  onSelectTechnique,
  sourceMode,
  onChangeSourceMode,
  calibration,
  onToggleMirror,
  onChangeViewAngle,
  onToggleBall,
  onToggleGuide,
  onToggleAngles,
  onOpenCalibration,
  modelQuality,
  selectedDeviceId,
  onDevicesLoaded,
  evaluation,
  onEvaluation,
  onBallEvent,
  voiceEnabled,
  onToggleVoice,
  sessionAvgScore,
  validReps,
  holdProgress,
  onResetSession,
  resetSignal,
  referencePose,
  onSaveReference,
  onDeleteReference,
  onToggleReferenceGhost,
  testModeActive,
  testResults,
  testTargetCount,
  ballPaused,
  onStartTest,
  onCancelTest,
}: PoseStageProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const smootherRef = useRef(new PoseSmoother());
  const worldSmootherRef = useRef(new PoseSmoother());
  const ballEngineRef = useRef(new VolleyballGameEngine());
  const prevCenterRef = useRef<{ x: number; y: number } | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const lastEvalAtRef = useRef<number>(0);
  const lastFrameTsRef = useRef<number>(0);
  const latestPoseRef = useRef<PosePoint[] | null>(null);
  const latestWorldPoseRef = useRef<PosePoint[] | null>(null);
  const latestEvalRef = useRef<TechniqueEvaluation | null>(null);
  const uploadedFileNameRef = useRef<string>('Foto/Video Acuan');
  const rafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [stageSize, setStageSize] = useState({ width: 1280, height: 720 });
  const [mediaSize, setMediaSize] = useState({ width: 1280, height: 720 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const [modelStatus, setModelStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [modelMessage, setModelMessage] = useState('');
  const [delegateMode, setDelegateMode] = useState<DelegateMode | null>(null);
  const [cameraError, setCameraError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);

  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [uploadedType, setUploadedType] = useState<'image' | 'video' | null>(null);
  const [videoPlaying, setVideoPlaying] = useState(true);
  const [demoQuality, setDemoQuality] = useState(0.95);

  const [rallyCount, setRallyCount] = useState(0);
  const [hitCount, setHitCount] = useState(0);
  const [missCount, setMissCount] = useState(0);
  const [swingPower, setSwingPower] = useState(0);

  // Freeze + PID touch annotation
  const [frozenSnapshot, setFrozenSnapshot] = useState<string | null>(null);
  const [penColor, setPenColor] = useState(PEN_COLORS[0].hex);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);

  // Keep refs synced inside rAF loop
  const techniqueRef = useRef(techniqueId);
  const calibrationRef = useRef(calibration);
  const sourceModeRef = useRef(sourceMode);
  const refPoseRef = useRef<ReferencePoseRecord | null>(referencePose);
  const ballPausedRef = useRef(ballPaused);
  const demoQualityRef = useRef(demoQuality);
  const onEvalRef = useRef(onEvaluation);
  const onBallEventRef = useRef(onBallEvent);
  const frozenRef = useRef(frozenSnapshot);
  const mediaRectRef = useRef<MediaRect>({ left: 0, top: 0, width: 1280, height: 720 });

  useEffect(() => {
    techniqueRef.current = techniqueId;
    smootherRef.current.reset();
    worldSmootherRef.current.reset();
    ballEngineRef.current.reset();
    setRallyCount(0);
    setHitCount(0);
    setMissCount(0);
    setSwingPower(0);
  }, [techniqueId, resetSignal]);

  useEffect(() => {
    calibrationRef.current = calibration;
  }, [calibration]);

  useEffect(() => {
    sourceModeRef.current = sourceMode;
  }, [sourceMode]);

  useEffect(() => {
    refPoseRef.current = referencePose;
  }, [referencePose]);

  useEffect(() => {
    ballPausedRef.current = ballPaused;
  }, [ballPaused]);

  useEffect(() => {
    demoQualityRef.current = demoQuality;
  }, [demoQuality]);

  useEffect(() => {
    onEvalRef.current = onEvaluation;
  }, [onEvaluation]);

  useEffect(() => {
    onBallEventRef.current = onBallEvent;
  }, [onBallEvent]);

  useEffect(() => {
    frozenRef.current = frozenSnapshot;
  }, [frozenSnapshot]);

  // Listen to browser fullscreen changes
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore fullscreen restrictions inside nested preview frames
    }
  };

  // Measure outer stage box continuously so laptop & PID TV always keep skeleton exact
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const mediaRect: MediaRect = computeMediaRect(
    stageSize.width,
    stageSize.height,
    mediaSize.width,
    mediaSize.height,
    sourceMode === 'demo' ? 'cover' : calibration.fitMode,
  );
  mediaRectRef.current = mediaRect;

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  // Load camera stream whenever sourceMode === 'camera'
  useEffect(() => {
    let cancelled = false;
    setFrozenSnapshot(null);
    setStrokes([]);

    if (sourceMode !== 'camera') {
      stopCameraStream();
      setCameraError('');
      return;
    }

    const startCamera = async () => {
      setCameraError('');
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Browser ini belum mendukung akses kamera. Gunakan Chrome/Edge terbaru atau pilih Foto / Video.',
        );
        return;
      }

      try {
        stopCameraStream();
        const constraints: MediaStreamConstraints = {
          audio: false,
          video: selectedDeviceId
            ? {
                deviceId: { exact: selectedDeviceId },
                width: { ideal: 1280 },
                height: { ideal: 720 },
                frameRate: { ideal: 60, min: 24 },
              }
            : {
                facingMode: 'user',
                width: { ideal: 1280 },
                height: { ideal: 720 },
                frameRate: { ideal: 60, min: 24 },
              },
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        try {
          const all = await navigator.mediaDevices.enumerateDevices();
          onDevicesLoaded(all.filter((d) => d.kind === 'videoinput'));
        } catch {
          // ignore
        }

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.onloadedmetadata = () => {
            if (video.videoWidth > 0 && video.videoHeight > 0) {
              setMediaSize({ width: video.videoWidth, height: video.videoHeight });
            }
          };
          await video.play();
          setCameraActive(true);
        }
      } catch (err) {
        const e = err as DOMException;
        if (e?.name === 'NotAllowedError' || e?.name === 'PermissionDeniedError') {
          setCameraError('Izin kamera ditolak. Izinkan akses kamera di browser lalu coba lagi.');
        } else if (e?.name === 'NotFoundError' || e?.name === 'DevicesNotFoundError') {
          setCameraError('Kamera tidak terdeteksi. Hubungkan webcam atau coba Mode Simulasi.');
        } else if (e?.name === 'NotReadableError') {
          setCameraError('Kamera sedang dipakai aplikasi lain. Tutup Zoom/Meet lalu coba lagi.');
        } else {
          setCameraError('Tidak dapat membuka kamera. Coba muat ulang atau gunakan Foto / Video.');
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [sourceMode, selectedDeviceId, stopCameraStream, onDevicesLoaded]);

  useEffect(() => {
    return () => {
      if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
    };
  }, [uploadedUrl]);

  // Unified high-FPS canvas renderer (runs inside rAF without React lag!)
  const drawFrame = useCallback(
    (
      pose: PosePoint[] | null,
      evalRes: TechniqueEvaluation | null,
      isDemo: boolean,
      dtSec: number,
    ) => {
      const canvas = overlayCanvasRef.current;
      if (!canvas) return;
      const rect = mediaRectRef.current;
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);

      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const cfg = calibrationRef.current;
      if (isDemo) {
        drawDemoBackdrop(ctx, w, h, cfg.viewAngle);
      }

      if (cfg.showGuide) {
        drawAlignmentGuide(ctx, w, h, techniqueRef.current, cfg.viewAngle);
      }

      const effectiveCfg: CalibrationConfig = isDemo ? { ...cfg, mirror: false } : cfg;

      // Draw teacher's saved photo/video pose as a golden dashed ghost behind the live skeleton
      if (
        refPoseRef.current &&
        cfg.showReferenceGhost &&
        sourceModeRef.current !== 'upload'
      ) {
        drawReferenceGhost(ctx, w, h, refPoseRef.current, pose, effectiveCfg);
      }

      if (pose && evalRes) {
        drawSkeletonOverlay(ctx, w, h, pose, evalRes, effectiveCfg);
      }

      // Step & draw realistic large physics volleyball
      const ballEvt = ballEngineRef.current.step(
        dtSec,
        w,
        h,
        techniqueRef.current,
        cfg.viewAngle,
        pose,
        effectiveCfg,
        evalRes?.status ?? null,
        evalRes?.primaryFeedback ?? '',
        cfg.showBall && !ballPausedRef.current,
        performance.now() / 1000,
      );
      if (ballEvt) {
        setRallyCount(ballEngineRef.current.rally);
        setHitCount(ballEngineRef.current.hits);
        setMissCount(ballEngineRef.current.misses);
        onBallEventRef.current(ballEvt);
      }

      ballEngineRef.current.draw(
        ctx,
        w,
        h,
        techniqueRef.current,
        pose,
        effectiveCfg,
        cfg.showBall,
      );
    },
    [],
  );

  // Main real-time pose + physics loop (decouples 60fps ball physics from camera FPS!)
  useEffect(() => {
    let active = true;
    let landmarkerRef: Awaited<ReturnType<typeof loadPoseLandmarker>>['landmarker'] | null = null;
    const isImageUpload = sourceMode === 'upload' && uploadedType === 'image' && Boolean(uploadedUrl);
    lastFrameTsRef.current = performance.now();

    const startLoop = async () => {
      if (sourceMode === 'demo') {
        setModelStatus('idle');
        setMediaSize({ width: 1280, height: 720 });
        const tickDemo = (ts: number) => {
          if (!active) return;
          const dt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTsRef.current) / 1000));
          lastFrameTsRef.current = ts;
          if (!frozenRef.current) {
            const viewAngle = calibrationRef.current.viewAngle;
            const demoPose = buildDemoPose(
              techniqueRef.current,
              demoQualityRef.current,
              ts / 1000,
              viewAngle,
            );
            const evalRes = evaluateTechnique(
              techniqueRef.current,
              demoPose,
              16 / 9,
              viewAngle,
              null,
              refPoseRef.current,
            );
            const effectiveDemoCfg: CalibrationConfig = { ...calibrationRef.current, mirror: false };
            ballEngineRef.current.recordPoseFrame(
              demoPose,
              mediaRectRef.current.width,
              mediaRectRef.current.height,
              effectiveDemoCfg,
              ts / 1000,
            );
            latestPoseRef.current = demoPose;
            latestEvalRef.current = evalRes;
            drawFrame(demoPose, evalRes, true, dt);
            if (ts - lastEvalAtRef.current > 95) {
              lastEvalAtRef.current = ts;
              setSwingPower(ballEngineRef.current.swingPower);
              onEvalRef.current(evalRes);
            }
          }
          rafRef.current = requestAnimationFrame(tickDemo);
        };
        rafRef.current = requestAnimationFrame(tickDemo);
        return;
      }

      if (sourceMode === 'upload' && !uploadedUrl) {
        onEvalRef.current(null);
        return;
      }

      const runMode = isImageUpload ? 'IMAGE' : 'VIDEO';
      setModelStatus('loading');
      setModelMessage('Menyiapkan sensor pose...');

      try {
        const loaded = await loadPoseLandmarker(modelQuality, runMode, (msg) => {
          if (active) setModelMessage(msg);
        });
        if (!active) return;
        landmarkerRef = loaded.landmarker;
        setDelegateMode(loaded.delegate);
        setModelStatus('ready');
        setModelMessage('');
      } catch {
        if (!active) return;
        setModelStatus('error');
        setModelMessage('Gagal memuat sensor pose. Periksa internet lalu coba lagi.');
        return;
      }

      if (isImageUpload) {
        const analyzeImg = () => {
          const img = imageRef.current;
          if (!img || !landmarkerRef || !img.complete || img.naturalWidth === 0) return;
          const aspect = img.naturalWidth / img.naturalHeight;
          const res = landmarkerRef.detect(img);
          const { pose, index } = selectPrimaryPose(res.landmarks ?? [], null);
          const worldPose = index >= 0 ? res.worldLandmarks?.[index] : null;
          if (pose) {
            const evalRes = evaluateTechnique(
              techniqueRef.current,
              pose,
              aspect,
              calibrationRef.current.viewAngle,
              worldPose,
              refPoseRef.current,
            );
            latestPoseRef.current = pose;
            latestWorldPoseRef.current = worldPose ?? null;
            latestEvalRef.current = evalRes;
            drawFrame(pose, evalRes, false, 0.016);
            onEvalRef.current(evalRes);
          } else {
            latestPoseRef.current = null;
            latestWorldPoseRef.current = null;
            latestEvalRef.current = null;
            drawFrame(null, null, false, 0.016);
            onEvalRef.current(null);
          }
        };
        const img = imageRef.current;
        if (img && img.complete && img.naturalWidth > 0) analyzeImg();
        else if (img) {
          img.onload = () => {
            if (img.naturalWidth > 0) {
              setMediaSize({ width: img.naturalWidth, height: img.naturalHeight });
            }
            analyzeImg();
          };
        }
        return;
      }

      // Live camera OR uploaded video: run pose detection on NEW video frames,
      // while ALWAYS rendering physics volleyball at full 60fps for silky motion!
      lastVideoTimeRef.current = -1;
      const tickVideo = (ts: number) => {
        if (!active) return;
        const dt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTsRef.current) / 1000));
        lastFrameTsRef.current = ts;

        const video = videoRef.current;
        if (
          video &&
          landmarkerRef &&
          !frozenRef.current &&
          video.readyState >= 2 &&
          video.videoWidth > 0 &&
          video.videoHeight > 0
        ) {
          if (video.currentTime !== lastVideoTimeRef.current) {
            lastVideoTimeRef.current = video.currentTime;
            try {
              const frameTs = performance.now();
              const res = landmarkerRef.detectForVideo(video, frameTs);
              const { pose, index, center } = selectPrimaryPose(
                res.landmarks ?? [],
                prevCenterRef.current,
              );
              prevCenterRef.current = center;
              const worldPose = index >= 0 ? res.worldLandmarks?.[index] : null;

              if (pose) {
                const smoothed = smootherRef.current.smooth(
                  pose,
                  calibrationRef.current.smoothing,
                  false,
                  frameTs,
                );
                let smoothedWorld: PosePoint[] | null = null;
                if (worldPose) {
                  smoothedWorld = worldSmootherRef.current.smooth(
                    worldPose,
                    calibrationRef.current.smoothing,
                    true,
                    frameTs,
                  );
                } else {
                  worldSmootherRef.current.reset();
                }

                // Measure explosive swing speed from RAW pose (zero smoothing lag!)
                ballEngineRef.current.recordPoseFrame(
                  pose,
                  mediaRectRef.current.width,
                  mediaRectRef.current.height,
                  calibrationRef.current,
                  frameTs / 1000,
                );

                const aspect = video.videoWidth / video.videoHeight;
                const evalRes = evaluateTechnique(
                  techniqueRef.current,
                  smoothed,
                  aspect,
                  calibrationRef.current.viewAngle,
                  smoothedWorld,
                  refPoseRef.current,
                );
                latestPoseRef.current = smoothed;
                latestWorldPoseRef.current = smoothedWorld;
                latestEvalRef.current = evalRes;
                if (ts - lastEvalAtRef.current > 90) {
                  lastEvalAtRef.current = ts;
                  setSwingPower(ballEngineRef.current.swingPower);
                  onEvalRef.current(evalRes);
                }
              } else {
                smootherRef.current.reset();
                worldSmootherRef.current.reset();
                ballEngineRef.current.recordPoseFrame(
                  null,
                  mediaRectRef.current.width,
                  mediaRectRef.current.height,
                  calibrationRef.current,
                  frameTs / 1000,
                );
                latestPoseRef.current = null;
                latestWorldPoseRef.current = null;
                latestEvalRef.current = null;
                if (ts - lastEvalAtRef.current > 200) {
                  lastEvalAtRef.current = ts;
                  setSwingPower(0);
                  onEvalRef.current(null);
                }
              }
            } catch {
              // ignore transient timestamp hiccup
            }
          }
          // Render overlay + physics ball every single animation frame!
          drawFrame(latestPoseRef.current, latestEvalRef.current, false, dt);
        }
        rafRef.current = requestAnimationFrame(tickVideo);
      };

      rafRef.current = requestAnimationFrame(tickVideo);
    };

    smootherRef.current.reset();
    worldSmootherRef.current.reset();
    prevCenterRef.current = null;
    void startLoop();

    return () => {
      active = false;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [sourceMode, uploadedUrl, uploadedType, modelQuality, techniqueId, drawFrame]);

  // Annotation drawing canvas
  useEffect(() => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const w = Math.max(1, Math.round(mediaRect.width));
    const h = Math.max(1, Math.round(mediaRect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const s of strokes) {
      if (s.points.length < 2) continue;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      ctx.moveTo(s.points[0].x * w, s.points[0].y * h);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x * w, s.points[i].y * h);
      }
      ctx.stroke();
    }
  }, [strokes, mediaRect.width, mediaRect.height, frozenSnapshot]);

  const handleFilePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
    const url = URL.createObjectURL(file);
    const isVideo = file.type.startsWith('video/');
    uploadedFileNameRef.current = file.name || (isVideo ? 'Video Acuan' : 'Foto Acuan');
    setUploadedType(isVideo ? 'video' : 'image');
    setUploadedUrl(url);
    setVideoPlaying(true);
    setFrozenSnapshot(null);
    setStrokes([]);
    onChangeSourceMode('upload');
    e.target.value = '';
  };

  const handleFreezeToggle = () => {
    if (frozenSnapshot) {
      setFrozenSnapshot(null);
      setStrokes([]);
      if (sourceMode === 'upload' && uploadedType === 'video' && videoRef.current) {
        void videoRef.current.play();
        setVideoPlaying(true);
      }
      return;
    }

    const overlay = overlayCanvasRef.current;
    if (!overlay) return;
    const out = document.createElement('canvas');
    out.width = overlay.width;
    out.height = overlay.height;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    if (sourceMode === 'camera' || (sourceMode === 'upload' && uploadedType === 'video')) {
      const video = videoRef.current;
      if (video && video.videoWidth > 0) {
        ctx.save();
        if (calibration.mirror) {
          ctx.translate(out.width, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(video, 0, 0, out.width, out.height);
        ctx.restore();
        if (sourceMode === 'upload') {
          video.pause();
          setVideoPlaying(false);
        }
      }
    } else if (sourceMode === 'upload' && uploadedType === 'image') {
      const img = imageRef.current;
      if (img && img.naturalWidth > 0) {
        ctx.save();
        if (calibration.mirror) {
          ctx.translate(out.width, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(img, 0, 0, out.width, out.height);
        ctx.restore();
      }
    }

    ctx.drawImage(overlay, 0, 0, out.width, out.height);
    setFrozenSnapshot(out.toDataURL('image/png'));
    setStrokes([]);
  };

  const handleSaveAnnotatedPng = () => {
    if (!frozenSnapshot) return;
    const img = new Image();
    img.onload = () => {
      const out = document.createElement('canvas');
      out.width = img.width;
      out.height = img.height;
      const ctx = out.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      if (drawCanvasRef.current) {
        ctx.drawImage(drawCanvasRef.current, 0, 0, out.width, out.height);
      }
      const a = document.createElement('a');
      a.href = out.toDataURL('image/png');
      a.download = `analisis-voli-${techniqueId}-${Date.now()}.png`;
      a.click();
    };
    img.src = frozenSnapshot;
  };

  const getNormPt = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height))),
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!frozenSnapshot) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const s: Stroke = {
      color: penColor,
      width: Math.max(4, Math.round(mediaRect.width * 0.005)),
      points: [getNormPt(e)],
    };
    activeStrokeRef.current = s;
    setStrokes((prev) => [...prev, s]);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    activeStrokeRef.current.points.push(getNormPt(e));
    setStrokes((prev) => [...prev.slice(0, -1), { ...activeStrokeRef.current! }]);
  };

  const handleTossNow = () => {
    const rect = mediaRectRef.current;
    const effectiveCfg: CalibrationConfig =
      sourceMode === 'demo' ? { ...calibration, mirror: false } : calibration;
    ballEngineRef.current.tossNow(
      rect.width,
      rect.height,
      techniqueId,
      calibration.viewAngle,
      latestPoseRef.current,
      effectiveCfg,
    );
  };

  const handleSaveReference = () => {
    const pose = latestPoseRef.current;
    if (!pose) return;
    const aspect = mediaSize.width > 0 && mediaSize.height > 0 ? mediaSize.width / mediaSize.height : 16 / 9;
    // Measure raw baseline metrics without any previous reference override
    const baselineEval = evaluateTechnique(
      techniqueId,
      pose,
      aspect,
      calibration.viewAngle,
      latestWorldPoseRef.current,
      null,
    );
    const metricTargets: Record<string, number> = {};
    for (const m of baselineEval.metrics) {
      if (m.value !== null && m.status !== 'tidak_terlihat') {
        metricTargets[m.id] = m.value;
      }
    }
    const record: ReferencePoseRecord = {
      techniqueId,
      viewAngle: calibration.viewAngle,
      landmarks: pose.map((pt) => ({ ...pt })),
      metricTargets,
      sourceName: uploadedFileNameRef.current,
      updatedAt: new Date().toISOString(),
    };
    onSaveReference(record);
  };

  const canSaveReference =
    sourceMode === 'upload' &&
    Boolean(uploadedUrl) &&
    Boolean(evaluation && evaluation.status !== 'tidak_terlihat');

  const status: MetricStatus = evaluation?.status ?? 'tidak_terlihat';
  const meta = STATUS_META[status];
  const StatusIcon = meta.Icon;

  return (
    <div
      ref={rootRef}
      className="relative flex-1 w-full h-full bg-[#0B1220] overflow-hidden select-none"
    >
      {/* FULL-BLEED EXACT-RATIO MEDIA + SKELETON STAGE */}
      <div ref={stageRef} className="absolute inset-0 overflow-hidden bg-[#0B1220]">
        <div
          className="absolute"
          style={{
            left: `${mediaRect.left}px`,
            top: `${mediaRect.top}px`,
            width: `${mediaRect.width}px`,
            height: `${mediaRect.height}px`,
          }}
        >
          {(sourceMode === 'camera' ||
            (sourceMode === 'upload' && uploadedType === 'video' && uploadedUrl)) && (
            <video
              ref={videoRef}
              src={
                sourceMode === 'upload' && uploadedType === 'video'
                  ? uploadedUrl ?? undefined
                  : undefined
              }
              playsInline
              muted
              autoPlay
              loop={sourceMode === 'upload'}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (v.videoWidth > 0 && v.videoHeight > 0) {
                  setMediaSize({ width: v.videoWidth, height: v.videoHeight });
                }
              }}
              className="w-full h-full block"
              style={{
                transform: calibration.mirror ? 'scaleX(-1)' : undefined,
                visibility: frozenSnapshot ? 'hidden' : 'visible',
              }}
            />
          )}

          {sourceMode === 'upload' && uploadedType === 'image' && uploadedUrl && (
            <img
              ref={imageRef}
              src={uploadedUrl}
              alt="Foto latihan bola voli"
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  setMediaSize({ width: img.naturalWidth, height: img.naturalHeight });
                }
              }}
              className="w-full h-full block"
              style={{
                transform: calibration.mirror ? 'scaleX(-1)' : undefined,
                visibility: frozenSnapshot ? 'hidden' : 'visible',
              }}
            />
          )}

          <canvas
            ref={overlayCanvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none"
            style={{ visibility: frozenSnapshot ? 'hidden' : 'visible' }}
          />

          {frozenSnapshot && (
            <img
              src={frozenSnapshot}
              alt="Tangkapan frame koreksi"
              className="absolute inset-0 w-full h-full block pointer-events-none"
            />
          )}

          {frozenSnapshot && (
            <canvas
              ref={drawCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={() => {
                activeStrokeRef.current = null;
              }}
              onPointerCancel={() => {
                activeStrokeRef.current = null;
              }}
              className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
            />
          )}
        </div>
      </div>

      {/* Hidden file picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        onChange={handleFilePick}
        className="hidden"
      />

      {/* TOP FLOATING HUD BAR (slim, high-contrast, never crowds camera) */}
      <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {/* Left: Sport switcher + Technique tabs + view angle */}
        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          <div className="flex items-center gap-0.5 p-1 rounded-lg bg-[#131A4D]/92 backdrop-blur-md border border-[#FACC15]/40">
            <button
              type="button"
              onClick={() => onChangeSport('bola_voli')}
              className={`min-h-[34px] px-2.5 rounded-md text-[11px] md:text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                activeSport === 'bola_voli'
                  ? 'bg-[#FACC15] text-[#0F172A]'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              Voli
            </button>
            <button
              type="button"
              onClick={() => onChangeSport('sepak_bola')}
              className={`min-h-[34px] px-2.5 rounded-md text-[11px] md:text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                activeSport === 'sepak_bola'
                  ? 'bg-[#FACC15] text-[#0F172A]'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              Sepak Bola
            </button>
          </div>

          <div className="flex items-center gap-0.5 p-1 rounded-lg bg-slate-950/70 backdrop-blur-md border border-white/15 overflow-x-auto no-scrollbar max-w-[92vw]">
            {getTechniquesForSport(activeSport).map((spec) => {
              const active = spec.id === techniqueId;
              return (
                <button
                  key={spec.id}
                  type="button"
                  onClick={() => onSelectTechnique(spec.id)}
                  className={`min-h-[34px] px-3 rounded-md text-xs md:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#0284C7] text-white'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {spec.shortTitle}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-0.5 p-1 rounded-lg bg-slate-950/70 backdrop-blur-md border border-white/15">
            {(['depan', 'samping'] as ViewAngle[]).map((ang) => (
              <button
                key={ang}
                type="button"
                onClick={() => onChangeViewAngle(ang)}
                className={`min-h-[36px] px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  calibration.viewAngle === ang
                    ? 'bg-white text-slate-900'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                {ang === 'depan' ? 'Depan' : 'Samping'}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Source + PID controls */}
        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          <div className="flex items-center gap-0.5 p-1 rounded-lg bg-slate-950/70 backdrop-blur-md border border-white/15">
            <button
              type="button"
              onClick={() => onChangeSourceMode('camera')}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                sourceMode === 'camera'
                  ? 'bg-[#0284C7] text-white'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Kamera</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                sourceMode === 'upload'
                  ? 'bg-[#0284C7] text-white'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Upload</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeSourceMode('demo')}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                sourceMode === 'demo'
                  ? 'bg-[#0284C7] text-white'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Simulasi</span>
            </button>
          </div>

          {sourceMode !== 'demo' && (
            <button
              type="button"
              onClick={onToggleMirror}
              title="Balik cermin"
              className="inline-flex items-center justify-center min-h-[42px] min-w-[42px] px-2.5 rounded-lg bg-slate-950/70 backdrop-blur-md border border-white/15 text-slate-100 hover:bg-slate-800/80 cursor-pointer"
            >
              <FlipHorizontal2 className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={handleFreezeToggle}
            title={frozenSnapshot ? 'Lanjutkan' : 'Bekukan frame & coret'}
            className={`inline-flex items-center gap-1.5 min-h-[42px] px-3 rounded-lg text-xs font-semibold backdrop-blur-md border cursor-pointer whitespace-nowrap ${
              frozenSnapshot
                ? 'bg-amber-500 border-amber-400 text-slate-950'
                : 'bg-slate-950/70 border-white/15 text-slate-100 hover:bg-slate-800/80'
            }`}
          >
            {frozenSnapshot ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span className="hidden md:inline">{frozenSnapshot ? 'Lanjut' : 'Bekukan'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCalibration}
            title="Kalibrasi kamera"
            className="inline-flex items-center justify-center min-h-[42px] min-w-[42px] px-2.5 rounded-lg bg-slate-950/70 backdrop-blur-md border border-white/15 text-slate-100 hover:bg-slate-800/80 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh (PID / Laptop)'}
            className="inline-flex items-center justify-center min-h-[42px] min-w-[42px] px-2.5 rounded-lg bg-slate-950/70 backdrop-blur-md border border-white/15 text-slate-100 hover:bg-slate-800/80 cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* FLOATING COMPACT SCORE & COACHING HUD (Top-Left, stays clear of player center!) */}
      <div className="absolute top-[64px] left-3 z-20 pointer-events-none max-w-[260px]">
        <div className="bg-slate-950/68 backdrop-blur-md border border-white/15 rounded-xl px-4 py-3 text-white space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-1.5">
              <span className="font-display text-4xl font-bold tabular-nums leading-none">
                {evaluation && status !== 'tidak_terlihat' ? evaluation.overallScore : '--'}
              </span>
              <span className="text-xs text-slate-300 font-medium">/100</span>
            </div>

            <span
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-xs font-semibold ${meta.badgeClass}`}
            >
              <StatusIcon className="w-3.5 h-3.5" />
              <span>{meta.label}</span>
            </span>
          </div>

          <p className="text-sm font-semibold text-slate-100 leading-snug">
            {evaluation?.primaryFeedback ?? 'Arahkan tubuh ke tengah layar'}
          </p>

          {referencePose && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
              <Target className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Acuan Guru Aktif</span>
            </div>
          )}

          {testModeActive && (
            <div className="pt-1.5 border-t border-white/15 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-amber-300">Mode Tes</span>
                <span className="font-mono font-bold text-white tabular-nums">
                  {testResults.length}/{testTargetCount} bola
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {Array.from({ length: testTargetCount }).map((_, idx) => {
                  const res = testResults[idx];
                  const dotCls =
                    res === 'hit_ideal'
                      ? 'bg-emerald-400 border-emerald-300'
                      : res === 'hit_weak'
                        ? 'bg-amber-400 border-amber-300'
                        : res === 'miss'
                          ? 'bg-red-400 border-red-300'
                          : 'bg-white/10 border-white/25';
                  return (
                    <span
                      key={idx}
                      className={`h-2.5 flex-1 rounded-full border transition-colors ${dotCls}`}
                    />
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center gap-4 pt-1.5 border-t border-white/15 text-xs">
            <div>
              <span className="text-slate-400">Rali </span>
              <span className="font-mono font-bold tabular-nums text-emerald-300">
                {rallyCount}
              </span>
            </div>
            <div>
              <span className="text-slate-400">Kena </span>
              <span className="font-mono font-bold tabular-nums text-white">{hitCount}</span>
            </div>
            <div>
              <span className="text-slate-400">Rep </span>
              <span className="font-mono font-bold tabular-nums text-sky-300">{validReps}</span>
            </div>
          </div>

          {/* Live swing detector meter */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-300 font-medium">Ayunan</span>
              <span
                className={`font-semibold ${
                  swingPower >= 0.35 ? 'text-amber-300' : 'text-slate-400'
                }`}
              >
                {swingPower >= 0.35 ? 'Ayun!' : 'Tenang'}
              </span>
            </div>
            <div className="w-full h-1.5 bg-white/15 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${
                  swingPower >= 0.65
                    ? 'bg-emerald-400'
                    : swingPower >= 0.35
                      ? 'bg-amber-400'
                      : 'bg-sky-400/70'
                }`}
                style={{ width: `${Math.min(100, Math.round(swingPower * 100))}%` }}
              />
            </div>
          </div>

          {/* Slim hold bar */}
          <div className="w-full h-1.5 bg-white/15 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all duration-150"
              style={{ width: `${Math.min(100, Math.round(holdProgress * 100))}%` }}
            />
          </div>
        </div>
      </div>

      {/* OPTIONAL COLLAPSIBLE RIGHT DETAIL DRAWER (defaults closed so camera stays huge!) */}
      {showDetails && (
        <aside className="absolute top-[64px] right-3 bottom-[68px] z-20 w-[280px] bg-slate-950/82 backdrop-blur-md border border-white/15 rounded-xl text-white flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-white/15 flex items-center justify-between">
            <span className="text-sm font-semibold">Detail Pengukuran</span>
            <button
              type="button"
              onClick={() => setShowDetails(false)}
              className="text-slate-300 hover:text-white cursor-pointer"
              aria-label="Tutup panel detail"
            >
              <PanelRightClose className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-4 divide-y divide-white/10">
            {(evaluation?.metrics ?? []).map((m) => (
              <div key={m.id} className="py-3 flex items-start justify-between gap-2">
                <div>
                  <span className="block text-xs font-semibold text-white">{m.label}</span>
                  <span className="block text-[11px] text-slate-300 mt-0.5">{m.feedback}</span>
                  <span className="block text-[10px] text-slate-400 mt-0.5">
                    Target {m.targetText}
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono text-lg font-bold tabular-nums text-white">
                    {m.value !== null ? `${m.value}${m.unit}` : '--'}
                  </span>
                  <span
                    className={`block text-[11px] font-semibold ${
                      m.status === 'ideal'
                        ? 'text-emerald-300'
                        : m.status === 'hampir'
                          ? 'text-amber-300'
                          : m.status === 'koreksi'
                            ? 'text-red-300'
                            : 'text-slate-400'
                    }`}
                  >
                    {STATUS_META[m.status].label}
                  </span>
                </div>
              </div>
            ))}
            <div className="py-3 text-xs text-slate-300 space-y-1">
              <div className="flex justify-between">
                <span>Rata-rata sesi</span>
                <span className="font-mono font-bold tabular-nums text-white">
                  {sessionAvgScore > 0 ? sessionAvgScore : '--'}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Bola terlewat</span>
                <span className="font-mono font-bold tabular-nums text-white">{missCount}</span>
              </div>
              {sourceMode === 'camera' && cameraActive && (
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Sensor</span>
                  <span className="font-mono">
                    {mediaSize.width}×{mediaSize.height}
                    {delegateMode ? ` · ${delegateMode}` : ''}
                  </span>
                </div>
              )}
              {referencePose && (
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-amber-300 font-semibold truncate">
                      Acuan: {referencePose.sourceName}
                    </span>
                    <button
                      type="button"
                      onClick={onDeleteReference}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-500/20 text-red-200 hover:bg-red-500/30 font-semibold cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="p-3 border-t border-white/15 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onToggleAngles}
              className={`min-h-[36px] px-2 rounded-md text-xs font-semibold cursor-pointer ${
                calibration.showAngles
                  ? 'bg-[#0284C7] text-white'
                  : 'bg-white/10 text-slate-200'
              }`}
            >
              Sudut: {calibration.showAngles ? 'Ya' : 'Off'}
            </button>
            <button
              type="button"
              onClick={onToggleGuide}
              className={`min-h-[36px] px-2 rounded-md text-xs font-semibold cursor-pointer ${
                calibration.showGuide
                  ? 'bg-[#0284C7] text-white'
                  : 'bg-white/10 text-slate-200'
              }`}
            >
              Bingkai: {calibration.showGuide ? 'Ya' : 'Off'}
            </button>
          </div>
        </aside>
      )}

      {/* BOTTOM FLOATING BAR (Annotation when frozen | Minimal drill controls otherwise) */}
      <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {frozenSnapshot ? (
          <div className="w-full flex flex-wrap items-center justify-between gap-3 px-4 py-2 rounded-xl bg-amber-400/95 text-slate-950 backdrop-blur-md pointer-events-auto">
            <div className="flex items-center gap-3">
              <span className="text-sm font-bold">Coret di layar:</span>
              <div className="flex items-center gap-2">
                {PEN_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setPenColor(c.hex)}
                    aria-label={`Pena ${c.label}`}
                    className={`w-8 h-8 rounded-full border-2 cursor-pointer ${
                      penColor === c.hex ? 'border-slate-950 scale-110' : 'border-white'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStrokes((p) => p.slice(0, -1))}
                disabled={strokes.length === 0}
                className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-lg bg-white text-slate-900 text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Urung</span>
              </button>
              <button
                type="button"
                onClick={() => setStrokes([])}
                disabled={strokes.length === 0}
                className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-lg bg-white text-slate-900 text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
              <button
                type="button"
                onClick={handleSaveAnnotatedPng}
                className="inline-flex items-center gap-1 min-h-[38px] px-3.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh PNG</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Left controls: Demo slider OR Throw ball button */}
            <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
              {sourceMode === 'demo' && (
                <div className="flex items-center gap-3 px-3.5 py-2 rounded-xl bg-slate-950/72 backdrop-blur-md border border-white/15 text-white">
                  <span className="text-xs font-medium text-slate-300 whitespace-nowrap">
                    Salah
                  </span>
                  <input
                    type="range"
                    aria-label="Kualitas postur simulasi"
                    min={0}
                    max={1}
                    step={0.01}
                    value={demoQuality}
                    onChange={(e) => setDemoQuality(parseFloat(e.target.value))}
                    className="w-28 md:w-36 pid-slider"
                  />
                  <span className="text-xs font-medium text-emerald-300 whitespace-nowrap">
                    Ideal
                  </span>
                </div>
              )}

              {sourceMode === 'upload' && uploadedType === 'video' && uploadedUrl && (
                <button
                  type="button"
                  onClick={() => {
                    const v = videoRef.current;
                    if (!v) return;
                    if (v.paused) {
                      void v.play();
                      setVideoPlaying(true);
                    } else {
                      v.pause();
                      setVideoPlaying(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl bg-slate-950/72 backdrop-blur-md border border-white/15 text-white text-xs font-semibold cursor-pointer"
                >
                  {videoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{videoPlaying ? 'Jeda' : 'Putar'}</span>
                </button>
              )}

              {sourceMode === 'upload' && uploadedUrl && (
                <button
                  type="button"
                  onClick={handleSaveReference}
                  disabled={!canSaveReference}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 text-xs md:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shadow-md"
                >
                  <Target className="w-4 h-4" />
                  <span>Jadikan Acuan</span>
                </button>
              )}

              {calibration.showBall && sourceMode !== 'upload' && (
                <button
                  type="button"
                  onClick={handleTossNow}
                  className="min-h-[42px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs md:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shadow-md"
                >
                  {activeSport === 'sepak_bola' ? 'Umpan Bola' : 'Lempar Bola'}
                </button>
              )}

              {sourceMode !== 'upload' && (
                <button
                  type="button"
                  onClick={testModeActive ? onCancelTest : onStartTest}
                  className={`inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl text-xs md:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shadow-md ${
                    testModeActive
                      ? 'bg-red-500 hover:bg-red-400 text-white'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  }`}
                >
                  <ClipboardCheck className="w-4 h-4" />
                  <span>
                    {testModeActive ? 'Batal Tes' : `Mulai Tes (${testTargetCount} Bola)`}
                  </span>
                </button>
              )}
            </div>

            {/* Right controls: toggles */}
            <div className="flex items-center gap-1.5 pointer-events-auto">
              {referencePose && (
                <button
                  type="button"
                  onClick={onToggleReferenceGhost}
                  className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold backdrop-blur-md border cursor-pointer whitespace-nowrap ${
                    calibration.showReferenceGhost
                      ? 'bg-amber-400 border-amber-300 text-slate-950'
                      : 'bg-slate-950/72 border-white/15 text-slate-200 hover:bg-slate-800/80'
                  }`}
                >
                  Acuan: {calibration.showReferenceGhost ? 'Ya' : 'Off'}
                </button>
              )}

              <button
                type="button"
                onClick={onToggleBall}
                className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold backdrop-blur-md border cursor-pointer whitespace-nowrap ${
                  calibration.showBall
                    ? 'bg-[#0284C7] border-sky-400/50 text-white'
                    : 'bg-slate-950/72 border-white/15 text-slate-200 hover:bg-slate-800/80'
                }`}
              >
                Bola: {calibration.showBall ? 'Aktif' : 'Off'}
              </button>

              <button
                type="button"
                onClick={onToggleVoice}
                title={voiceEnabled ? 'Matikan suara' : 'Aktifkan suara pelatih'}
                className={`inline-flex items-center gap-1.5 min-h-[42px] px-3 rounded-xl text-xs font-semibold backdrop-blur-md border cursor-pointer whitespace-nowrap ${
                  voiceEnabled
                    ? 'bg-emerald-600 border-emerald-400/50 text-white'
                    : 'bg-slate-950/72 border-white/15 text-slate-200 hover:bg-slate-800/80'
                }`}
              >
                {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                <span className="hidden sm:inline">{voiceEnabled ? 'Suara' : 'Bisukan'}</span>
              </button>

              <button
                type="button"
                onClick={onResetSession}
                title="Ulang sesi"
                className="inline-flex items-center justify-center min-h-[42px] min-w-[42px] px-2.5 rounded-xl bg-slate-950/72 backdrop-blur-md border border-white/15 text-slate-100 hover:bg-slate-800/80 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setShowDetails((v) => !v)}
                className={`inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl text-xs font-semibold backdrop-blur-md border cursor-pointer whitespace-nowrap ${
                  showDetails
                    ? 'bg-white text-slate-900 border-white'
                    : 'bg-slate-950/72 border-white/15 text-slate-100 hover:bg-slate-800/80'
                }`}
              >
                {showDetails ? (
                  <PanelRightClose className="w-4 h-4" />
                ) : (
                  <PanelRightOpen className="w-4 h-4" />
                )}
                <span>Detail</span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* Loading overlay */}
      {modelStatus === 'loading' && !frozenSnapshot && (
        <div className="absolute inset-0 bg-[#0B1220]/75 flex flex-col items-center justify-center p-6 text-center z-30">
          <div className="w-10 h-10 rounded-full border-4 border-sky-400/30 border-t-sky-400 animate-spin mb-4" />
          <p className="text-base font-semibold text-white">{modelMessage}</p>
        </div>
      )}

      {/* Model error */}
      {modelStatus === 'error' && (
        <div className="absolute inset-0 bg-[#0B1220]/90 flex flex-col items-center justify-center p-6 text-center z-30 space-y-4">
          <p className="text-base font-semibold text-white max-w-md">{modelMessage}</p>
          <button
            type="button"
            onClick={() => onChangeSourceMode('demo')}
            className="min-h-[44px] px-5 rounded-lg bg-[#0284C7] text-white text-sm font-semibold cursor-pointer"
          >
            Buka Simulasi
          </button>
        </div>
      )}

      {/* Camera error */}
      {sourceMode === 'camera' && cameraError && !cameraActive && (
        <div className="absolute inset-0 bg-[#0B1220]/92 flex flex-col items-center justify-center p-6 text-center z-30 space-y-4">
          <CameraOff className="w-12 h-12 text-slate-400" />
          <h3 className="font-display text-xl font-bold text-white">Kamera Belum Siap</h3>
          <p className="text-sm text-slate-300 max-w-md leading-relaxed">{cameraError}</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-5 rounded-lg bg-[#0284C7] text-white text-sm font-semibold cursor-pointer"
            >
              Upload Foto / Video
            </button>
            <button
              type="button"
              onClick={() => onChangeSourceMode('demo')}
              className="min-h-[44px] px-5 rounded-lg bg-white/10 text-white text-sm font-semibold cursor-pointer"
            >
              Buka Simulasi
            </button>
          </div>
        </div>
      )}

      {/* Upload prompt */}
      {sourceMode === 'upload' && !uploadedUrl && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-4 z-10">
          <Upload className="w-12 h-12 text-slate-400" />
          <h3 className="font-display text-xl font-bold text-white">Pilih Foto atau Video Siswa</h3>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[46px] px-6 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold cursor-pointer"
          >
            Pilih File
          </button>
        </div>
      )}
    </div>
  );
}
