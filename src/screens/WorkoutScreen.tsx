import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Modal,
  TextInput,
  AppState,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Play, Pause, RotateCcw, Check, Plus, Minus, Flag, ArrowLeft, X } from 'lucide-react-native';
import { useTrainingStore } from '../store/useTrainingStore';
import { showAlert } from '../utils/alert';
import { wattsToBikeKmh, wattsToRow500mSec, formatPace500m, pace500mToWatts } from '../utils/ergMath';
import { analyzePostWorkoutImpressions } from '../services/geminiCoach';
import { TrainingModality, Workout, WorkoutSet } from '../types/training';
import { ExerciseVisualPicker } from '../components/ExerciseVisualPicker';

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().split('T')[0];
}

const CUSTOM_MODALITIES: { key: TrainingModality; label: string }[] = [
  { key: 'strength', label: 'Pesas' },
  { key: 'crossfit_no_impact', label: 'CrossFit' },
  { key: 'rowing', label: 'Remo' },
  { key: 'bike_erg', label: 'Bici' },
  { key: 'swimming', label: 'Nadar' },
  { key: 'running', label: 'Carrera' },
  { key: 'hyrox_adapted', label: 'Hyrox' },
  { key: 'other_sport', label: '🏄 Surf / Otros Deportes' },
];

const SPORT_PRESETS = ['Surf', 'Windsurf', 'Kitesurf', 'Pádel', 'Escalada', 'Senderismo', 'Paddle Surf'];

const QUICK_FEELINGS = [
  '💪 Me sentí fuerte',
  '😮‍💨 Exigente pero bien',
  '🔋 Algo cansado',
  '⚠️ Con ligera molestia',
];

interface WorkoutScreenProps {
  onBackToToday: () => void;
}

