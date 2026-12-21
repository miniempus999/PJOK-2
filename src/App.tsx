import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { PoseStage } from './components/PoseStage';
import { CalibrationDrawer } from './components/CalibrationDrawer';
import { SaveScoreModal } from './components/SaveScoreModal';
import { ScoresView } from './components/ScoresView';
import { GuideView } from './components/GuideView';
import { QuizBankView } from './components/QuizBankView';
import { TestQuizModal } from './components/TestQuizModal';
import { Court3DView } from './components/Court3DView';
import { SoccerCourt3DView } from './components/SoccerCourt3DView';
import { BrandingModal } from './components/BrandingModal';
import {
  DEFAULT_CALIBRATION,
  type AppView,
  type CalibrationConfig,
  type InputSourceMode,
  type QuizQuestion,
  type ReferencePoseRecord,
  type StudentScoreRecord,
  type TechniqueEvaluation,
  type TechniqueId,
} from './types/pjok';
import {
  getDefaultTechniqueForSport,
  getTechniqueSpec,
  isSoccerTechnique,
} from './lib/volleyballRules';
import { AudioCoach } from './lib/audioFeedback';
import type { BallEvent } from './lib/volleyballPhysics';
import {
  computeGrade,
  loadScoreRecords,
  saveScoreRecords,
} from './lib/scoreStorage';
import {
  getReferenceKey,
  loadAllReferences,
  saveReferenceMap,
  type ReferencePoseMap,
} from './lib/referenceStorage';
import {
  DEFAULT_QUIZ_QUESTIONS,
  loadQuizQuestions,
  pickQuizForTechnique,
  saveQuizQuestions,
} from './lib/quizStorage';
import {
  loadBranding,
  saveBranding,
  type BrandingConfig,
  type SportBranchId,
} from './lib/brandingStorage';
import { disposePoseLandmarker, type ModelQuality } from './lib/poseLandmarker';

const CALIBRATION_KEY = 'volitrack_pjok_calibration_v2';
const HOLD_TARGET_SEC = 1.5;
const TEST_TARGET_BALLS = 5;

