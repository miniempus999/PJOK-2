export type SportId = 'bola_voli' | 'sepak_bola';

export type TechniqueId =
  | 'passing_bawah'
  | 'passing_atas'
  | 'servis_bawah'
  | 'servis_atas'
  | 'sb_passing_dalam'
  | 'sb_kontrol_bola'
  | 'sb_menendang_punggung'
  | 'sb_sundulan';

export type MetricStatus = 'ideal' | 'hampir' | 'koreksi' | 'tidak_terlihat';

export type InputSourceMode = 'camera' | 'upload' | 'demo';

export type FitMode = 'contain' | 'cover';

export type ViewAngle = 'depan' | 'samping';

export type AppView = 'latihan' | 'lapangan' | 'soal' | 'rekap' | 'panduan';

export interface PosePoint {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export interface CalibrationConfig {
  mirror: boolean;
  fitMode: FitMode;
  viewAngle: ViewAngle;
  showBall: boolean;
  offsetX: number; // fraction of rendered media width (-0.2 to 0.2)
  offsetY: number; // fraction of rendered media height (-0.2 to 0.2)
  scale: number; // 0.85 to 1.15
  showGuide: boolean;
  showAngles: boolean;
  showLabels: boolean;
  showReferenceGhost: boolean;
  smoothing: number; // 0.1 (very smooth) to 0.85 (very responsive)
}

export const DEFAULT_CALIBRATION: CalibrationConfig = {
  mirror: true,
  fitMode: 'cover',
  viewAngle: 'depan',
  showBall: true,
  offsetX: 0,
  offsetY: 0,
  scale: 1,
  showGuide: true,
  showAngles: true,
  showLabels: true,
  showReferenceGhost: true,
  smoothing: 0.42,
};

export interface MetricResult {
  id: string;
  label: string;
  value: number | null; // degrees or normalized metric
  unit: string;
  targetText: string;
  status: MetricStatus;
  score: number; // 0-100
  feedback: string;
  // optional joint triplet for drawing angle arcs on canvas
  angleTriplet?: [number, number, number];
}

export interface TechniqueEvaluation {
  techniqueId: TechniqueId;
  activeSide: 'kiri' | 'kanan';
  overallScore: number;
  status: MetricStatus;
  metrics: MetricResult[];
  primaryFeedback: string;
  allVisible: boolean;
}

export interface TechniqueSpec {
  id: TechniqueId;
  sport?: SportId;
  title: string;
  shortTitle: string;
  cameraAngle: string;
  summary: string;
  idealSteps: string[];
  commonMistakes: string[];
}

export interface StudentScoreRecord {
  id: string;
  studentName: string;
  className: string;
  techniqueId: TechniqueId;
  techniqueTitle: string;
  averageScore: number;
  bestScore: number;
  validReps: number;
  holdSeconds: number;
  grade: string;
  notes: string;
  createdAt: string;
  practiceScore?: number;
  quizScore?: number;
  quizCorrect?: number;
  quizTotal?: number;
  testSuccessCount?: number;
}

export interface MediaRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ReferencePoseRecord {
  techniqueId: TechniqueId;
  viewAngle: ViewAngle;
  landmarks: PosePoint[];
  metricTargets: Record<string, number>;
  sourceName: string;
  updatedAt: string;
}

export type ResolvedMediaKind = 'none' | 'image' | 'video' | 'youtube' | 'gdrive' | 'invalid';

export interface QuizQuestion {
  id: string;
  techniqueId: TechniqueId;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number; // 0..3
  explanation?: string;
  /** External JPG/PNG URL, YouTube URL, Google Drive share URL, direct MP4 URL, or compressed data:image/... */
  mediaUrl?: string;
  /** Optional hint to override auto-detection (e.g., for local uploaded blobs) */
  mediaHint?: 'image' | 'video';
  mediaName?: string;
}
