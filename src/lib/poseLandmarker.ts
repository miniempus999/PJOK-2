import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';

export type ModelQuality = 'lite' | 'full';
export type DelegateMode = 'GPU' | 'CPU';
export type RunMode = 'VIDEO' | 'IMAGE';

export interface LoadedLandmarker {
  landmarker: PoseLandmarker;
  delegate: DelegateMode;
  quality: ModelQuality;
  runMode: RunMode;
}

const WASM_CDN_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';

const MODEL_URLS: Record<ModelQuality, string> = {
  lite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
};

let cachedVision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>> | null = null;
let currentInstance: LoadedLandmarker | null = null;

async function getVisionFileset() {
  if (!cachedVision) {
    cachedVision = await FilesetResolver.forVisionTasks(WASM_CDN_BASE);
  }
  return cachedVision;
}

async function createWithDelegate(
  vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
  quality: ModelQuality,
  runMode: RunMode,
  delegate: DelegateMode,
): Promise<PoseLandmarker> {
  return PoseLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: MODEL_URLS[quality],
      delegate,
    },
    runningMode: runMode,
    numPoses: 2, // detect up to 2 so we can lock onto the primary foreground student
    minPoseDetectionConfidence: 0.45,
    minPosePresenceConfidence: 0.38,
    minTrackingConfidence: 0.30,
    outputSegmentationMasks: false,
  });
}

/**
 * Loads or updates the MediaPipe PoseLandmarker instance with automatic
 * GPU -> CPU fallback for Smart TVs / Interactive Flat Panels (PID).
 */
export async function loadPoseLandmarker(
  quality: ModelQuality,
  runMode: RunMode,
  onStatus?: (msg: string) => void,
): Promise<LoadedLandmarker> {
  if (
    currentInstance &&
    currentInstance.quality === quality
  ) {
    if (currentInstance.runMode !== runMode) {
      await currentInstance.landmarker.setOptions({ runningMode: runMode });
      currentInstance.runMode = runMode;
    }
    return currentInstance;
  }

  if (currentInstance) {
    try {
      currentInstance.landmarker.close();
    } catch {
      // ignore close errors
    }
    currentInstance = null;
  }

  onStatus?.('Menyiapkan mesin deteksi pose...');
  const vision = await getVisionFileset();

  onStatus?.(`Memuat model kerangka (${quality === 'lite' ? 'Cepat' : 'Presisi'})...`);
  let delegate: DelegateMode = 'GPU';
  let landmarker: PoseLandmarker;

  try {
    landmarker = await createWithDelegate(vision, quality, runMode, 'GPU');
  } catch {
    // Smart TVs / PID WebViews frequently fail WebGL GPU delegates — seamlessly fall back to CPU
    onStatus?.('GPU tidak tersedia, beralih ke mode CPU...');
    delegate = 'CPU';
    landmarker = await createWithDelegate(vision, quality, runMode, 'CPU');
  }

  currentInstance = { landmarker, delegate, quality, runMode };
  return currentInstance;
}

export function disposePoseLandmarker() {
  if (currentInstance) {
    try {
      currentInstance.landmarker.close();
    } catch {
      // ignore
    }
    currentInstance = null;
  }
}