function loadCalibration(): CalibrationConfig {
  try {
    const raw = window.localStorage.getItem(CALIBRATION_KEY);
    if (!raw) return DEFAULT_CALIBRATION;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_CALIBRATION, ...parsed };
  } catch {
    return DEFAULT_CALIBRATION;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('latihan');
  const [techniqueId, setTechniqueId] = useState<TechniqueId>('passing_bawah');
  const [sourceMode, setSourceMode] = useState<InputSourceMode>('demo');
  const [calibration, setCalibration] = useState<CalibrationConfig>(loadCalibration);
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [modelQuality, setModelQuality] = useState<ModelQuality>('lite');

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');

  const [evaluation, setEvaluation] = useState<TechniqueEvaluation | null>(null);
  const [validReps, setValidReps] = useState(0);
  const [holdProgress, setHoldProgress] = useState(0);
  const [totalHoldSec, setTotalHoldSec] = useState(0);
  const [sessionAvgScore, setSessionAvgScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [resetSignal, setResetSignal] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const [records, setRecords] = useState<StudentScoreRecord[]>(() => loadScoreRecords());
  const [references, setReferences] = useState<ReferencePoseMap>(() => loadAllReferences());
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>(() => loadQuizQuestions());
  const [branding, setBranding] = useState<BrandingConfig>(() => loadBranding());
  const [brandingOpen, setBrandingOpen] = useState(false);

  // 5-ball Test Mode + Quick Quiz state
  const [testModeActive, setTestModeActive] = useState(false);
  const [testResults, setTestResults] = useState<Array<'hit_ideal' | 'hit_weak' | 'miss'>>([]);
  const [quizOpen, setQuizOpen] = useState(false);
  const [activeQuizQuestions, setActiveQuizQuestions] = useState<QuizQuestion[]>([]);
  const [pendingPracticeScore, setPendingPracticeScore] = useState(0);
  const [pendingSuccessCount, setPendingSuccessCount] = useState(0);

  const audioRef = useRef(new AudioCoach());
  const scoreSumRef = useRef(0);
  const scoreCountRef = useRef(0);
  const lastEvalTimeRef = useRef<number | null>(null);
  const currentHoldRef = useRef(0);
  const repCountedForHoldRef = useRef(false);
  const voiceRef = useRef(voiceEnabled);
  const sourceModeRef = useRef(sourceMode);
  const testModeRef = useRef(testModeActive);
  const techniqueIdRef = useRef(techniqueId);
  const quizQuestionsRef = useRef(quizQuestions);
  const testResultsRef = useRef(testResults);

  useEffect(() => {
    voiceRef.current = voiceEnabled;
    if (!voiceEnabled) audioRef.current.stop();
  }, [voiceEnabled]);

  useEffect(() => {
    sourceModeRef.current = sourceMode;
  }, [sourceMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CALIBRATION_KEY, JSON.stringify(calibration));
    } catch {
      // ignore storage errors
    }
  }, [calibration]);

  useEffect(() => {
    saveScoreRecords(records);
  }, [records]);

  useEffect(() => {
    saveReferenceMap(references);
  }, [references]);

  useEffect(() => {
    saveQuizQuestions(quizQuestions);
    quizQuestionsRef.current = quizQuestions;
  }, [quizQuestions]);

  useEffect(() => {
    saveBranding(branding);
  }, [branding]);

  useEffect(() => {
    testModeRef.current = testModeActive;
  }, [testModeActive]);

  useEffect(() => {
    techniqueIdRef.current = techniqueId;
  }, [techniqueId]);

  useEffect(() => {
    testResultsRef.current = testResults;
  }, [testResults]);

  useEffect(() => {
    return () => {
      disposePoseLandmarker();
      audioRef.current.stop();
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const resetSession = useCallback(() => {
    scoreSumRef.current = 0;
    scoreCountRef.current = 0;
    lastEvalTimeRef.current = null;
    currentHoldRef.current = 0;
    repCountedForHoldRef.current = false;
    setValidReps(0);
    setHoldProgress(0);
    setTotalHoldSec(0);
    setSessionAvgScore(0);
    setBestScore(0);
    setResetSignal((n) => n + 1);
  }, []);

  const handleSelectTechnique = useCallback(
    (id: TechniqueId) => {
      setTechniqueId(id);
      setTestModeActive(false);
      setTestResults([]);
      resetSession();
      setEvaluation(null);
    },
    [resetSession],
  );

  const handleChangeSport = useCallback(
    (sport: 'bola_voli' | 'sepak_bola') => {
      setBranding((prev) => ({ ...prev, activeSport: sport as SportBranchId }));
      const needsSwitch =
        (sport === 'sepak_bola' && !isSoccerTechnique(techniqueIdRef.current)) ||
        (sport === 'bola_voli' && isSoccerTechnique(techniqueIdRef.current));
      if (needsSwitch) {
        const nextTech = getDefaultTechniqueForSport(sport);
        setTechniqueId(nextTech);
        setTestModeActive(false);
        setTestResults([]);
        resetSession();
        setEvaluation(null);
      }
      showToast(
        sport === 'sepak_bola'
          ? 'Cabang aktif: Sepak Bola'
          : 'Cabang aktif: Bola Voli',
      );
    },
    [resetSession, showToast],
  );

  const activeSport: 'bola_voli' | 'sepak_bola' =
    branding.activeSport === 'sepak_bola' ? 'sepak_bola' : 'bola_voli';

  useEffect(() => {
    const needsSwitch =
      (activeSport === 'sepak_bola' && !isSoccerTechnique(techniqueId)) ||
      (activeSport === 'bola_voli' && isSoccerTechnique(techniqueId));
    if (needsSwitch) {
      setTechniqueId(getDefaultTechniqueForSport(activeSport));
    }
  }, [activeSport, techniqueId]);

  const handleStartTest = useCallback(() => {
    setCalibration((prev) => ({ ...prev, showBall: true }));
    resetSession();
    setTestResults([]);
    setTestModeActive(true);
    setQuizOpen(false);
    showToast(`Mode Tes dimulai! Lakukan ${TEST_TARGET_BALLS} percobaan bola`);
  }, [resetSession, showToast]);

  const handleCancelTest = useCallback(() => {
    setTestModeActive(false);
    setTestResults([]);
    showToast('Mode Tes dibatalkan');
  }, [showToast]);

  const handleBallEvent = useCallback((evt: BallEvent) => {
    if (evt.type === 'hit_ideal') {
      audioRef.current.playBallHit('ideal', voiceRef.current);
      setValidReps((prev) => prev + 1);
    } else if (evt.type === 'hit_weak') {
      audioRef.current.playBallHit('weak', voiceRef.current);
      if (sourceModeRef.current !== 'demo') {
        audioRef.current.speak(evt.feedbackText, voiceRef.current);
      }
    } else if (evt.type === 'miss') {
      audioRef.current.playBallHit('miss', voiceRef.current);
    }

    if (testModeRef.current) {
      const next = [...testResultsRef.current, evt.type];
      testResultsRef.current = next;
      setTestResults(next);

      if (next.length >= TEST_TARGET_BALLS) {
        const ballAvg =
          next.reduce(
            (sum, r) => sum + (r === 'hit_ideal' ? 100 : r === 'hit_weak' ? 60 : 25),
            0,
          ) / next.length;
        const postureAvg =
          scoreCountRef.current > 0 ? scoreSumRef.current / scoreCountRef.current : ballAvg;
        const practice = Math.round(ballAvg * 0.55 + postureAvg * 0.45);
        const successes = next.filter((r) => r === 'hit_ideal').length;

        setPendingPracticeScore(practice);
        setPendingSuccessCount(successes);
        setActiveQuizQuestions(pickQuizForTechnique(quizQuestionsRef.current, techniqueIdRef.current, 2));
        setTestModeActive(false);
        setQuizOpen(true);
        audioRef.current.chimeSuccess(voiceRef.current);
      }
    }
  }, []);

  const handleEvaluation = useCallback((evalRes: TechniqueEvaluation | null) => {
    setEvaluation(evalRes);
    const now = performance.now();
    const dt =
      lastEvalTimeRef.current !== null
        ? Math.min(0.4, Math.max(0, (now - lastEvalTimeRef.current) / 1000))
        : 0;
    lastEvalTimeRef.current = now;

    if (!evalRes || evalRes.status === 'tidak_terlihat') {
      currentHoldRef.current = 0;
      repCountedForHoldRef.current = false;
      setHoldProgress(0);
      return;
    }

    scoreSumRef.current += evalRes.overallScore;
    scoreCountRef.current += 1;
    setSessionAvgScore(Math.round(scoreSumRef.current / scoreCountRef.current));
    setBestScore((prev) => Math.max(prev, evalRes.overallScore));

    if (evalRes.status === 'ideal') {
      currentHoldRef.current += dt;
      setTotalHoldSec((prev) => prev + dt);
      setHoldProgress(Math.min(1, currentHoldRef.current / HOLD_TARGET_SEC));

      if (currentHoldRef.current >= HOLD_TARGET_SEC && !repCountedForHoldRef.current) {
        repCountedForHoldRef.current = true;
        // Count static hold reps only when virtual ball mode is off so hits aren't double-counted
        if (!calibration.showBall) {
          setValidReps((prev) => prev + 1);
          audioRef.current.chimeSuccess(voiceRef.current);
        }
      }
    } else {
      currentHoldRef.current = Math.max(0, currentHoldRef.current - dt * 1.5);
      if (currentHoldRef.current < 0.25) {
        repCountedForHoldRef.current = false;
      }
      setHoldProgress(Math.min(1, currentHoldRef.current / HOLD_TARGET_SEC));
    }
  }, [calibration.showBall]);

  const handleDevicesLoaded = useCallback(
    (list: MediaDeviceInfo[]) => {
      setDevices(list);
      if (list.length > 0 && !selectedDeviceId) {
        setSelectedDeviceId(list[0].deviceId);
      }
    },
    [selectedDeviceId],
  );

  const technique = useMemo(() => getTechniqueSpec(techniqueId), [techniqueId]);
  const activeRefKey = getReferenceKey(techniqueId, calibration.viewAngle);
  const activeReferencePose = references[activeRefKey] ?? null;

  const handleSaveReference = useCallback(
    (record: ReferencePoseRecord) => {
      const key = getReferenceKey(record.techniqueId, record.viewAngle);
      setReferences((prev) => ({ ...prev, [key]: record }));
      setCalibration((prev) => ({ ...prev, showReferenceGhost: true }));
      showToast(`Acuan ${technique.shortTitle} berhasil disimpan!`);
    },
    [technique.shortTitle, showToast],
  );

  const handleDeleteReference = useCallback(() => {
    setReferences((prev) => {
      const next = { ...prev };
      delete next[activeRefKey];
      return next;
    });
    showToast(`Acuan ${technique.shortTitle} dihapus, kembali ke standar bawaan`);
  }, [activeRefKey, technique.shortTitle, showToast]);

  const handleSaveRecord = useCallback(
    (payload: { studentName: string; className: string; notes: string }) => {
      const avg = sessionAvgScore > 0 ? sessionAvgScore : evaluation?.overallScore ?? 0;
      const best = Math.max(bestScore, evaluation?.overallScore ?? 0, avg);
      const record: StudentScoreRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        studentName: payload.studentName,
        className: payload.className,
        techniqueId: technique.id,
        techniqueTitle: technique.title,
        averageScore: avg,
        bestScore: best,
        validReps,
        holdSeconds: totalHoldSec,
        grade: computeGrade(avg),
        notes: payload.notes,
        createdAt: new Date().toISOString(),
        practiceScore: avg,
      };
      setRecords((prev) => [record, ...prev]);
      showToast(`Nilai ${record.studentName} berhasil disimpan`);
    },
    [sessionAvgScore, evaluation, bestScore, technique, validReps, totalHoldSec, showToast],
  );

  const handleSaveTestResult = useCallback(
    (payload: {
      studentName: string;
      className: string;
      notes: string;
      finalScore: number;
      practiceScore: number;
      quizScore: number;
      quizCorrect: number;
      quizTotal: number;
    }) => {
      const record: StudentScoreRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        studentName: payload.studentName,
        className: payload.className,
        techniqueId: technique.id,
        techniqueTitle: technique.title,
        averageScore: payload.finalScore,
        bestScore: Math.max(bestScore, payload.practiceScore, payload.finalScore),
        validReps: pendingSuccessCount,
        holdSeconds: totalHoldSec,
        grade: computeGrade(payload.finalScore),
        notes: payload.notes,
        createdAt: new Date().toISOString(),
        practiceScore: payload.practiceScore,
        quizScore: payload.quizScore,
        quizCorrect: payload.quizCorrect,
        quizTotal: payload.quizTotal,
        testSuccessCount: pendingSuccessCount,
      };
      setRecords((prev) => [record, ...prev]);
      showToast(`Nilai tes ${record.studentName} berhasil disimpan`);
    },
    [technique, bestScore, pendingSuccessCount, totalHoldSec, showToast],
  );

  const handleSaveQuizQuestion = useCallback(
    (q: QuizQuestion) => {
      setQuizQuestions((prev) => {
        const idx = prev.findIndex((item) => item.id === q.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = q;
          return next;
        }
        return [q, ...prev];
      });
      showToast('Soal berhasil disimpan');
    },
    [showToast],
  );

  const handleSaveManyQuizQuestions = useCallback(
    (incoming: QuizQuestion[]) => {
      if (incoming.length === 0) return;
      setQuizQuestions((prev) => [...incoming, ...prev]);
      showToast(`${incoming.length} soal AI ditambahkan ke Bank Soal`);
    },
    [showToast],
  );

  const handleDeleteQuizQuestion = useCallback(
    (id: string) => {
      setQuizQuestions((prev) => prev.filter((q) => q.id !== id));
      showToast('Soal dihapus');
    },
    [showToast],
  );

  const handleResetQuizDefaults = useCallback(() => {
    setQuizQuestions(DEFAULT_QUIZ_QUESTIONS);
    showToast('Bank soal dikembalikan ke soal bawaan');
  }, [showToast]);

  return (
    <div
      className={`${
        activeView === 'latihan' || activeView === 'lapangan'
          ? 'h-screen overflow-hidden'
          : 'min-h-screen'
      } flex flex-col bg-[#F5F7FA] text-[#0F172A]`}
    >
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        recordCount={records.length}
        onOpenSave={() => setSaveOpen(true)}
        branding={branding}
        onOpenBranding={() => setBrandingOpen(true)}
      />

      {activeView === 'latihan' && (
        <main className="flex-1 min-h-0 w-full flex flex-col">
          <PoseStage
            activeSport={activeSport}
            onChangeSport={handleChangeSport}
            techniqueId={techniqueId}
            onSelectTechnique={handleSelectTechnique}
            sourceMode={sourceMode}
            onChangeSourceMode={(mode) => {
              setSourceMode(mode);
              resetSession();
            }}
            calibration={calibration}
            onToggleMirror={() =>
              setCalibration((prev) => ({ ...prev, mirror: !prev.mirror }))
            }
            onChangeViewAngle={(viewAngle) => {
              setCalibration((prev) => ({ ...prev, viewAngle }));
              resetSession();
            }}
            onToggleBall={() =>
              setCalibration((prev) => ({ ...prev, showBall: !prev.showBall }))
            }
            onToggleGuide={() =>
              setCalibration((prev) => ({ ...prev, showGuide: !prev.showGuide }))
            }
            onToggleAngles={() =>
              setCalibration((prev) => ({ ...prev, showAngles: !prev.showAngles }))
            }
            onOpenCalibration={() => setCalibrationOpen(true)}
            modelQuality={modelQuality}
            selectedDeviceId={selectedDeviceId}
            onDevicesLoaded={handleDevicesLoaded}
            evaluation={evaluation}
            onEvaluation={handleEvaluation}
            onBallEvent={handleBallEvent}
            voiceEnabled={voiceEnabled}
            onToggleVoice={() => setVoiceEnabled((prev) => !prev)}
            sessionAvgScore={sessionAvgScore}
            validReps={validReps}
            holdProgress={holdProgress}
            onResetSession={resetSession}
            resetSignal={resetSignal}
            referencePose={activeReferencePose}
            onSaveReference={handleSaveReference}
            onDeleteReference={handleDeleteReference}
            onToggleReferenceGhost={() =>
              setCalibration((prev) => ({
                ...prev,
                showReferenceGhost: !prev.showReferenceGhost,
              }))
            }
            testModeActive={testModeActive}
            testResults={testResults}
            testTargetCount={TEST_TARGET_BALLS}
            ballPaused={quizOpen}
            onStartTest={handleStartTest}
            onCancelTest={handleCancelTest}
          />
        </main>
      )}

      {activeView === 'lapangan' && (
        <main className="relative flex-1 min-h-0 w-full flex flex-col">
          {/* Sleek floating sport switcher pill over 3D pitch/court */}
          <div className="pointer-events-auto absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-0.5 p-1 rounded-xl bg-[#0F172A]/90 border border-white/15 shadow-lg">
            <button
              type="button"
              onClick={() => handleChangeSport('bola_voli')}
              className={`h-8 px-3 rounded-lg text-xs font-extrabold cursor-pointer whitespace-nowrap transition-colors ${
                activeSport === 'bola_voli'
                  ? 'bg-[#FACC15] text-[#0F172A]'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              Bola Voli
            </button>
            <button
              type="button"
              onClick={() => handleChangeSport('sepak_bola')}
              className={`h-8 px-3 rounded-lg text-xs font-extrabold cursor-pointer whitespace-nowrap transition-colors ${
                activeSport === 'sepak_bola'
                  ? 'bg-[#FACC15] text-[#0F172A]'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              Sepak Bola
            </button>
          </div>
          {activeSport === 'sepak_bola' ? <SoccerCourt3DView /> : <Court3DView />}
        </main>
      )}

      {activeView === 'soal' && (
        <QuizBankView
          questions={quizQuestions}
          branding={branding}
          onChangeSport={handleChangeSport}
          onOpenBranding={() => setBrandingOpen(true)}
          onSaveQuestion={handleSaveQuizQuestion}
          onSaveManyQuestions={handleSaveManyQuizQuestions}
          onDeleteQuestion={handleDeleteQuizQuestion}
          onResetDefaults={handleResetQuizDefaults}
          onNotify={showToast}
        />
      )}

      {activeView === 'rekap' && (
        <ScoresView
          records={records}
          branding={branding}
          onChangeSport={handleChangeSport}
          onOpenBranding={() => setBrandingOpen(true)}
          onDeleteRecord={(id) => setRecords((prev) => prev.filter((r) => r.id !== id))}
          onClearAll={() => {
            setRecords([]);
            showToast('Semua rekap nilai telah dihapus');
          }}
        />
      )}

      {activeView === 'panduan' && (
        <GuideView
          branding={branding}
          onChangeSport={handleChangeSport}
          onOpenBranding={() => setBrandingOpen(true)}
          onStartTechnique={(id) => {
            if (isSoccerTechnique(id)) {
              setBranding((prev) => ({ ...prev, activeSport: 'sepak_bola' }));
            } else {
              setBranding((prev) => ({ ...prev, activeSport: 'bola_voli' }));
            }
            handleSelectTechnique(id);
            setActiveView('latihan');
          }}
        />
      )}

      <CalibrationDrawer
        open={calibrationOpen}
        onClose={() => setCalibrationOpen(false)}
        config={calibration}
        onChange={setCalibration}
        devices={devices}
        selectedDeviceId={selectedDeviceId}
        onSelectDevice={setSelectedDeviceId}
        modelQuality={modelQuality}
        onChangeModelQuality={setModelQuality}
      />

      <SaveScoreModal
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        technique={technique}
        averageScore={sessionAvgScore}
        bestScore={bestScore}
        validReps={validReps}
        holdSeconds={totalHoldSec}
        defaultNotes={evaluation?.primaryFeedback ?? ''}
        onSave={handleSaveRecord}
      />

      <TestQuizModal
        open={quizOpen}
        technique={technique}
        questions={activeQuizQuestions}
        practiceScore={pendingPracticeScore}
        successCount={pendingSuccessCount}
        totalAttempts={TEST_TARGET_BALLS}
        onSaveResult={handleSaveTestResult}
        onNextStudent={() => {
          setQuizOpen(false);
          handleStartTest();
        }}
        onClose={() => setQuizOpen(false)}
      />

      <BrandingModal
        open={brandingOpen}
        branding={branding}
        onSave={setBranding}
        onClose={() => setBrandingOpen(false)}
        onNotify={showToast}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 right-5 z-50 px-5 py-3 rounded-lg bg-[#131A4D] border border-[#FACC15]/50 text-white text-sm font-semibold shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