export const WorkoutScreen: React.FC<WorkoutScreenProps> = ({ onBackToToday }) => {
  const {
    profile,
    activeWorkout,
    setActiveWorkout,
    updateProfile,
    updateActiveSet,
    toggleSetCompleted,
    finishActiveWorkout,
    logManualWorkout,
    clearActiveWorkout,
  } = useTrainingStore();

  // Constructor de entreno propio (en vivo o ya hecho sin iniciar)
  const [customBuilderMode, setCustomBuilderMode] = useState<'live' | 'completed' | null>(null);
  const [customTitle, setCustomTitle] = useState('Mi Entrenamiento');
  const [customModality, setCustomModality] = useState<TrainingModality>('strength');
  const [newSportName, setNewSportName] = useState('');
  const [customExerciseName, setCustomExerciseName] = useState('');
  const [customWeight, setCustomWeight] = useState('');
  const [customReps, setCustomReps] = useState('');
  const [customDistM, setCustomDistM] = useState('');
  const [customMin, setCustomMin] = useState('');
  const [customSec, setCustomSec] = useState('');
  const [customWatts, setCustomWatts] = useState('');
  const [customBlocks, setCustomBlocks] = useState<{ id: string; title: string; rounds: number; sets: WorkoutSet[] }[]>([
    { id: 'cb_0', title: 'Superserie A', rounds: 3, sets: [] },
  ]);
  const [activeBlockIdx, setActiveBlockIdx] = useState(0);
  const [hyroxStationCount, setHyroxStationCount] = useState(8);
  const [activeHyroxSlot, setActiveHyroxSlot] = useState(0);

  // Campos extra cuando se registra un entrenamiento ya hecho (sin iniciar)
  const [customDateStr, setCustomDateStr] = useState(daysAgoIso(0));
  const [customDurationMin, setCustomDurationMin] = useState('45');
  const [customCalories, setCustomCalories] = useState('');
  const [customAvgHr, setCustomAvgHr] = useState('');
  const [customMaxHr, setCustomMaxHr] = useState('');
  const [customRpe, setCustomRpe] = useState<number>(7);
  const [customNotes, setCustomNotes] = useState('');
  const [isSavingCompletedCustom, setIsSavingCompletedCustom] = useState(false);

  // Temporizador Gym (basado en reloj real para no perder tiempo al cambiar de app)
  const [seconds, setSeconds] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [lapStartSec, setLapStartSec] = useState(0);
  const accumulatedSecRef = useRef(0);
  const startedAtMsRef = useRef<number | null>(null);
  const lapStartRef = useRef(0);
  const [showAddLiveExercise, setShowAddLiveExercise] = useState(false);
  const [liveNewExName, setLiveNewExName] = useState('');
  const [liveNewExKg, setLiveNewExKg] = useState('');
  const [liveNewExReps, setLiveNewExReps] = useState('');
  const [liveNewExDist, setLiveNewExDist] = useState('');

  // Modal de finalización
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [rpe, setRpe] = useState<number>(7);
  const [notes, setNotes] = useState('');
  const [manualDurationMin, setManualDurationMin] = useState<string>('');
  const [avgHrInput, setAvgHrInput] = useState('');
  const [maxHrInput, setMaxHrInput] = useState('');
  const [caloriesInput, setCaloriesInput] = useState('');
  const [includeInStats, setIncludeInStats] = useState(false);
  const [isAnalyzingFinish, setIsAnalyzingFinish] = useState(false);

  const persistTimer = (wId: string | undefined, acc: number, startedMs: number | null, lap: number) => {
    if (!wId) return;
    AsyncStorage.setItem(
      `@hyroxlab_timer_${wId}`,
      JSON.stringify({ accumulatedSec: acc, startedAtMs: startedMs, lapStartSec: lap })
    ).catch(() => {});
  };

  const syncNow = () => {
    const nowSec =
      startedAtMsRef.current !== null
        ? accumulatedSecRef.current + Math.max(0, Math.floor((Date.now() - startedAtMsRef.current) / 1000))
        : accumulatedSecRef.current;
    setSeconds(nowSec);
    return nowSec;
  };

  const startTimer = () => {
    if (startedAtMsRef.current !== null) return;
    const now = Date.now();
    startedAtMsRef.current = now;
    setIsActive(true);
    persistTimer(activeWorkout?.id, accumulatedSecRef.current, now, lapStartRef.current);
  };

  const pauseTimer = () => {
    const nowSec = syncNow();
    accumulatedSecRef.current = nowSec;
    startedAtMsRef.current = null;
    setIsActive(false);
    persistTimer(activeWorkout?.id, nowSec, null, lapStartRef.current);
  };

  const resetTimer = (clearStorage = false) => {
    accumulatedSecRef.current = 0;
    startedAtMsRef.current = null;
    lapStartRef.current = 0;
    setSeconds(0);
    setLapStartSec(0);
    setIsActive(false);
    if (clearStorage && activeWorkout?.id) {
      AsyncStorage.removeItem(`@hyroxlab_timer_${activeWorkout.id}`).catch(() => {});
    } else {
      persistTimer(activeWorkout?.id, 0, null, 0);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setIncludeInStats(Boolean(activeWorkout?.isStarred || activeWorkout?.isAssessment || activeWorkout?.isMonthlyTest));

    if (!activeWorkout?.id) {
      accumulatedSecRef.current = 0;
      startedAtMsRef.current = null;
      lapStartRef.current = 0;
      setSeconds(0);
      setLapStartSec(0);
      setIsActive(false);
      return;
    }

    AsyncStorage.getItem(`@hyroxlab_timer_${activeWorkout.id}`)
      .then((raw) => {
        if (cancelled) return;
        if (raw) {
          const parsed = JSON.parse(raw);
          const acc = typeof parsed.accumulatedSec === 'number' ? parsed.accumulatedSec : 0;
          const started = typeof parsed.startedAtMs === 'number' ? parsed.startedAtMs : null;
          const lap = typeof parsed.lapStartSec === 'number' ? parsed.lapStartSec : 0;
          accumulatedSecRef.current = acc;
          startedAtMsRef.current = started;
          lapStartRef.current = lap;
          setLapStartSec(lap);
          setIsActive(started !== null);
          const nowSec = started !== null ? acc + Math.max(0, Math.floor((Date.now() - started) / 1000)) : acc;
          setSeconds(nowSec);
        } else {
          accumulatedSecRef.current = 0;
          startedAtMsRef.current = null;
          lapStartRef.current = 0;
          setSeconds(0);
          setLapStartSec(0);
          setIsActive(false);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeWorkout?.id]);

  useEffect(() => {
    if (!isActive) return;
    syncNow();
    const interval = setInterval(syncNow, 500);

    const onAppState = (state: string) => {
      if (state === 'active') syncNow();
    };
    const appSub = AppState.addEventListener('change', onAppState);

    let onVis: (() => void) | null = null;
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      onVis = () => {
        if (!document.hidden) syncNow();
      };
      document.addEventListener('visibilitychange', onVis);
      window.addEventListener('focus', syncNow);
    }

    return () => {
      clearInterval(interval);
      appSub.remove();
      if (Platform.OS === 'web' && typeof document !== 'undefined' && onVis) {
        document.removeEventListener('visibilitychange', onVis);
        window.removeEventListener('focus', syncNow);
      }
    };
  }, [isActive]);

  const formatTimer = (totalSec: number) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleAdjustWatts = (bIdx: number, sIdx: number, currentWatts: number | undefined, delta: number) => {
    const base = currentWatts || 200;
    const nextWatts = Math.max(50, base + delta);
    updateActiveSet(bIdx, sIdx, { actualWattsAvg: nextWatts });
  };

  const handleAdjustWeight = (bIdx: number, sIdx: number, currentKg: number | undefined, delta: number) => {
    const base = currentKg || 20;
    const nextKg = Math.max(0, base + delta);
    updateActiveSet(bIdx, sIdx, { actualWeightKg: nextKg });
  };

  const handleAdjustReps = (bIdx: number, sIdx: number, currentReps: number | undefined, delta: number) => {
    const base = currentReps || 10;
    const nextReps = Math.max(1, base + delta);
    updateActiveSet(bIdx, sIdx, { actualReps: nextReps });
  };

  const handleAppendLiveExercise = async () => {
    if (!activeWorkout || !liveNewExName.trim()) return;
    const w = liveNewExKg ? parseFloat(liveNewExKg.replace(',', '.')) : undefined;
    const r = liveNewExReps ? parseInt(liveNewExReps, 10) : undefined;
    const d = liveNewExDist ? parseInt(liveNewExDist, 10) : undefined;
    const newSet: WorkoutSet = {
      id: 'live_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      exerciseName: liveNewExName.trim(),
      targetWeightKg: w,
      actualWeightKg: w,
      targetReps: r,
      actualReps: r,
      targetDistanceM: d,
      actualDistanceM: d,
      completed: false,
    };
    const updatedBlocks =
      activeWorkout.blocks.length > 0
        ? activeWorkout.blocks.map((blk, i) =>
            i === activeWorkout.blocks.length - 1
              ? { ...blk, sets: [...blk.sets, newSet] }
              : blk
          )
        : [
            {
              id: 'b_live_1',
              blockType: 'main' as const,
              title: 'Ejercicios Añadidos',
              sets: [newSet],
            },
          ];
    await setActiveWorkout({ ...activeWorkout, blocks: updatedBlocks });
    setLiveNewExName('');
    setLiveNewExKg('');
    setLiveNewExReps('');
    setLiveNewExDist('');
    setShowAddLiveExercise(false);
  };

  const handleOpenFinishModal = () => {
    const computedMins = seconds >= 60 ? Math.round(seconds / 60) : (activeWorkout?.durationMin || 45);
    setManualDurationMin(computedMins.toString());
    setShowFinishModal(true);
  };

  const getNextPendingSet = () => {
    if (!activeWorkout || !Array.isArray(activeWorkout.blocks)) return null;
    let remainingCount = 0;
    let first: { bIdx: number; sIdx: number; set: WorkoutSet } | null = null;
    activeWorkout.blocks.forEach((blk, bIdx) => {
      (Array.isArray(blk?.sets) ? blk.sets : []).forEach((s, sIdx) => {
        if (!s.completed) {
          remainingCount++;
          if (!first) first = { bIdx, sIdx, set: s };
        }
      });
    });
    if (!first) return null;
    return { ...(first as { bIdx: number; sIdx: number; set: WorkoutSet }), remainingCount };
  };

  const handleNextStationLap = () => {
    const next = getNextPendingSet();
    if (!next) return;
    const currentSec = syncNow();
    if (!isActive && currentSec === lapStartRef.current) {
      startTimer();
      return;
    }
    const splitSec = Math.max(1, currentSec - lapStartRef.current);
    updateActiveSet(next.bIdx, next.sIdx, {
      actualDurationSec: splitSec,
      completed: true,
    });
    lapStartRef.current = currentSec;
    setLapStartSec(currentSec);
    persistTimer(activeWorkout?.id, accumulatedSecRef.current, startedAtMsRef.current, currentSec);
    if (next.remainingCount === 1) {
      pauseTimer();
      const computedMins = currentSec >= 60 ? Math.round(currentSec / 60) : (activeWorkout?.durationMin || 45);
      setManualDurationMin(computedMins.toString());
      setShowFinishModal(true);
    }
  };

  const handleConfirmFinish = async () => {
    if (!activeWorkout) return;
    setIsAnalyzingFinish(true);
    const parsedMin = parseInt(manualDurationMin, 10) || activeWorkout.durationMin || 45;
    const totalSec = seconds > 0 ? seconds : parsedMin * 60;

    const previewWorkout = {
      ...activeWorkout,
      durationMin: parsedMin,
      actualDurationSec: totalSec,
      postRpe: rpe,
      athleteNotes: notes.trim(),
    };

    const coachReply = await analyzePostWorkoutImpressions(previewWorkout, profile);

    const parsedAvgHr = avgHrInput ? parseInt(avgHrInput, 10) : undefined;
    const parsedMaxHr = maxHrInput ? parseInt(maxHrInput, 10) : undefined;
    const parsedCals = caloriesInput ? parseInt(caloriesInput, 10) : undefined;

    await finishActiveWorkout({
      postRpe: rpe,
      notes: notes.trim(),
      durationMin: parsedMin,
      actualDurationSec: totalSec,
      coachFeedback: coachReply,
      avgHr: parsedAvgHr,
      maxHr: parsedMaxHr,
      calories: parsedCals,
      includeInStats,
    });

    setIsAnalyzingFinish(false);
    setShowFinishModal(false);
    resetTimer(true);
    setNotes('');
    setAvgHrInput('');
    setMaxHrInput('');
    setCaloriesInput('');
    showAlert('💬 Respuesta de tu Coach', coachReply);
    onBackToToday();
  };

  const handleAddCustomExercise = () => {
    if (!customExerciseName.trim()) return;
    const w = customWeight ? parseFloat(customWeight.replace(',', '.')) : undefined;
    const r = customReps ? parseInt(customReps, 10) : undefined;
    const d = customDistM ? parseInt(customDistM, 10) : undefined;
    const wat = customWatts ? parseInt(customWatts, 10) : undefined;
    const mins = parseInt(customMin, 10) || 0;
    const secs = parseInt(customSec, 10) || 0;
    const durSec = mins * 60 + secs > 0 ? mins * 60 + secs : undefined;

    const newSet: WorkoutSet = {
      id: 'cs_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      exerciseName: customExerciseName.trim(),
      targetWeightKg: w,
      actualWeightKg: w,
      targetReps: r,
      actualReps: r,
      targetDistanceM: d,
      actualDistanceM: d,
      targetDurationSec: durSec,
      actualDurationSec: durSec,
      targetWatts: wat,
      actualWattsAvg: wat,
      completed: false,
    };
    setCustomBlocks((prev) =>
      prev.map((blk, i) => {
        if (i !== activeBlockIdx) return blk;
        if (customModality === 'hyrox_adapted' && activeHyroxSlot < hyroxStationCount) {
          const nextSets = [...blk.sets];
          if (activeHyroxSlot < nextSets.length) {
            nextSets[activeHyroxSlot] = newSet;
          } else {
            nextSets.push(newSet);
          }
          return { ...blk, sets: nextSets };
        }
        return { ...blk, sets: [...blk.sets, newSet] };
      })
    );
    if (customModality === 'hyrox_adapted') {
      setActiveHyroxSlot((slot) => Math.min(hyroxStationCount - 1, slot + 1));
    }
    setCustomExerciseName('');
    setCustomWeight('');
    setCustomReps('');
    setCustomDistM('');
    setCustomMin('');
    setCustomSec('');
    setCustomWatts('');
  };

  const handleAddSupersetBlock = () => {
    const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const letter = letters[customBlocks.length] || `${customBlocks.length + 1}`;
    const nextIdx = customBlocks.length;
    setCustomBlocks((prev) => [
      ...prev,
      { id: 'cb_' + Date.now(), title: `Superserie ${letter}`, rounds: 3, sets: [] },
    ]);
    setActiveBlockIdx(nextIdx);
  };

  const handleAdjustBlockRounds = (idx: number, delta: number) => {
    setCustomBlocks((prev) =>
      prev.map((blk, i) =>
        i === idx ? { ...blk, rounds: Math.max(1, blk.rounds + delta) } : blk
      )
    );
  };

  const openCustomBuilder = (mode: 'live' | 'completed') => {
    setCustomDateStr(daysAgoIso(0));
    setCustomDurationMin('45');
    setCustomCalories('');
    setCustomAvgHr('');
    setCustomMaxHr('');
    setCustomRpe(7);
    setCustomNotes('');
    setCustomBuilderMode(mode);
  };

  const resetCustomBuilderState = () => {
    setCustomBlocks([{ id: 'cb_0', title: 'Superserie A', rounds: 3, sets: [] }]);
    setActiveBlockIdx(0);
    setCustomExerciseName('');
    setCustomWeight('');
    setCustomReps('');
    setCustomDistM('');
    setCustomMin('');
    setCustomSec('');
    setCustomWatts('');
    setCustomDateStr(daysAgoIso(0));
    setCustomDurationMin('45');
    setCustomCalories('');
    setCustomAvgHr('');
    setCustomMaxHr('');
    setCustomRpe(7);
    setCustomNotes('');
  };

  const handleRemoveCustomExercise = (blockId: string, setId: string) => {
    setCustomBlocks((prev) =>
      prev.map((blk) =>
        blk.id === blockId ? { ...blk, sets: blk.sets.filter((s) => s.id !== setId) } : blk
      )
    );
  };

  const buildCustomBlocksForSave = (completedFlag: boolean, fallbackDurationMin: number) => {
    let workingBlocks = customBlocks;
    if (customExerciseName.trim()) {
      const w = customWeight ? parseFloat(customWeight.replace(',', '.')) : undefined;
      const r = customReps ? parseInt(customReps, 10) : undefined;
      const d = customDistM ? parseInt(customDistM, 10) : undefined;
      const wat = customWatts ? parseInt(customWatts, 10) : undefined;
      const mins = parseInt(customMin, 10) || 0;
      const secs = parseInt(customSec, 10) || 0;
      const durSec = mins * 60 + secs > 0 ? mins * 60 + secs : undefined;

      const pendingSet: WorkoutSet = {
        id: 'cs_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        exerciseName: customExerciseName.trim(),
        targetWeightKg: w,
        actualWeightKg: w,
        targetReps: r,
        actualReps: r,
        targetDistanceM: d,
        actualDistanceM: d,
        targetDurationSec: durSec,
        actualDurationSec: durSec,
        targetWatts: wat,
        actualWattsAvg: wat,
        completed: completedFlag,
      };
      workingBlocks = customBlocks.map((blk, i) =>
        i === activeBlockIdx ? { ...blk, sets: [...blk.sets, pendingSet] } : blk
      );
    }

    const nonEmptyBlocks = workingBlocks.filter((b) => b.sets.length > 0);
    return nonEmptyBlocks.length > 0
      ? nonEmptyBlocks.map((b) => ({
          id: b.id,
          blockType: 'intervals' as const,
          title: `${b.title} (${b.rounds} rondas)`,
          instructions:
            b.sets.length > 1
              ? `Haz los ${b.sets.length} ejercicios seguidos como superserie. Completa ${b.rounds} rondas.`
              : `Completa ${b.rounds} series / rondas.`,
          rounds: b.rounds,
          sets: b.sets.map((s) => ({ ...s, completed: completedFlag })),
        }))
      : [
          {
            id: 'b_custom_1',
            blockType: 'main' as const,
            title: 'Mis Ejercicios',
            sets: [
              {
                id: 'cs_default_' + Date.now(),
                exerciseName: customTitle.trim() || 'Entrenamiento Libre',
                actualDurationSec: completedFlag ? fallbackDurationMin * 60 : undefined,
                completed: completedFlag,
              },
            ],
          },
        ];
  };

  const handleStartCustomWorkout = async () => {
    const blocksToUse = buildCustomBlocksForSave(false, 45);

    const customWorkout: Workout = {
      id: 'custom_' + Date.now(),
      title: customTitle.trim() || 'Entrenamiento Propio',
      modality: customModality,
      status: 'in_progress',
      scheduledDate: new Date().toISOString().split('T')[0],
      durationMin: 45,
      blocks: blocksToUse,
    };
    await setActiveWorkout(customWorkout);
    setCustomBuilderMode(null);
    resetCustomBuilderState();
  };

  const handleSaveCompletedCustomWorkout = async () => {
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(customDateStr.trim())
      ? customDateStr.trim()
      : daysAgoIso(0);
    const mins = parseInt(customDurationMin, 10) || 45;
    const cals = customCalories ? parseInt(customCalories, 10) : undefined;
    const hrAvg = customAvgHr ? parseInt(customAvgHr, 10) : undefined;
    const hrMax = customMaxHr ? parseInt(customMaxHr, 10) : undefined;
    const finalTitle =
      customTitle.trim() ||
      CUSTOM_MODALITIES.find((m) => m.key === customModality)?.label ||
      'Entrenamiento Propio';

    const blocksToUse = buildCustomBlocksForSave(true, mins);

    setIsSavingCompletedCustom(true);
    const completedWorkout: Workout = {
      id: 'manual_' + Date.now(),
      title: finalTitle,
      modality: customModality,
      status: 'completed',
      scheduledDate: cleanDate,
      completedAt: `${cleanDate}T12:00:00Z`,
      durationMin: mins,
      actualDurationSec: mins * 60,
      postRpe: customRpe,
      athleteNotes: customNotes.trim() || undefined,
      calories: cals,
      heartRate: hrAvg || hrMax ? { avgHr: hrAvg, maxHr: hrMax } : undefined,
      blocks: blocksToUse,
    };

    const coachReply = await analyzePostWorkoutImpressions(completedWorkout, profile);
    completedWorkout.coachFeedback = coachReply;

    await logManualWorkout(completedWorkout);
    setIsSavingCompletedCustom(false);
    setCustomBuilderMode(null);
    resetCustomBuilderState();

    showAlert(
      '✅ Entrenamiento Guardado',
      `${finalTitle} (${cleanDate}) añadido a tu Historial y Estadísticas.\n\n💬 ${coachReply}`
    );
  };

  if (!activeWorkout) {
    if (customBuilderMode) {
      const isCompletedMode = customBuilderMode === 'completed';
      return (
        <View style={styles.container}>
          <View style={styles.timerHud}>
            <View style={styles.timerHudTop}>
              <Text style={styles.workoutHeaderTitle}>
                {isCompletedMode ? 'REGISTRAR ENTRENO YA HECHO' : 'CREAR MI ENTRENAMIENTO'}
              </Text>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setCustomBuilderMode(null)}
              >
                <Text style={styles.cancelButtonText}>Volver</Text>
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.exerciseScroll}>
            {isCompletedMode && (
              <View style={{ marginBottom: 4 }}>
                <Text style={styles.notesLabel}>FECHA DEL ENTRENAMIENTO:</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginBottom: 8 }}>
                  {[
                    { label: 'Hoy', val: daysAgoIso(0) },
                    { label: 'Ayer', val: daysAgoIso(1) },
                    { label: 'Hace 2 días', val: daysAgoIso(2) },
                  ].map((d) => (
                    <TouchableOpacity
                      key={d.label}
                      style={{
                        backgroundColor: customDateStr === d.val ? '#F59E0B' : '#1E293B',
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: customDateStr === d.val ? '#F59E0B' : '#334155',
                      }}
                      onPress={() => setCustomDateStr(d.val)}
                    >
                      <Text
                        style={{
                          color: customDateStr === d.val ? '#0F172A' : '#CBD5E1',
                          fontWeight: '800',
                          fontSize: 12,
                        }}
                      >
                        {d.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  <TextInput
                    style={[styles.notesInput, { flex: 1, minWidth: 115, minHeight: 38, marginBottom: 0, paddingVertical: 8 }]}
                    value={customDateStr}
                    onChangeText={setCustomDateStr}
                    placeholder="AAAA-MM-DD"
                    placeholderTextColor="#64748B"
                  />
                </View>
              </View>
            )}

            <Text style={styles.notesLabel}>TÍTULO DE LA SESIÓN:</Text>
            <TextInput
              style={[styles.notesInput, { minHeight: 44, marginBottom: 12 }]}
              value={customTitle}
              onChangeText={setCustomTitle}
              placeholder="Ej: Pierna + Remo, Clase CrossFit..."
              placeholderTextColor="#64748B"
            />

            <Text style={styles.notesLabel}>DISCIPLINA:</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              {CUSTOM_MODALITIES.map((m) => (
                <TouchableOpacity
                  key={m.key}
                  style={{
                    backgroundColor: customModality === m.key ? '#F59E0B' : '#1E293B',
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: customModality === m.key ? '#F59E0B' : '#334155',
                  }}
                  onPress={() => setCustomModality(m.key)}
                >
                  <Text
                    style={{
                      color: customModality === m.key ? '#0F172A' : '#CBD5E1',
                      fontWeight: '800',
                      fontSize: 12,
                    }}
                  >
                    {m.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {customModality === 'other_sport' && (
              <View style={{ marginBottom: 14 }}>
                <Text style={styles.notesLabel}>SELECCIÓN RÁPIDA DE DEPORTE:</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                  {Array.from(new Set([...SPORT_PRESETS, ...(profile.customSports || [])])).map((sp) => (
                    <TouchableOpacity
                      key={sp}
                      style={{
                        backgroundColor: customTitle === sp ? '#38BDF8' : '#0F172A',
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: customTitle === sp ? '#38BDF8' : '#334155',
                      }}
                      onPress={() => setCustomTitle(sp)}
                    >
                      <Text
                        style={{
                          color: customTitle === sp ? '#0F172A' : '#CBD5E1',
                          fontWeight: '800',
                          fontSize: 12,
                        }}
                      >
                        {sp}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    style={[styles.notesInput, { flex: 1, minHeight: 40, marginBottom: 0 }]}
                    value={newSportName}
                    onChangeText={setNewSportName}
                    placeholder="¿No está en la lista? Crea uno (ej: Boxeo, Tenis...)"
                    placeholderTextColor="#64748B"
                  />
                  <TouchableOpacity
                    style={{
                      backgroundColor: '#10B981',
                      paddingHorizontal: 12,
                      borderRadius: 10,
                      justifyContent: 'center',
                    }}
                    onPress={async () => {
                      const trimmed = newSportName.trim();
                      if (!trimmed) return;
                      const current = profile.customSports || [];
                      if (!current.includes(trimmed)) {
                        await updateProfile({ customSports: [...current, trimmed] });
                      }
                      setCustomTitle(trimmed);
                      setNewSportName('');
                    }}
                  >
                    <Text style={{ color: '#0F172A', fontWeight: '900', fontSize: 12 }}>
                      + Crear
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* CONFIGURADOR RÁPIDO CUANDO ELIGE HYROX */}
            {customModality === 'hyrox_adapted' && (() => {
              const hyroxChips: { label: string; name: string; dist?: number; reps?: number }[] = [
                { label: '+1 Km Carrera', name: 'Carrera 1.000m', dist: 1000 },
                { label: '+500m Carrera', name: 'Carrera 500m', dist: 500 },
                { label: '+SkiErg 1k', name: 'SkiErg 1.000m', dist: 1000 },
                { label: '+Sled Push 50m', name: 'Sled Push 50m', dist: 50 },
                { label: '+Sled Pull 50m', name: 'Sled Pull 50m', dist: 50 },
                { label: '+Burpees 80m', name: 'Burpee Broad Jump 80m', dist: 80 },
                { label: '+Remo 1k', name: 'Remo 1.000m', dist: 1000 },
                { label: '+Farmers 200m', name: 'Farmers Carry 200m', dist: 200 },
                { label: '+Lunges 100m', name: 'Sandbag Lunges 100m', dist: 100 },
                { label: '+Wall Balls 100', name: 'Wall Balls 100', reps: 100 },
              ];

              const officialSequence: { name: string; dist?: number; reps?: number }[] = [
                { name: 'Carrera Km 1', dist: 1000 },
                { name: 'SkiErg 1.000m', dist: 1000 },
                { name: 'Carrera Km 2', dist: 1000 },
                { name: 'Sled Push 50m', dist: 50 },
                { name: 'Carrera Km 3', dist: 1000 },
                { name: 'Sled Pull 50m', dist: 50 },
                { name: 'Carrera Km 4', dist: 1000 },
                { name: 'Burpee Broad Jump 80m', dist: 80 },
                { name: 'Carrera Km 5', dist: 1000 },
                { name: 'Remo 1.000m', dist: 1000 },
                { name: 'Carrera Km 6', dist: 1000 },
                { name: 'Farmers Carry 200m', dist: 200 },
                { name: 'Carrera Km 7', dist: 1000 },
                { name: 'Sandbag Lunges 100m', dist: 100 },
                { name: 'Carrera Km 8', dist: 1000 },
                { name: 'Wall Balls 100', reps: 100 },
              ];

              const handleAddQuickHyrox = (st: { name: string; dist?: number; reps?: number }) => {
                const newSet: WorkoutSet = {
                  id: 'hx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
                  exerciseName: st.name,
                  targetDistanceM: st.dist,
                  actualDistanceM: st.dist,
                  targetReps: st.reps,
                  actualReps: st.reps,
                  completed: false,
                };
                setCustomBlocks((prev) =>
                  prev.map((blk, i) => {
                    if (i !== activeBlockIdx) return blk;
                    const nextSets = [...blk.sets];
                    if (activeHyroxSlot < nextSets.length) {
                      nextSets[activeHyroxSlot] = newSet;
                    } else {
                      nextSets.push(newSet);
                    }
                    return { ...blk, sets: nextSets };
                  })
                );
                setActiveHyroxSlot((slot) => Math.min(hyroxStationCount - 1, slot + 1));
              };

              const handleLoadNHyroxStations = () => {
                const base = Date.now();
                const sets: WorkoutSet[] = [];
                for (let i = 0; i < hyroxStationCount; i++) {
                  const st = officialSequence[i % officialSequence.length];
                  sets.push({
                    id: `hxn_${base}_${i}`,
                    exerciseName: st.name,
                    targetDistanceM: st.dist,
                    actualDistanceM: st.dist,
                    targetReps: st.reps,
                    actualReps: st.reps,
                    completed: false,
                  });
                }
                setCustomBlocks((prev) =>
                  prev.map((blk, i) => (i === activeBlockIdx ? { ...blk, rounds: 1, sets } : blk))
                );
              };

              return (
                <View style={[styles.blockContainer, { borderColor: '#F59E0B', borderWidth: 1.5 }]}>
                  <Text style={[styles.blockTitle, { color: '#F59E0B', marginBottom: 8 }]}>
                    ⚡ CONFIGURADOR HYROX (ESTACIONES Y CARRERAS)
                  </Text>

                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
                    <Text style={{ color: '#CBD5E1', fontSize: 12, fontWeight: '800' }}>
                      Nº DE ESTACIONES:
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                      {[4, 6, 8, 16].map((n) => (
                        <TouchableOpacity
                          key={n}
                          style={{
                            backgroundColor: hyroxStationCount === n ? '#F59E0B' : '#0F172A',
                            paddingHorizontal: 9,
                            paddingVertical: 5,
                            borderRadius: 8,
                            borderWidth: 1,
                            borderColor: hyroxStationCount === n ? '#F59E0B' : '#334155',
                          }}
                          onPress={() => setHyroxStationCount(n)}
                        >
                          <Text style={{ color: hyroxStationCount === n ? '#0F172A' : '#CBD5E1', fontWeight: '900', fontSize: 12 }}>
                            {n}
                          </Text>
                        </TouchableOpacity>
                      ))}
                      <TouchableOpacity
                        style={styles.adjustButtonSmall}
                        onPress={() => setHyroxStationCount((c) => Math.max(1, c - 1))}
                      >
                        <Minus size={14} color="#F8FAFC" />
                      </TouchableOpacity>
                      <Text style={{ color: '#F59E0B', fontWeight: '900', fontSize: 14, minWidth: 20, textAlign: 'center' }}>
                        {hyroxStationCount}
                      </Text>
                      <TouchableOpacity
                        style={styles.adjustButtonSmall}
                        onPress={() => setHyroxStationCount((c) => Math.min(20, c + 1))}
                      >
                        <Plus size={14} color="#F8FAFC" />
                      </TouchableOpacity>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={[styles.goBackButton, { backgroundColor: '#F59E0B', justifyContent: 'center', marginBottom: 10 }]}
                    onPress={handleLoadNHyroxStations}
                  >
                    <Plus size={16} color="#0F172A" />
                    <Text style={styles.goBackButtonText}>
                      AUTO-RELLENAR {hyroxStationCount} ESTACIONES OFICIALES
                    </Text>
                  </TouchableOpacity>

                  <Text style={{ color: '#38BDF8', fontSize: 11.5, fontWeight: '900', marginBottom: 6 }}>
                    CARGAR ESTACIÓN POR ESTACIÓN (ELIGIENDO {activeHyroxSlot + 1} DE {hyroxStationCount}):
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
                    {Array.from({ length: hyroxStationCount }).map((_, idx) => {
                      const assigned = customBlocks[activeBlockIdx]?.sets[idx];
                      const isCurrent = activeHyroxSlot === idx;
                      return (
                        <TouchableOpacity
                          key={`slot_${idx}`}
                          style={{
                            backgroundColor: isCurrent ? '#38BDF8' : assigned ? 'rgba(16, 185, 129, 0.16)' : '#0F172A',
                            borderWidth: 1,
                            borderColor: isCurrent ? '#38BDF8' : assigned ? '#10B981' : '#334155',
                            paddingHorizontal: 8,
                            paddingVertical: 5,
                            borderRadius: 8,
                          }}
                          onPress={() => {
                            setActiveHyroxSlot(idx);
                            if (assigned) {
                              setCustomExerciseName(assigned.exerciseName);
                              setCustomWeight(assigned.targetWeightKg ? String(assigned.targetWeightKg) : '');
                              setCustomReps(assigned.targetReps ? String(assigned.targetReps) : '');
                              setCustomDistM(assigned.targetDistanceM ? String(assigned.targetDistanceM) : '');
                            }
                          }}
                        >
                          <Text
                            style={{
                              color: isCurrent ? '#0F172A' : assigned ? '#10B981' : '#94A3B8',
                              fontSize: 11,
                              fontWeight: '800',
                            }}
                          >
                            {idx + 1}. {assigned ? assigned.exerciseName.split(' ')[0] : 'Vacía'}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={{ color: '#94A3B8', fontSize: 11, fontWeight: '800', marginBottom: 6 }}>
                    Toca qué poner en la Estación {activeHyroxSlot + 1}:
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {hyroxChips.map((chip) => (
                      <TouchableOpacity
                        key={chip.label}
                        style={{
                          backgroundColor: '#0F172A',
                          borderWidth: 1,
                          borderColor: '#334155',
                          paddingHorizontal: 9,
                          paddingVertical: 6,
                          borderRadius: 8,
                        }}
                        onPress={() => handleAddQuickHyrox(chip)}
                      >
                        <Text style={{ color: '#E2E8F0', fontSize: 11.5, fontWeight: '700' }}>
                          {chip.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              );
            })()}

            {/* SELECTOR DE SUPERSERIES / BLOQUES */}
            <Text style={styles.notesLabel}>SUPERSERIES / RONDAS (AGRUPA VARIOS EJERCICIOS):</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              {customBlocks.map((blk, idx) => (
                <TouchableOpacity
                  key={blk.id}
                  style={{
                    backgroundColor: activeBlockIdx === idx ? '#F59E0B' : '#1E293B',
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: activeBlockIdx === idx ? '#F59E0B' : '#334155',
                  }}
                  onPress={() => setActiveBlockIdx(idx)}
                >
                  <Text
                    style={{
                      color: activeBlockIdx === idx ? '#0F172A' : '#CBD5E1',
                      fontWeight: '800',
                      fontSize: 12,
                    }}
                  >
                    {blk.title} ({blk.sets.length} ej • {blk.rounds}r)
                  </Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={{
                  backgroundColor: '#10B981',
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                }}
                onPress={handleAddSupersetBlock}
              >
                <Plus size={14} color="#0F172A" />
                <Text style={{ color: '#0F172A', fontWeight: '900', fontSize: 12 }}>
                  Nueva Superserie
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.blockContainer}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={styles.blockTitle}>
                  {customBlocks[activeBlockIdx]?.title} ({customBlocks[activeBlockIdx]?.sets.length || 0} ej.)
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ color: '#94A3B8', fontSize: 11, fontWeight: '800' }}>RONDAS:</Text>
                  <TouchableOpacity
                    style={styles.adjustButtonSmall}
                    onPress={() => handleAdjustBlockRounds(activeBlockIdx, -1)}
                  >
                    <Minus size={14} color="#F8FAFC" />
                  </TouchableOpacity>
                  <Text style={{ color: '#F59E0B', fontWeight: '900', fontSize: 15, minWidth: 18, textAlign: 'center' }}>
                    {customBlocks[activeBlockIdx]?.rounds || 1}
                  </Text>
                  <TouchableOpacity
                    style={styles.adjustButtonSmall}
                    onPress={() => handleAdjustBlockRounds(activeBlockIdx, +1)}
                  >
                    <Plus size={14} color="#F8FAFC" />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Ejercicios ya añadidos en esta superserie (visibles arriba mientras añades más) */}
              {(customBlocks[activeBlockIdx]?.sets.length || 0) > 0 && (
                <View
                  style={{
                    backgroundColor: '#0F172A',
                    borderRadius: 10,
                    padding: 10,
                    marginBottom: 10,
                    borderWidth: 1,
                    borderColor: '#334155',
                    gap: 4,
                  }}
                >
                  <Text style={{ color: '#F59E0B', fontSize: 10.5, fontWeight: '900', marginBottom: 2 }}>
                    EJERCICIOS EN {customBlocks[activeBlockIdx]?.title.toUpperCase()} ({customBlocks[activeBlockIdx]?.rounds} RONDAS):
                  </Text>
                  {customBlocks[activeBlockIdx]?.sets.map((cs, sIdx) => (
                    <View
                      key={cs.id}
                      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}
                    >
                      <Text style={{ color: '#E2E8F0', fontSize: 13, flex: 1 }}>
                        {sIdx + 1}. {cs.exerciseName}
                        {cs.targetWeightKg ? ` — ${cs.targetWeightKg} kg` : ''}
                        {cs.targetReps ? ` × ${cs.targetReps} reps` : ''}
                        {cs.targetDistanceM ? ` • ${cs.targetDistanceM} m` : ''}
                      </Text>
                      <TouchableOpacity
                        onPress={() => handleRemoveCustomExercise(customBlocks[activeBlockIdx].id, cs.id)}
                        style={{ padding: 3 }}
                      >
                        <X size={14} color="#EF4444" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              <ExerciseVisualPicker
                selectedName={customExerciseName}
                onSelect={(name) => setCustomExerciseName(name)}
                includeErgs={true}
              />

              {customExerciseName.trim().length > 0 && (
                <TouchableOpacity
                  style={[styles.goBackButton, { backgroundColor: '#10B981', justifyContent: 'center', marginBottom: 10 }]}
                  onPress={handleAddCustomExercise}
                >
                  <Plus size={18} color="#0F172A" />
                  <Text style={styles.goBackButtonText}>
                    {customModality === 'hyrox_adapted'
                      ? `PONER «${customExerciseName.trim()}» EN ESTACIÓN ${activeHyroxSlot + 1}`
                      : `AÑADIR «${customExerciseName.trim()}» A ${customBlocks[activeBlockIdx]?.title.toUpperCase()}`}
                  </Text>
                </TouchableOpacity>
              )}

              <TextInput
                style={[styles.notesInput, { minHeight: 42, marginBottom: 8 }]}
                value={customExerciseName}
                onChangeText={setCustomExerciseName}
                placeholder="O escribe otro nombre..."
                placeholderTextColor="#64748B"
              />
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                <TextInput
                  style={[styles.notesInput, { flex: 1, minHeight: 42, marginBottom: 0 }]}
                  value={customWeight}
                  onChangeText={setCustomWeight}
                  keyboardType="numeric"
                  placeholder="Peso (kg)"
                  placeholderTextColor="#64748B"
                />
                <TextInput
                  style={[styles.notesInput, { flex: 1, minHeight: 42, marginBottom: 0 }]}
                  value={customReps}
                  onChangeText={setCustomReps}
                  keyboardType="numeric"
                  placeholder="Reps"
                  placeholderTextColor="#64748B"
                />
                <TextInput
                  style={[styles.notesInput, { flex: 1, minHeight: 42, marginBottom: 0 }]}
                  value={customDistM}
                  onChangeText={setCustomDistM}
                  keyboardType="numeric"
                  placeholder="Dist. (m)"
                  placeholderTextColor="#64748B"
                />
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                <TextInput
                  style={[styles.notesInput, { flex: 1, minHeight: 42, marginBottom: 0 }]}
                  value={customMin}
                  onChangeText={setCustomMin}
                  keyboardType="numeric"
                  placeholder="Min"
                  placeholderTextColor="#64748B"
                />
                <TextInput
                  style={[styles.notesInput, { flex: 1, minHeight: 42, marginBottom: 0 }]}
                  value={customSec}
                  onChangeText={setCustomSec}
                  keyboardType="numeric"
                  placeholder="Seg"
                  placeholderTextColor="#64748B"
                />
                <TextInput
                  style={[styles.notesInput, { flex: 1, minHeight: 42, marginBottom: 0 }]}
                  value={customWatts}
                  onChangeText={setCustomWatts}
                  keyboardType="numeric"
                  placeholder="Vatios (W)"
                  placeholderTextColor="#64748B"
                />
              </View>
              <TouchableOpacity
                style={[styles.goBackButton, { backgroundColor: '#38BDF8', justifyContent: 'center' }]}
                onPress={handleAddCustomExercise}
              >
                <Plus size={18} color="#0F172A" />
                <Text style={styles.goBackButtonText}>
                  AÑADIR A {customBlocks[activeBlockIdx]?.title.toUpperCase()}
                </Text>
              </TouchableOpacity>
            </View>

            {customBlocks.map((blk) =>
              blk.sets.length > 0 ? (
                <View key={blk.id} style={styles.blockContainer}>
                  <Text style={[styles.blockTitle, { marginBottom: 8, color: '#F59E0B' }]}>
                    {blk.title} — {blk.rounds} RONDAS ({blk.sets.length} ejercicios)
                  </Text>
                  {blk.sets.map((cs) => {
                    const dur = cs.targetDurationSec
                      ? ` • ${Math.floor(cs.targetDurationSec / 60)}:${(cs.targetDurationSec % 60).toString().padStart(2, '0')}`
                      : '';
                    return (
                      <View
                        key={cs.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: 4,
                          gap: 8,
                        }}
                      >
                        <Text style={{ color: '#E2E8F0', fontSize: 14, flex: 1 }}>
                          • {cs.exerciseName}
                          {cs.targetWeightKg ? ` — ${cs.targetWeightKg} kg` : ''}
                          {cs.targetReps ? ` × ${cs.targetReps} reps` : ''}
                          {cs.targetDistanceM ? ` • ${cs.targetDistanceM} m` : ''}
                          {dur}
                          {cs.targetWatts ? ` • ${cs.targetWatts} W` : ''}
                        </Text>
                        <TouchableOpacity
                          onPress={() => handleRemoveCustomExercise(blk.id, cs.id)}
                          style={{ padding: 4 }}
                        >
                          <X size={14} color="#94A3B8" />
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              ) : null
            )}

            {isCompletedMode && (
              <View style={styles.blockContainer}>
                <Text style={[styles.notesLabel, { color: '#38BDF8', marginBottom: 10 }]}>
                  DATOS DE LA SESIÓN / STRAVA (OPCIONAL):
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#64748B', fontSize: 10, fontWeight: '800', marginBottom: 4 }}>
                      DURACIÓN (MIN)
                    </Text>
                    <TextInput
                      style={[styles.notesInput, { minHeight: 40, marginBottom: 0, textAlign: 'center', color: '#F59E0B', fontWeight: '800' }]}
                      value={customDurationMin}
                      onChangeText={setCustomDurationMin}
                      keyboardType="numeric"
                      placeholder="45"
                      placeholderTextColor="#64748B"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#64748B', fontSize: 10, fontWeight: '800', marginBottom: 4 }}>
                      CALORÍAS
                    </Text>
                    <TextInput
                      style={[styles.notesInput, { minHeight: 40, marginBottom: 0, textAlign: 'center' }]}
                      value={customCalories}
                      onChangeText={setCustomCalories}
                      keyboardType="numeric"
                      placeholder="Kcal"
                      placeholderTextColor="#64748B"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#64748B', fontSize: 10, fontWeight: '800', marginBottom: 4 }}>
                      FC MEDIA
                    </Text>
                    <TextInput
                      style={[styles.notesInput, { minHeight: 40, marginBottom: 0, textAlign: 'center' }]}
                      value={customAvgHr}
                      onChangeText={setCustomAvgHr}
                      keyboardType="numeric"
                      placeholder="bpm"
                      placeholderTextColor="#64748B"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#64748B', fontSize: 10, fontWeight: '800', marginBottom: 4 }}>
                      FC PICO
                    </Text>
                    <TextInput
                      style={[styles.notesInput, { minHeight: 40, marginBottom: 0, textAlign: 'center' }]}
                      value={customMaxHr}
                      onChangeText={setCustomMaxHr}
                      keyboardType="numeric"
                      placeholder="bpm"
                      placeholderTextColor="#64748B"
                    />
                  </View>
                </View>

                <Text style={styles.notesLabel}>ESFUERZO (RPE 6-10):</Text>
                <View style={styles.rpeSelector}>
                  {[6, 7, 8, 9, 10].map((num) => (
                    <TouchableOpacity
                      key={num}
                      style={[styles.rpeButton, customRpe === num && styles.rpeButtonActive]}
                      onPress={() => setCustomRpe(num)}
                    >
                      <Text style={[styles.rpeButtonText, customRpe === num && styles.rpeButtonTextActive]}>
                        {num}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.notesLabel}>SENSACIONES / NOTAS:</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                  {QUICK_FEELINGS.map((feel) => (
                    <TouchableOpacity
                      key={feel}
                      style={{
                        backgroundColor: '#0F172A',
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: '#334155',
                      }}
                      onPress={() => setCustomNotes((prev) => (prev ? `${prev}. ${feel}` : feel))}
                    >
                      <Text style={{ color: '#CBD5E1', fontSize: 11, fontWeight: '700' }}>{feel}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  style={[styles.notesInput, { minHeight: 60, marginBottom: 0 }]}
                  value={customNotes}
                  onChangeText={setCustomNotes}
                  placeholder="Cuéntale al entrenador cómo te notaste, cargas, sensaciones..."
                  placeholderTextColor="#64748B"
                  multiline
                />
              </View>
            )}

            {isCompletedMode ? (
              <TouchableOpacity
                style={[styles.modalSaveButton, { marginTop: 8 }, isSavingCompletedCustom && { opacity: 0.7 }]}
                onPress={handleSaveCompletedCustomWorkout}
                disabled={isSavingCompletedCustom}
              >
                <Text style={styles.modalSaveText}>
                  {isSavingCompletedCustom ? 'GUARDANDO...' : 'GUARDAR ENTRENO YA HECHO'}
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.modalSaveButton, { marginTop: 8 }]}
                onPress={handleStartCustomWorkout}
              >
                <Text style={styles.modalSaveText}>EMPEZAR Y REGISTRAR MI ENTRENO</Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>
      );
    }

    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyTitle}>NO HAY SESIÓN ACTIVA</Text>
        <Text style={styles.emptySubtitle}>
          Puedes iniciar un entreno en vivo, o registrar directamente un entrenamiento ya hecho (con fecha y datos de Strava) sin darle a iniciar.
        </Text>
        <TouchableOpacity
          style={[styles.goBackButton, { backgroundColor: '#38BDF8', marginBottom: 12 }]}
          onPress={() => openCustomBuilder('completed')}
        >
          <Plus size={20} color="#0F172A" />
          <Text style={styles.goBackButtonText}>REGISTRAR YA HECHO (SIN INICIAR)</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.goBackButton, { backgroundColor: '#10B981', marginBottom: 12 }]}
          onPress={() => openCustomBuilder('live')}
        >
          <Plus size={20} color="#0F172A" />
          <Text style={styles.goBackButtonText}>CREAR Y EMPEZAR EN VIVO</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.goBackButton} onPress={onBackToToday}>
          <ArrowLeft size={20} color="#0F172A" />
          <Text style={styles.goBackButtonText}>IR A LA PANTALLA HOY</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* HUD DE TIEMPO GYM (FUENTE GIGANTE) */}
      <View style={styles.timerHud}>
        <View style={styles.timerHudTop}>
          <Text style={styles.workoutHeaderTitle} numberOfLines={1}>
            {activeWorkout.title}
          </Text>
          <TouchableOpacity
            style={styles.cancelButton}
            onPress={() => {
              showAlert('Cancelar Sesión', '¿Deseas descartar el entrenamiento actual?', [
                { text: 'No', style: 'cancel' },
                {
                  text: 'Descartar',
                  style: 'destructive',
                  onPress: () => {
                    resetTimer(true);
                    clearActiveWorkout();
                    onBackToToday();
                  },
                },
              ]);
            }}
          >
            <Text style={styles.cancelButtonText}>Descartar</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.giantTimer}>{formatTimer(seconds)}</Text>

        <View style={styles.timerControlsRow}>
          <TouchableOpacity
            style={[styles.timerButton, isActive ? styles.timerButtonPause : styles.timerButtonPlay]}
            onPress={() => (isActive ? pauseTimer() : startTimer())}
          >
            {isActive ? (
              <>
                <Pause size={20} color="#0F172A" />
                <Text style={styles.timerButtonText}>PAUSA</Text>
              </>
            ) : (
              <>
                <Play size={20} color="#0F172A" fill="#0F172A" />
                <Text style={styles.timerButtonText}>INICIAR</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.timerButtonReset}
            onPress={() => resetTimer(false)}
          >
            <RotateCcw size={18} color="#94A3B8" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.timerButtonFinish}
            onPress={handleOpenFinishModal}
          >
            <Flag size={20} color="#0F172A" />
            <Text style={styles.timerButtonFinishText}>FINALIZAR</Text>
          </TouchableOpacity>
        </View>

        {(() => {
          const next = getNextPendingSet();
          if (!next) return null;
          const lapElapsed = Math.max(0, seconds - lapStartSec);
          const isLast = next.remainingCount === 1;
          return (
            <TouchableOpacity
              style={{
                marginTop: 10,
                backgroundColor: isLast ? '#10B981' : '#38BDF8',
                borderRadius: 12,
                paddingVertical: 11,
                paddingHorizontal: 14,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
              onPress={handleNextStationLap}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#0F172A', fontSize: 10, fontWeight: '900' }}>
                  {isLast ? 'ÚLTIMA ESTACIÓN • TERMINAR Y GUARDAR' : 'SIGUIENTE ESTACIÓN (MARCAR PARCIAL)'}
                </Text>
                <Text style={{ color: '#0F172A', fontSize: 13, fontWeight: '800' }} numberOfLines={1}>
                  {next.set.exerciseName}
                </Text>
              </View>
              <View
                style={{
                  backgroundColor: 'rgba(15, 23, 42, 0.16)',
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 8,
                }}
              >
                <Text style={{ color: '#0F172A', fontSize: 14, fontWeight: '900' }}>
                  {!isActive && seconds === lapStartSec ? '▶ EMPEZAR' : `⏭ ${formatTimer(lapElapsed)}`}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })()}
      </View>

      {/* LISTA DE EJERCICIOS Y SERIES EN VIVO */}
      <ScrollView contentContainerStyle={styles.exerciseScroll}>
        {(Array.isArray(activeWorkout.blocks) ? activeWorkout.blocks : []).map((block, bIdx) => (
          <View key={block.id || bIdx} style={styles.blockContainer}>
            <View style={styles.blockHeader}>
              <Text style={styles.blockTitleBadge}>
                {block.rounds && block.rounds > 1
                  ? `${block.rounds} RONDAS`
                  : String(block.blockType || 'main').toUpperCase()}
              </Text>
              <Text style={styles.blockTitle}>{block.title || `Bloque ${bIdx + 1}`}</Text>
            </View>

            {block.instructions && (
              <Text style={styles.blockInstructionsText}>{block.instructions}</Text>
            )}

            {(Array.isArray(block.sets) ? block.sets : []).map((set, sIdx) => {
              const currentWatts = set.actualWattsAvg ?? set.targetWatts;
              const currentWeight = set.actualWeightKg ?? set.targetWeightKg;
              const currentReps = set.actualReps ?? set.targetReps;
              const currentDist = set.actualDistanceM ?? set.targetDistanceM;
              const rawDuration = set.actualDurationSec ?? set.targetDurationSec ?? 0;
              const currentDurationSec =
                typeof rawDuration === 'number' && Number.isFinite(rawDuration) ? rawDuration : 0;
              const durMin = Math.floor(currentDurationSec / 60);
              const durSec = currentDurationSec % 60;
              const isDone = Boolean(set.completed);
              const exName = String(set.exerciseName || 'Ejercicio');
              const isRowOrSki =
                exName.toLowerCase().includes('remo') ||
                exName.toLowerCase().includes('row') ||
                exName.toLowerCase().includes('ski');
              const paceSec = wattsToRow500mSec(currentWatts ?? undefined) || 120;
              const paceMin = Math.floor(paceSec / 60);
              const paceRemSec = paceSec % 60;

              return (
                <View
                  key={set.id || sIdx}
                  style={[styles.setCard, isDone && styles.setCardCompleted]}
                >
                  <View style={styles.setCardTop}>
                    <View style={styles.setCardInfo}>
                      <Text style={styles.setExerciseName}>{exName}</Text>
                      {set.isNoImpactAlternative && (
                        <Text style={styles.noImpactTag}>ZERO IMPACT ALT</Text>
                      )}
                    </View>

                    {/* Botón de Check Gigante */}
                    <TouchableOpacity
                      style={[styles.checkButtonLarge, isDone && styles.checkButtonLargeActive]}
                      onPress={() => toggleSetCompleted(bIdx, sIdx)}
                    >
                      <Check size={28} color={isDone ? '#0F172A' : '#475569'} strokeWidth={3} />
                    </TouchableOpacity>
                  </View>

                  {/* CASILLAS EDITABLES PARA PESO, TIEMPO, VATIOS Y REPS */}
                  <View style={styles.controlsGrid}>
                    {/* Casilla de Peso / Carga (kg) - Disponible en TODOS los movimientos */}
                    <View style={styles.metricAdjustBox}>
                      <Text style={styles.metricAdjustLabel}>CARGA (KG)</Text>
                      <View style={styles.adjustRow}>
                        <TouchableOpacity
                          style={styles.adjustButtonSmall}
                          onPress={() => handleAdjustWeight(bIdx, sIdx, currentWeight ?? undefined, -2.5)}
                        >
                          <Minus size={16} color="#F8FAFC" />
                        </TouchableOpacity>
                        <TextInput
                          style={styles.numericInputBox}
                          value={currentWeight != null ? String(currentWeight) : ''}
                          onChangeText={(txt) => {
                            const cleaned = txt.replace(',', '.');
                            const val = parseFloat(cleaned);
                            updateActiveSet(bIdx, sIdx, {
                              actualWeightKg: isNaN(val) ? undefined : val,
                            });
                          }}
                          keyboardType="numeric"
                          placeholder="0"
                          placeholderTextColor="#475569"
                        />
                        <TouchableOpacity
                          style={styles.adjustButtonSmall}
                          onPress={() => handleAdjustWeight(bIdx, sIdx, currentWeight ?? undefined, +2.5)}
                        >
                          <Plus size={16} color="#F8FAFC" />
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Casilla de Tiempo (min : seg) para Remos, Piscina, Bici, etc. */}
                    <View style={styles.metricAdjustBox}>
                      <Text style={styles.metricAdjustLabel}>TIEMPO (MIN : SEG)</Text>
                      <View style={styles.timeInputRow}>
                        <TextInput
                          style={styles.timeNumericInput}
                          value={durMin > 0 || currentDurationSec > 0 ? durMin.toString() : ''}
                          onChangeText={(txt) => {
                            const m = Math.max(0, parseInt(txt, 10) || 0);
                            updateActiveSet(bIdx, sIdx, {
                              actualDurationSec: m * 60 + durSec,
                            });
                          }}
                          keyboardType="numeric"
                          placeholder="00"
                          placeholderTextColor="#475569"
                          maxLength={3}
                        />
                        <Text style={styles.timeColon}>:</Text>
                        <TextInput
                          style={styles.timeNumericInput}
                          value={durSec > 0 || currentDurationSec > 0 ? durSec.toString().padStart(2, '0') : ''}
                          onChangeText={(txt) => {
                            const s = Math.min(59, Math.max(0, parseInt(txt, 10) || 0));
                            updateActiveSet(bIdx, sIdx, {
                              actualDurationSec: durMin * 60 + s,
                            });
                          }}
                          keyboardType="numeric"
                          placeholder="00"
                          placeholderTextColor="#475569"
                          maxLength={2}
                        />
                      </View>
                    </View>

                    {/* Control de Ritmo /500m (Remo/SkiErg) */}
                    {set.targetWatts != null && isRowOrSki && (
                      <View style={styles.metricAdjustBox}>
                        <Text style={styles.metricAdjustLabel}>RITMO (/500M)</Text>
                        <View style={styles.adjustRow}>
                          <TouchableOpacity
                            style={styles.adjustButtonSmall}
                            onPress={() => {
                              const nextW = pace500mToWatts(Math.max(70, paceSec - 2));
                              if (nextW) updateActiveSet(bIdx, sIdx, { actualWattsAvg: nextW });
                            }}
                          >
                            <Minus size={16} color="#F8FAFC" />
                          </TouchableOpacity>
                          <View style={styles.timeInputRow}>
                            <TextInput
                              style={[styles.timeNumericInput, { width: 38, color: '#38BDF8' }]}
                              value={paceMin.toString()}
                              onChangeText={(txt) => {
                                const m = Math.max(0, parseInt(txt, 10) || 0);
                                const nextW = pace500mToWatts(m * 60 + paceRemSec);
                                if (nextW) updateActiveSet(bIdx, sIdx, { actualWattsAvg: nextW });
                              }}
                              keyboardType="numeric"
                              maxLength={2}
                            />
                            <Text style={styles.timeColon}>:</Text>
                            <TextInput
                              style={[styles.timeNumericInput, { width: 42, color: '#38BDF8' }]}
                              value={paceRemSec.toString().padStart(2, '0')}
                              onChangeText={(txt) => {
                                const s = Math.min(59, Math.max(0, parseInt(txt, 10) || 0));
                                const nextW = pace500mToWatts(paceMin * 60 + s);
                                if (nextW) updateActiveSet(bIdx, sIdx, { actualWattsAvg: nextW });
                              }}
                              keyboardType="numeric"
                              maxLength={2}
                            />
                          </View>
                          <TouchableOpacity
                            style={styles.adjustButtonSmall}
                            onPress={() => {
                              const nextW = pace500mToWatts(paceSec + 2);
                              if (nextW) updateActiveSet(bIdx, sIdx, { actualWattsAvg: nextW });
                            }}
                          >
                            <Plus size={16} color="#F8FAFC" />
                          </TouchableOpacity>
                        </View>
                        {currentWatts != null && currentWatts > 0 && (
                          <Text style={{ fontSize: 11, fontWeight: '800', color: '#94A3B8', marginTop: 4 }}>
                            {currentWatts} W
                          </Text>
                        )}
                      </View>
                    )}

                    {/* Control de Potencia (W) para Bici */}
                    {set.targetWatts != null && !isRowOrSki && (
                      <View style={styles.metricAdjustBox}>
                        <Text style={styles.metricAdjustLabel}>POTENCIA (W)</Text>
                        <View style={styles.adjustRow}>
                          <TouchableOpacity
                            style={styles.adjustButtonSmall}
                            onPress={() => handleAdjustWatts(bIdx, sIdx, currentWatts ?? undefined, -5)}
                          >
                            <Minus size={16} color="#F8FAFC" />
                          </TouchableOpacity>
                          <TextInput
                            style={[styles.numericInputBox, { color: '#38BDF8' }]}
                            value={currentWatts != null ? String(currentWatts) : ''}
                            onChangeText={(txt) => {
                              const val = parseInt(txt, 10);
                              updateActiveSet(bIdx, sIdx, {
                                actualWattsAvg: isNaN(val) ? undefined : val,
                              });
                            }}
                            keyboardType="numeric"
                            placeholder="0"
                            placeholderTextColor="#475569"
                          />
                          <TouchableOpacity
                            style={styles.adjustButtonSmall}
                            onPress={() => handleAdjustWatts(bIdx, sIdx, currentWatts ?? undefined, +5)}
                          >
                            <Plus size={16} color="#F8FAFC" />
                          </TouchableOpacity>
                        </View>
                        {currentWatts != null && currentWatts > 0 && (
                          <Text style={{ fontSize: 11, fontWeight: '800', color: '#94A3B8', marginTop: 4 }}>
                            ~{wattsToBikeKmh(currentWatts)} km/h
                          </Text>
                        )}
                      </View>
                    )}

                    {/* Control de Reps */}
                    {set.targetReps != null && (
                      <View style={styles.metricAdjustBox}>
                        <Text style={styles.metricAdjustLabel}>REPS</Text>
                        <View style={styles.adjustRow}>
                          <TouchableOpacity
                            style={styles.adjustButtonSmall}
                            onPress={() => handleAdjustReps(bIdx, sIdx, currentReps ?? undefined, -1)}
                          >
                            <Minus size={16} color="#F8FAFC" />
                          </TouchableOpacity>
                          <TextInput
                            style={[styles.numericInputBox, { color: '#10B981' }]}
                            value={currentReps != null ? String(currentReps) : ''}
                            onChangeText={(txt) => {
                              const val = parseInt(txt, 10);
                              updateActiveSet(bIdx, sIdx, {
                                actualReps: isNaN(val) ? undefined : val,
                              });
                            }}
                            keyboardType="numeric"
                            placeholder="0"
                            placeholderTextColor="#475569"
                          />
                          <TouchableOpacity
                            style={styles.adjustButtonSmall}
                            onPress={() => handleAdjustReps(bIdx, sIdx, currentReps ?? undefined, +1)}
                          >
                            <Plus size={16} color="#F8FAFC" />
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}

                    {/* Distancia editable */}
                    {set.targetDistanceM != null && (
                      <View style={styles.metricAdjustBox}>
                        <Text style={styles.metricAdjustLabel}>DISTANCIA (M)</Text>
                        <TextInput
                          style={[styles.numericInputBox, { color: '#CBD5E1', width: 76 }]}
                          value={currentDist != null ? String(currentDist) : ''}
                          onChangeText={(txt) => {
                            const val = parseInt(txt, 10);
                            updateActiveSet(bIdx, sIdx, {
                              actualDistanceM: isNaN(val) ? undefined : val,
                            });
                          }}
                          keyboardType="numeric"
                          placeholder="0"
                          placeholderTextColor="#475569"
                        />
                      </View>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        ))}

        {/* RESUMEN EN VIVO DE TIEMPOS POR ESTACIÓN EN ENTRENAMIENTOS HYROX */}
        {activeWorkout.modality === 'hyrox_adapted' && (() => {
          const allSets = activeWorkout.blocks.flatMap((b) => b.sets);
          const totalStationSec = allSets.reduce(
            (acc, s) => acc + (s.actualDurationSec ?? s.targetDurationSec ?? 0),
            0
          );
          return (
            <View style={[styles.blockContainer, { borderColor: '#F59E0B', borderWidth: 1.5 }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <Text style={[styles.blockTitle, { color: '#F59E0B' }]}>
                  ⏱️ ESTADÍSTICAS POR ESTACIÓN (HYROX)
                </Text>
                {totalStationSec > 0 && (
                  <Text style={{ color: '#10B981', fontWeight: '900', fontSize: 14 }}>
                    Total: {Math.floor(totalStationSec / 60)}:{(totalStationSec % 60).toString().padStart(2, '0')}
                  </Text>
                )}
              </View>
              {allSets.map((s, idx) => {
                const sec = s.actualDurationSec ?? s.targetDurationSec ?? 0;
                const timeLabel = sec > 0
                  ? `${Math.floor(sec / 60)}:${(sec % 60).toString().padStart(2, '0')}`
                  : 'Pendiente';
                return (
                  <View
                    key={s.id || idx}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      paddingVertical: 6,
                      borderTopWidth: idx === 0 ? 0 : 1,
                      borderTopColor: '#1E293B',
                    }}
                  >
                    <Text style={{ color: '#E2E8F0', fontSize: 13, fontWeight: '700', flex: 1 }}>
                      {s.exerciseName}
                    </Text>
                    <Text
                      style={{
                        color: sec > 0 ? '#38BDF8' : '#64748B',
                        fontSize: 13,
                        fontWeight: '900',
                      }}
                    >
                      {timeLabel}
                    </Text>
                  </View>
                );
              })}
            </View>
          );
        })()}

        {/* BOTÓN / FORMULARIO PARA AÑADIR MÁS EJERCICIOS EN VIVO */}
        {!showAddLiveExercise ? (
          <TouchableOpacity
            style={[styles.goBackButton, { backgroundColor: '#1E293B', borderWidth: 1.5, borderColor: '#38BDF8', justifyContent: 'center', marginTop: 4 }]}
            onPress={() => setShowAddLiveExercise(true)}
          >
            <Plus size={18} color="#38BDF8" />
            <Text style={[styles.goBackButtonText, { color: '#38BDF8' }]}>
              AÑADIR OTRO EJERCICIO AL ENTRENO
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={[styles.blockContainer, { borderColor: '#38BDF8', borderWidth: 1.5 }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text style={[styles.blockTitle, { color: '#38BDF8' }]}>➕ AÑADIR EJERCICIO</Text>
              <TouchableOpacity onPress={() => setShowAddLiveExercise(false)}>
                <Text style={{ color: '#94A3B8', fontWeight: '800', fontSize: 12 }}>Cerrar</Text>
              </TouchableOpacity>
            </View>
            <ExerciseVisualPicker
              selectedName={liveNewExName}
              onSelect={(name) => setLiveNewExName(name)}
              includeErgs={true}
            />
            <TextInput
              style={[styles.notesInput, { minHeight: 42, marginBottom: 8 }]}
              value={liveNewExName}
              onChangeText={setLiveNewExName}
              placeholder="O escribe otro ejercicio..."
              placeholderTextColor="#64748B"
            />
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              <TextInput
                style={[styles.notesInput, { flex: 1, minHeight: 42, marginBottom: 0 }]}
                value={liveNewExKg}
                onChangeText={setLiveNewExKg}
                keyboardType="numeric"
                placeholder="Kg"
                placeholderTextColor="#64748B"
              />
              <TextInput
                style={[styles.notesInput, { flex: 1, minHeight: 42, marginBottom: 0 }]}
                value={liveNewExReps}
                onChangeText={setLiveNewExReps}
                keyboardType="numeric"
                placeholder="Reps"
                placeholderTextColor="#64748B"
              />
              <TextInput
                style={[styles.notesInput, { flex: 1, minHeight: 42, marginBottom: 0 }]}
                value={liveNewExDist}
                onChangeText={setLiveNewExDist}
                keyboardType="numeric"
                placeholder="Metros"
                placeholderTextColor="#64748B"
              />
            </View>
            <TouchableOpacity
              style={[styles.goBackButton, { backgroundColor: '#10B981', justifyContent: 'center' }]}
              onPress={handleAppendLiveExercise}
            >
              <Plus size={18} color="#0F172A" />
              <Text style={styles.goBackButtonText}>AÑADIR AHORA</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* MODAL DE FINALIZACIÓN Y RPE */}
      <Modal visible={showFinishModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} style={{ maxHeight: '90%' }}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>REGISTRO DE SESIÓN</Text>

            <View style={styles.durationModalRow}>
              <Text style={styles.notesLabel}>Tiempo total de entrenamiento (min):</Text>
              <TextInput
                style={styles.durationModalInput}
                value={manualDurationMin}
                onChangeText={setManualDurationMin}
                keyboardType="numeric"
                placeholder="45"
                placeholderTextColor="#64748B"
                maxLength={3}
              />
            </View>

            <Text style={styles.notesLabel}>Datos del Reloj / Strava (opcional):</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              <TextInput
                style={[styles.durationModalInput, { flex: 1, fontSize: 13 }]}
                value={avgHrInput}
                onChangeText={setAvgHrInput}
                keyboardType="numeric"
                placeholder="FC media"
                placeholderTextColor="#64748B"
                maxLength={3}
              />
              <TextInput
                style={[styles.durationModalInput, { flex: 1, fontSize: 13 }]}
                value={maxHrInput}
                onChangeText={setMaxHrInput}
                keyboardType="numeric"
                placeholder="FC pico"
                placeholderTextColor="#64748B"
                maxLength={3}
              />
              <TextInput
                style={[styles.durationModalInput, { flex: 1, fontSize: 13 }]}
                value={caloriesInput}
                onChangeText={setCaloriesInput}
                keyboardType="numeric"
                placeholder="Kcal"
                placeholderTextColor="#64748B"
                maxLength={4}
              />
            </View>

            <Text style={styles.modalSubtitle}>¿Qué nivel de esfuerzo percibido (RPE) has sentido?</Text>

            <TouchableOpacity
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: includeInStats ? 'rgba(245, 158, 11, 0.16)' : '#0F172A',
                borderWidth: 1.5,
                borderColor: includeInStats ? '#F59E0B' : '#334155',
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 10,
                marginBottom: 12,
              }}
              onPress={() => setIncludeInStats((v) => !v)}
            >
              <Text style={{ color: includeInStats ? '#F59E0B' : '#94A3B8', fontSize: 12.5, fontWeight: '800', flex: 1 }}>
                {includeInStats
                  ? '⭐ Favorito (entra en Tus Marcas y Progresión)'
                  : '☆ Entreno normal (solo Historial, Volumen y Km)'}
              </Text>
              <Text style={{ color: includeInStats ? '#F59E0B' : '#64748B', fontSize: 12, fontWeight: '900' }}>
                {includeInStats ? 'SÍ' : 'NO'}
              </Text>
            </TouchableOpacity>

            <View style={styles.rpeSelector}>
              {[6, 7, 8, 9, 10].map((num) => (
                <TouchableOpacity
                  key={num}
                  style={[styles.rpeButton, rpe === num && styles.rpeButtonActive]}
                  onPress={() => setRpe(num)}
                >
                  <Text style={[styles.rpeButtonText, rpe === num && styles.rpeButtonTextActive]}>
                    {num}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.notesLabel}>¿Qué sentiste entrenando? (Impresiones para tu Coach):</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
              {QUICK_FEELINGS.map((feel) => (
                <TouchableOpacity
                  key={feel}
                  style={{
                    backgroundColor: '#0F172A',
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: '#334155',
                  }}
                  onPress={() => setNotes((prev) => (prev ? `${prev}. ${feel}` : feel))}
                >
                  <Text style={{ color: '#CBD5E1', fontSize: 11, fontWeight: '700' }}>{feel}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.notesInput}
              placeholder="Cuéntale al entrenador cómo te notaste, cargas, respiración o molestias..."
              placeholderTextColor="#64748B"
              value={notes}
              onChangeText={setNotes}
              multiline
            />

            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setShowFinishModal(false)}
                disabled={isAnalyzingFinish}
              >
                <Text style={styles.modalCancelText}>Volver</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSaveButton, isAnalyzingFinish && { opacity: 0.7 }]}
                onPress={handleConfirmFinish}
                disabled={isAnalyzingFinish}
              >
                <Text style={styles.modalSaveText}>
                  {isAnalyzingFinish ? 'ANALIZANDO...' : 'ENVIAR Y GUARDAR'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 0,
    backgroundColor: '#0F172A',
  },
  emptyContainer: {
    flex: 1,
    backgroundColor: '#0F172A',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#F8FAFC',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#94A3B8',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  goBackButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F59E0B',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    gap: 8,
  },
  goBackButtonText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
    flexShrink: 1,
    textAlign: 'center',
  },
  timerHud: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    borderBottomWidth: 2,
    borderBottomColor: '#334155',
  },
  timerHudTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  workoutHeaderTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#94A3B8',
    flex: 1,
  },
  cancelButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  cancelButtonText: {
    fontSize: 12,
    color: '#EF4444',
    fontWeight: '700',
  },
  giantTimer: {
    fontSize: 48,
    fontWeight: '900',
    color: '#F8FAFC',
    textAlign: 'center',
    letterSpacing: 2,
    marginVertical: 4,
    fontVariant: ['tabular-nums'],
  },
  timerControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  timerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    gap: 8,
  },
  timerButtonPlay: {
    backgroundColor: '#10B981',
  },
  timerButtonPause: {
    backgroundColor: '#F59E0B',
  },
  timerButtonText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
  },
  timerButtonReset: {
    backgroundColor: '#334155',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerButtonFinish: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#38BDF8',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
    gap: 6,
  },
  timerButtonFinishText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
  },
  exerciseScroll: {
    padding: 16,
    paddingBottom: 40,
    gap: 16,
  },
  blockContainer: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  blockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  blockTitleBadge: {
    fontSize: 10,
    fontWeight: '900',
    color: '#F59E0B',
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  blockTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#F8FAFC',
  },
  blockInstructionsText: {
    fontSize: 12,
    color: '#94A3B8',
    marginBottom: 10,
    fontStyle: 'italic',
  },
  setCard: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 14,
    marginTop: 10,
    borderWidth: 1.5,
    borderColor: '#334155',
  },
  setCardCompleted: {
    borderColor: '#10B981',
    backgroundColor: 'rgba(16, 185, 129, 0.05)',
  },
  setCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  setCardInfo: {
    flex: 1,
  },
  setExerciseName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#F8FAFC',
  },
  noImpactTag: {
    fontSize: 10,
    fontWeight: '800',
    color: '#10B981',
    marginTop: 2,
  },
  checkButtonLarge: {
    backgroundColor: '#1E293B',
    width: 52,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#334155',
  },
  checkButtonLargeActive: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  controlsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metricAdjustBox: {
    backgroundColor: '#1E293B',
    padding: 8,
    borderRadius: 10,
    minWidth: 110,
    flex: 1,
  },
  metricAdjustLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748B',
    marginBottom: 4,
  },
  adjustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  adjustButtonSmall: {
    backgroundColor: '#334155',
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValueWatts: {
    fontSize: 15,
    fontWeight: '900',
    color: '#10B981',
  },
  metricValueKg: {
    fontSize: 15,
    fontWeight: '900',
    color: '#F59E0B',
  },
  metricValueReps: {
    fontSize: 15,
    fontWeight: '900',
    color: '#38BDF8',
  },
  metricValueDist: {
    fontSize: 15,
    fontWeight: '900',
    color: '#E2E8F0',
    marginTop: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#1E293B',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#334155',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#F8FAFC',
    marginBottom: 6,
  },
  modalSubtitle: {
    fontSize: 13,
    color: '#94A3B8',
    marginBottom: 16,
  },
  rpeSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  rpeButton: {
    flex: 1,
    backgroundColor: '#0F172A',
    paddingVertical: 12,
    marginHorizontal: 3,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  rpeButtonActive: {
    backgroundColor: '#F59E0B',
    borderColor: '#F59E0B',
  },
  rpeButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#94A3B8',
  },
  rpeButtonTextActive: {
    color: '#0F172A',
  },
  notesLabel: {
    fontSize: 12,
    color: '#94A3B8',
    marginBottom: 6,
    fontWeight: '700',
  },
  notesInput: {
    backgroundColor: '#0F172A',
    borderRadius: 10,
    padding: 12,
    color: '#F8FAFC',
    fontSize: 13,
    minHeight: 80,
    textAlignVertical: 'top',
    marginBottom: 20,
  },
  modalButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modalCancelButton: {
    flex: 1,
    backgroundColor: '#334155',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalCancelText: {
    color: '#F8FAFC',
    fontWeight: '700',
  },
  modalSaveButton: {
    flex: 2,
    backgroundColor: '#10B981',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalSaveText: {
    color: '#0F172A',
    fontWeight: '900',
  },
  numericInputBox: {
    backgroundColor: '#1E293B',
    color: '#F59E0B',
    fontSize: 16,
    fontWeight: '900',
    minWidth: 52,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    textAlign: 'center',
  },
  timeInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timeNumericInput: {
    backgroundColor: '#1E293B',
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '900',
    width: 44,
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    textAlign: 'center',
  },
  timeColon: {
    color: '#94A3B8',
    fontSize: 16,
    fontWeight: '900',
  },
  durationModalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    gap: 10,
  },
  durationModalInput: {
    backgroundColor: '#0F172A',
    color: '#F59E0B',
    fontSize: 16,
    fontWeight: '900',
    width: 72,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    textAlign: 'center',
  },
});
