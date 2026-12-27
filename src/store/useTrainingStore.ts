import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Workout, UserProfile, PersonalRecord, ChatMessage, WorkoutSet, StatEntry } from '../types/training';
import { cloudSyncService } from '../services/cloudSyncService';
import { normalizeWorkout } from '../utils/workoutNormalizer';

export type AppUserId = 'oscar' | 'sara';

export type DeletedBackup =
  | { kind: 'workout'; item: Workout; index: number; label: string }
  | { kind: 'stat'; item: StatEntry; index: number; label: string };

interface TrainingState {
  activeUserId: AppUserId | null;
  profile: UserProfile;
  workouts: Workout[];
  activeWorkout: Workout | null;
  records: PersonalRecord[];
  chatHistory: ChatMessage[];
  statEntries: StatEntry[];
  lastDeletedItem: DeletedBackup | null;
  isLoaded: boolean;

  // Acciones
  loadState: () => Promise<void>;
  selectUser: (userId: AppUserId) => Promise<void>;
  logoutUser: () => void;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  setActiveWorkout: (workout: Workout | null) => Promise<void>;
  updateActiveSet: (blockIndex: number, setIndex: number, updates: Partial<WorkoutSet>) => void;
  toggleSetCompleted: (blockIndex: number, setIndex: number) => void;
  finishActiveWorkout: (feedback?: {
    postRpe?: number;
    notes?: string;
    durationMin?: number;
    actualDurationSec?: number;
    coachFeedback?: string;
    avgHr?: number;
    maxHr?: number;
    calories?: number;
    includeInStats?: boolean;
  }) => Promise<Workout | null>;
  addWorkout: (workout: Workout) => Promise<void>;
  logManualWorkout: (workout: Workout) => Promise<void>;
  updateWorkout: (workout: Workout) => Promise<void>;
  deleteWorkout: (id: string) => Promise<void>;
  toggleWorkoutStar: (id: string) => Promise<void>;
  addChatMessage: (msg: ChatMessage) => Promise<void>;
  addStatEntry: (entry: StatEntry) => Promise<void>;
  addStatEntries: (entries: StatEntry[]) => Promise<void>;
  deleteStatEntry: (id: string) => Promise<void>;
  recalculateStats: () => Promise<number>;
  undoLastDelete: () => Promise<void>;
  dismissLastDeleted: () => void;
  clearActiveWorkout: () => void;
  syncToCloud: () => Promise<boolean>;
  syncFromCloud: () => Promise<boolean>;
}

const DEFAULT_PROFILE: UserProfile = {
  name: 'Atleta HyroxLab',
  weightKg: 78,
  heightCm: 180,
  restingHr: 52,
  maxHr: 186,
  bikeFtpWatts: 230,       // Test 20 min en bici
  rowFtpWatts: 215,        // Vatios equivalentes en remo 2000m / 5 min
  row2000mBestSec: 420,    // 7:00 en 2000m
  swimCssPace100mSec: 105, // 1:45 / 100m
  noImpactEnforced: true,
  geminiApiKey: '',
};

const INITIAL_MOCK_WORKOUTS: Workout[] = [
  {
    id: 'mock_1',
    title: 'Hyrox Engine: Remo + Trineo (Sin Impacto)',
    modality: 'hyrox_adapted',
    status: 'completed',
    scheduledDate: '2026-11-16',
    durationMin: 55,
    actualDurationSec: 3240,
    completedAt: '2026-11-16T18:30:00Z',
    postRpe: 8,
    athleteNotes: 'Sensaciones brutales en el remo. Cero dolor de rodilla.',
    heartRate: {
      avgHr: 154,
      maxHr: 178,
      restingHr: 52,
      timeInZ1Sec: 300,
      timeInZ2Sec: 900,
      timeInZ3Sec: 1200,
      timeInZ4Sec: 600,
      timeInZ5Sec: 240,
    },
    blocks: [
      {
        id: 'b1',
        blockType: 'warmup',
        title: 'Calentamiento Progresivo',
        sets: [
          {
            id: 's1',
            exerciseName: 'SkiErg',
            targetWatts: 150,
            actualWattsAvg: 152,
            targetDurationSec: 300,
            actualDurationSec: 300,
            completed: true,
          },
        ],
      },
      {
        id: 'b2',
        blockType: 'main',
        title: 'Bloque Principal Hyrox Aeróbico',
        rounds: 4,
        sets: [
          {
            id: 's2',
            exerciseName: 'Remo Ergómetro (RowErg)',
            targetWatts: 205,
            actualWattsAvg: 208,
            targetDistanceM: 1000,
            actualDistanceM: 1000,
            actualDurationSec: 228,
            completed: true,
          },
          {
            id: 's3',
            exerciseName: 'Sled Push (Trineo empuje)',
            targetWeightKg: 125,
            actualWeightKg: 125,
            targetDistanceM: 50,
            actualDistanceM: 50,
            completed: true,
          },
        ],
      },
    ],
  },
  {
    id: 'mock_2',
    title: 'Fuerza Máxima: Tren Inferior & Core',
    modality: 'strength',
    status: 'completed',
    scheduledDate: '2026-11-17',
    durationMin: 50,
    actualDurationSec: 3000,
    completedAt: '2026-11-17T19:00:00Z',
    postRpe: 7,
    blocks: [
      {
        id: 'b3',
        blockType: 'main',
        title: 'Sobrecarga Progresiva Trap Bar',
        sets: [
          {
            id: 's4',
            exerciseName: 'Peso Muerto (Trap Bar)',
            targetReps: 5,
            actualReps: 5,
            targetWeightKg: 130,
            actualWeightKg: 130,
            completed: true,
          },
          {
            id: 's5',
            exerciseName: 'Weighted Step-Ups',
            targetReps: 10,
            actualReps: 10,
            targetWeightKg: 24,
            actualWeightKg: 24,
            completed: true,
          },
        ],
      },
    ],
  },
];

const INITIAL_RECORDS: PersonalRecord[] = [
  {
    id: 'pr_1',
    exerciseName: 'Remo Ergómetro (RowErg)',
    metricType: 'max_watts',
    recordValue: 345,
    unit: 'W',
    date: '2026-11-10',
    workoutTitle: 'Test Potencia Anaeróbica',
  },
  {
    id: 'pr_2',
    exerciseName: 'Remo 2000m',
    metricType: 'best_time',
    recordValue: 420,
    unit: 'seg (7:00)',
    date: '2026-10-28',
    workoutTitle: 'Test 2k Row Erg',
  },
  {
    id: 'pr_3',
    exerciseName: 'Peso Muerto (Trap Bar)',
    metricType: '1RM_kg',
    recordValue: 155,
    unit: 'kg',
    date: '2026-11-12',
    workoutTitle: 'Test Fuerza Máxima',
  },
  {
    id: 'pr_4',
    exerciseName: 'BikeErg 20 min FTP',
    metricType: 'max_watts',
    recordValue: 242,
    unit: 'W',
    date: '2026-11-02',
    workoutTitle: 'FTP 20 min Test',
  },
];

const INITIAL_CHAT: ChatMessage[] = [
  {
    id: 'msg_welcome',
    sender: 'coach',
    text: '¡Hola! Soy tu entrenador personal de HyroxLab. Estoy configurado con restricción estricta de CERO IMPACTO: sustituimos toda carrera por remo, SkiErg o bici, y cualquier salto por step-ups o step-burpees. ¿Cuánto tiempo tienes hoy para entrenar y cómo te sientes?',
    timestamp: new Date().toISOString(),
  },
];

const INITIAL_STAT_ENTRIES: StatEntry[] = [
  {
    id: 'st_1a',
    category: 'strength',
    name: 'Sentadilla (Back Squat)',
    weightKg: 95,
    reps: 5,
    date: '2026-10-25',
  },
  {
    id: 'st_1b',
    category: 'strength',
    name: 'Sentadilla (Back Squat)',
    weightKg: 102.5,
    reps: 5,
    date: '2026-11-05',
  },
  {
    id: 'st_1',
    category: 'strength',
    name: 'Sentadilla (Back Squat)',
    weightKg: 110,
    reps: 5,
    date: '2026-11-16',
  },
  {
    id: 'st_2',
    category: 'strength',
    name: 'Press Banca',
    weightKg: 85,
    reps: 6,
    date: '2026-11-17',
  },
  {
    id: 'st_3a',
    category: 'crossfit',
    name: 'Fran',
    durationSec: 325, // 5:25
    notes: '21-15-9 Thrusters 42.5kg + Pull-ups',
    date: '2026-10-20',
  },
  {
    id: 'st_3b',
    category: 'crossfit',
    name: 'Fran',
    durationSec: 298, // 4:58
    notes: '21-15-9 Thrusters 42.5kg + Pull-ups',
    date: '2026-11-02',
  },
  {
    id: 'st_3',
    category: 'crossfit',
    name: 'Fran',
    durationSec: 275, // 4:35
    notes: '21-15-9 Thrusters 42.5kg + Pull-ups',
    date: '2026-11-15',
  },
  {
    id: 'st_4a',
    category: 'rowing',
    name: '2.000m Remo',
    distanceM: 2000,
    durationSec: 448, // 7:28
    watts: 195,
    date: '2026-10-18',
  },
  {
    id: 'st_4b',
    category: 'rowing',
    name: '2.000m Remo',
    distanceM: 2000,
    durationSec: 432, // 7:12
    watts: 208,
    date: '2026-11-01',
  },
  {
    id: 'st_4',
    category: 'rowing',
    name: '2.000m Remo',
    distanceM: 2000,
    durationSec: 420, // 7:00
    watts: 220,
    date: '2026-11-16',
  },
  {
    id: 'st_5a',
    category: 'bike',
    name: '4 km BikeErg',
    distanceM: 4000,
    durationSec: 418, // 6:58
    watts: 220,
    date: '2026-10-22',
  },
  {
    id: 'st_5',
    category: 'bike',
    name: '4 km BikeErg',
    distanceM: 4000,
    durationSec: 390, // 6:30
    watts: 245,
    date: '2026-11-17',
  },
  {
    id: 'st_6a',
    category: 'swimming',
    name: '400m Crol',
    distanceM: 400,
    durationSec: 435, // 7:15
    date: '2026-10-28',
  },
  {
    id: 'st_6',
    category: 'swimming',
    name: '400m Crol',
    distanceM: 400,
    durationSec: 410, // 6:50
    date: '2026-11-18',
  },
];

const getDefaultProfile = (userId: AppUserId): UserProfile => {
  if (userId === 'sara') {
    return {
      ...DEFAULT_PROFILE,
      name: 'Sara',
      weightKg: 62,
      heightCm: 168,
      restingHr: 56,
      maxHr: 190,
      bikeFtpWatts: 185,
      rowFtpWatts: 170,
      assessmentCompleted: false,
      progressionWeek: 1,
    };
  }
  return {
    ...DEFAULT_PROFILE,
    name: 'Oscar',
    assessmentCompleted: false,
    progressionWeek: 1,
  };
};

const getStorageKeys = (userId: AppUserId | null) => {
  const prefix = userId ? `@hyroxlab_${userId}` : '@hyroxlab';
  return {
    PROFILE: `${prefix}_profile`,
    WORKOUTS: `${prefix}_workouts`,
    ACTIVE_WORKOUT: `${prefix}_active_workout`,
    RECORDS: `${prefix}_records`,
    CHAT: `${prefix}_chat`,
    STAT_ENTRIES: `${prefix}_stat_entries`,
  };
};

const HYROX_STATION_KEYWORDS = [
  'skierg',
  'sled',
  'burpee broad',
  'farmers',
  'lunges',
  'zancadas',
  'wall ball',
  'wallball',
  'roxzone',
  'carrera km',
];

function isStrengthRowingName(exLower: string): boolean {
  return (
    exLower.includes('remo con barra') ||
    exLower.includes('remo manc') ||
    exLower.includes('remo en punta') ||
    exLower.includes('remo gironda') ||
    exLower.includes('pendlay') ||
    exLower.includes('seal row')
  );
}

function classifyExerciseCategory(
  exerciseName: string,
  workoutModality: Workout['modality']
): StatEntry['category'] {
  if (workoutModality === 'other_sport') return 'sports';
  const exLower = exerciseName.toLowerCase();

  // Detectar por nombre del ejercicio primero para que los entrenos combinados/creados
  // manden cada ejercicio a su estadística correspondiente (remo -> remo, bici -> bici, etc.)
  if (!isStrengthRowingName(exLower) && (exLower.includes('remo') || exLower.includes('rowerg') || exLower.includes('concept2 row'))) {
    return 'rowing';
  }
  if (exLower.includes('bici') || exLower.includes('bike')) {
    return 'bike';
  }
  if (/\b(nadar|natación|natacion|crol|piscina|espalda|braza)\b/.test(exLower)) {
    return 'swimming';
  }
  if (
    !HYROX_STATION_KEYWORDS.some((k) => exLower.includes(k)) &&
    /\b(carrera|correr|running|run|trote)\b/.test(exLower)
  ) {
    return 'running';
  }
  if (HYROX_STATION_KEYWORDS.some((k) => exLower.includes(k)) || exLower.includes('hyrox')) {
    return 'hyrox';
  }
  if (
    exLower.includes('sentadilla') ||
    exLower.includes('peso muerto') ||
    exLower.includes('press') ||
    exLower.includes('dominada') ||
    exLower.includes('hip thrust') ||
    exLower.includes('curl') ||
    isStrengthRowingName(exLower)
  ) {
    return 'strength';
  }

  // Respaldo según modalidad del entrenamiento
  if (workoutModality === 'running') return 'running';
  if (workoutModality === 'rowing') return 'rowing';
  if (workoutModality === 'bike_erg') return 'bike';
  if (workoutModality === 'swimming') return 'swimming';
  if (workoutModality === 'hyrox_adapted') return 'hyrox';
  if (workoutModality === 'crossfit_no_impact') return 'crossfit';
  return 'strength';
}

function buildStatEntriesForSet(
  s: WorkoutSet,
  workout: Workout,
  dateStr: string,
  idPrefix: string
): StatEntry[] {
  const wKg = s.actualWeightKg ?? s.targetWeightKg;
  const reps = s.actualReps ?? s.targetReps;
  const dur = s.actualDurationSec ?? s.targetDurationSec;
  const dist = s.actualDistanceM ?? s.targetDistanceM;
  const watts = s.actualWattsAvg ?? s.targetWatts;

  const fallbackDur = dur ?? workout.actualDurationSec;
  if (!wKg && !reps && !fallbackDur && !watts && !dist && workout.modality !== 'other_sport') {
    return [];
  }

  const exLower = s.exerciseName.toLowerCase();
  const primaryCat = classifyExerciseCategory(s.exerciseName, workout.modality);
  const name = workout.modality === 'other_sport' ? workout.title : s.exerciseName;
  const baseEntry: StatEntry = {
    id: `${idPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    workoutId: workout.id,
    category: primaryCat,
    name,
    weightKg: wKg,
    reps,
    distanceM: dist,
    durationSec: dur ?? (workout.modality === 'other_sport' || (!wKg && !watts && !dist && !reps) ? workout.actualDurationSec : undefined),
    watts,
    date: dateStr,
  };

  const results: StatEntry[] = [baseEntry];

  // Si es un entrenamiento Hyrox y la estación es Remo/Bici/Carrera,
  // guardar también en Hyrox (tiempo por estación) si la categoría primaria fue otra (ej. rowing/bike/running)
  if (
    workout.modality === 'hyrox_adapted' &&
    primaryCat !== 'hyrox' &&
    (exLower.includes('remo') || exLower.includes('row') || exLower.includes('bici') || exLower.includes('bike') || exLower.includes('carrera') || exLower.includes('run'))
  ) {
    results.push({
      ...baseEntry,
      id: `${idPrefix}_hyx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      category: 'hyrox',
    });
  }

  return results;
}

export const useTrainingStore = create<TrainingState>((set, get) => ({
  activeUserId: null,
  profile: DEFAULT_PROFILE,
  workouts: INITIAL_MOCK_WORKOUTS,
  activeWorkout: null,
  records: INITIAL_RECORDS,
  chatHistory: INITIAL_CHAT,
  statEntries: INITIAL_STAT_ENTRIES,
  lastDeletedItem: null,
  isLoaded: false,

  loadState: async () => {
    // Al iniciar, dejamos que el usuario elija entre Oscar y Sara
    set({ isLoaded: true });
  },

  selectUser: async (userId: AppUserId) => {
    set({ isLoaded: false });
    const keys = getStorageKeys(userId);
    const defaultProf = getDefaultProfile(userId);
    try {
      const [savedProfile, savedWorkouts, savedActive, savedRecords, savedChat, savedStats] = await Promise.all([
        AsyncStorage.getItem(keys.PROFILE),
        AsyncStorage.getItem(keys.WORKOUTS),
        AsyncStorage.getItem(keys.ACTIVE_WORKOUT),
        AsyncStorage.getItem(keys.RECORDS),
        AsyncStorage.getItem(keys.CHAT),
        AsyncStorage.getItem(keys.STAT_ENTRIES),
      ]);

      set({
        activeUserId: userId,
        profile: savedProfile ? JSON.parse(savedProfile) : defaultProf,
        workouts: savedWorkouts ? JSON.parse(savedWorkouts) : INITIAL_MOCK_WORKOUTS,
        activeWorkout: savedActive ? normalizeWorkout(JSON.parse(savedActive)) : null,
        records: savedRecords ? JSON.parse(savedRecords) : INITIAL_RECORDS,
        chatHistory: savedChat ? JSON.parse(savedChat) : INITIAL_CHAT,
        statEntries: savedStats ? JSON.parse(savedStats) : INITIAL_STAT_ENTRIES,
        isLoaded: true,
      });

      // Sincronización automática desde la nube (Supabase) si está configurada
      get().syncFromCloud().catch(() => {});
    } catch (e) {
      console.warn('Error loading user storage, using defaults:', e);
      set({
        activeUserId: userId,
        profile: defaultProf,
        isLoaded: true,
      });
    }
  },

  logoutUser: () => {
    set({ activeUserId: null });
  },

  updateProfile: async (updates) => {
    const keys = getStorageKeys(get().activeUserId);
    const updated = { ...get().profile, ...updates };
    set({ profile: updated });
    await AsyncStorage.setItem(keys.PROFILE, JSON.stringify(updated));
    get().syncToCloud().catch(() => {});
  },

  setActiveWorkout: async (workout) => {
    const keys = getStorageKeys(get().activeUserId);
    const sanitized = workout ? normalizeWorkout(workout) : null;
    set({ activeWorkout: sanitized });
    if (sanitized) {
      await AsyncStorage.setItem(keys.ACTIVE_WORKOUT, JSON.stringify(sanitized));
    } else {
      await AsyncStorage.removeItem(keys.ACTIVE_WORKOUT);
    }
  },

  updateActiveSet: (blockIndex, setIndex, updates) => {
    const active = get().activeWorkout;
    if (!active) return;

    const newBlocks = [...active.blocks];
    const targetBlock = { ...newBlocks[blockIndex] };
    const newSets = [...targetBlock.sets];
    newSets[setIndex] = { ...newSets[setIndex], ...updates };
    targetBlock.sets = newSets;
    newBlocks[blockIndex] = targetBlock;

    const updatedWorkout = { ...active, blocks: newBlocks };
    set({ activeWorkout: updatedWorkout });
    const keys = getStorageKeys(get().activeUserId);
    AsyncStorage.setItem(keys.ACTIVE_WORKOUT, JSON.stringify(updatedWorkout));
  },

  toggleSetCompleted: (blockIndex, setIndex) => {
    const active = get().activeWorkout;
    if (!active) return;
    const currentCompleted = active.blocks[blockIndex]?.sets[setIndex]?.completed ?? false;
    get().updateActiveSet(blockIndex, setIndex, { completed: !currentCompleted });
  },

  finishActiveWorkout: async (feedback) => {
    const active = get().activeWorkout;
    if (!active) return null;

    const includeInStats =
      feedback?.includeInStats !== undefined
        ? feedback.includeInStats
        : Boolean(active.isStarred || active.isAssessment || active.isMonthlyTest);

    const completedWorkout: Workout = {
      ...active,
      status: 'completed',
      isStarred: includeInStats,
      completedAt: new Date().toISOString(),
      durationMin: feedback?.durationMin ?? active.durationMin,
      actualDurationSec: feedback?.actualDurationSec ?? active.actualDurationSec,
      postRpe: feedback?.postRpe ?? 7,
      athleteNotes: feedback?.notes,
      coachFeedback: feedback?.coachFeedback,
      calories: feedback?.calories,
      heartRate:
        feedback?.avgHr || feedback?.maxHr
          ? { ...active.heartRate, avgHr: feedback.avgHr, maxHr: feedback.maxHr }
          : active.heartRate,
    };

    // Detección automática de nuevos PRs (solo si el usuario eligió incluir en estadísticas/récords)
    const currentRecords = [...get().records];
    let newRecordsFound = false;

    if (includeInStats) {
      for (const block of completedWorkout.blocks) {
      for (const s of block.sets) {
        if (!s.completed) continue;

        // Comprobar vatios máximos
        if (s.actualWattsAvg) {
          const existing = currentRecords.find(
            (r) => r.exerciseName === s.exerciseName && r.metricType === 'max_watts'
          );
          if (!existing || s.actualWattsAvg > existing.recordValue) {
            newRecordsFound = true;
            if (existing) {
              existing.recordValue = s.actualWattsAvg;
              existing.date = new Date().toISOString().split('T')[0];
              existing.workoutTitle = completedWorkout.title;
            } else {
              currentRecords.push({
                id: 'pr_' + Date.now() + Math.random().toString(36).substring(2, 5),
                exerciseName: s.exerciseName,
                metricType: 'max_watts',
                recordValue: s.actualWattsAvg,
                unit: 'W',
                date: new Date().toISOString().split('T')[0],
                workoutTitle: completedWorkout.title,
              });
            }
          }
        }

        // Comprobar peso máximo (kg)
        if (s.actualWeightKg) {
          const existing = currentRecords.find(
            (r) => r.exerciseName === s.exerciseName && r.metricType === '1RM_kg'
          );
          if (!existing || s.actualWeightKg > existing.recordValue) {
            newRecordsFound = true;
            if (existing) {
              existing.recordValue = s.actualWeightKg;
              existing.date = new Date().toISOString().split('T')[0];
              existing.workoutTitle = completedWorkout.title;
            } else {
              currentRecords.push({
                id: 'pr_' + Date.now() + Math.random().toString(36).substring(2, 5),
                exerciseName: s.exerciseName,
                metricType: '1RM_kg',
                recordValue: s.actualWeightKg,
                unit: 'kg',
                date: new Date().toISOString().split('T')[0],
                workoutTitle: completedWorkout.title,
              });
            }
          }
        }
      }
    }
    }

    const updatedWorkouts = [completedWorkout, ...get().workouts];
    const currentProfile = get().profile;
    const keys = getStorageKeys(get().activeUserId);

    // Sincronizar automáticamente las marcas completadas hacia Estadísticas (solo si el usuario lo eligió)
    const newStatEntries: StatEntry[] = [...get().statEntries];
    let statsChanged = false;
    const todayIso = new Date().toISOString().split('T')[0];

    if (includeInStats) {
      for (const block of completedWorkout.blocks) {
        for (const s of block.sets) {
          if (!s.completed) continue;
          const created = buildStatEntriesForSet(s, completedWorkout, todayIso, 'st_auto');
          if (created.length > 0) {
            newStatEntries.unshift(...created);
            statsChanged = true;
          }
        }
      }
    }

    if (includeInStats && completedWorkout.modality === 'hyrox_adapted') {
      const stationTimes = completedWorkout.blocks
        .flatMap((b) => b.sets)
        .filter((s) => s.completed && (s.actualDurationSec ?? s.targetDurationSec ?? 0) > 0);
      const totalHyroxSec =
        stationTimes.length >= 2
          ? stationTimes.reduce((acc, s) => acc + (s.actualDurationSec ?? s.targetDurationSec ?? 0), 0)
          : completedWorkout.actualDurationSec || (completedWorkout.durationMin ? completedWorkout.durationMin * 60 : 0);

      if (totalHyroxSec > 0) {
        const titleLower = completedWorkout.title.toLowerCase();
        if (titleLower.includes('half-sim')) {
          const estLowMin = Math.round((totalHyroxSec * 2.1) / 60);
          const estHighMin = Math.round((totalHyroxSec * 2.2) / 60);
          newStatEntries.unshift({
            id: 'st_auto_hsim_' + Date.now(),
            workoutId: completedWorkout.id,
            category: 'hyrox',
            name: 'HYROX Half-Sim (Total)',
            durationSec: totalHyroxSec,
            notes: `Estimación Hyrox completo (×2,10–2,20): ${estLowMin}–${estHighMin} min`,
            date: todayIso,
          });
          statsChanged = true;
        } else if (titleLower.includes('pft')) {
          const mins = totalHyroxSec / 60;
          const levelNote =
            mins < 21
              ? 'Nivel Top (<21 min)'
              : mins < 25
              ? 'Nivel Open Sólido (<25 min)'
              : 'Base en construcción (Ref. Open <25 min)';
          newStatEntries.unshift({
            id: 'st_auto_pft_' + Date.now(),
            workoutId: completedWorkout.id,
            category: 'hyrox',
            name: 'HYROX PFT (Total)',
            durationSec: totalHyroxSec,
            notes: levelNote,
            date: todayIso,
          });
          statsChanged = true;
        } else if (stationTimes.length >= 2) {
          newStatEntries.unshift({
            id: 'st_auto_hyx_tot_' + Date.now(),
            workoutId: completedWorkout.id,
            category: 'hyrox',
            name: 'Hyrox Completo (Total)',
            durationSec: totalHyroxSec,
            notes: `${stationTimes.length} estaciones registradas`,
            date: todayIso,
          });
          statsChanged = true;
        }
      }
    }

    // Análisis de Test Inicial o Progresión Semanal Automática
    let updatedProfile = { ...currentProfile };
    let updatedChat = [...get().chatHistory];
    let profileChanged = false;
    let chatChanged = false;

    if (completedWorkout.isAssessment) {
      let measuredBikeW = currentProfile.bikeFtpWatts;
      let measuredRowW = currentProfile.rowFtpWatts;

      for (const b of completedWorkout.blocks) {
        for (const s of b.sets) {
          const nameLower = s.exerciseName.toLowerCase();
          if (nameLower.includes('bici') && s.actualWattsAvg) {
            measuredBikeW = Math.round(s.actualWattsAvg * 0.94);
          }
          if (nameLower.includes('remo') && s.actualWattsAvg) {
            measuredRowW = Math.round(s.actualWattsAvg * 0.95);
          }
        }
      }

      const avgWkg = ((measuredBikeW + measuredRowW) / 2) / (currentProfile.weightKg || 75);
      let level: UserProfile['fitnessLevel'] = 'intermedio';
      if (avgWkg < 2.2) level = 'principiante';
      else if (avgWkg < 2.95) level = 'intermedio';
      else if (avgWkg < 3.6) level = 'avanzado';
      else level = 'elite';

      updatedProfile = {
        ...currentProfile,
        bikeFtpWatts: measuredBikeW,
        rowFtpWatts: measuredRowW,
        fitnessLevel: level,
        assessmentCompleted: true,
        progressionWeek: 1,
      };
      profileChanged = true;

      updatedChat.push({
        id: 'msg_coach_test_' + Date.now(),
        sender: 'coach',
        text: `¡Brutal trabajo en el Test Inicial, ${currentProfile.name}! He analizado tus marcas: tu nivel actual es ${level.toUpperCase()} (FTP Bici: ${measuredBikeW} W | Potencia Remo: ${measuredRowW} W). A partir de ahora todos tus entrenamientos se ajustarán con sobrecarga progresiva semanal (Semana 1 Base). ¿Listo para empezar?`,
        timestamp: new Date().toISOString(),
      });
      chatChanged = true;
    } else {
      // Si completó un Test Mensual de Mejora o Hyrox, marcamos este mes como evaluado y actualizamos sus marcas base
      if (completedWorkout.isMonthlyTest) {
        updatedProfile = { ...updatedProfile, lastMonthlyTestCompletedMonth: todayIso.slice(0, 7) };
        profileChanged = true;

        const allSets = completedWorkout.blocks.flatMap((b) => b.sets).filter((s) => s.completed);
        let swim400Sec = 0;
        let swim200Sec = 0;

        for (const s of allSets) {
          const exLower = s.exerciseName.toLowerCase();
          const dur = s.actualDurationSec ?? s.targetDurationSec ?? 0;
          const watts = s.actualWattsAvg ?? s.targetWatts ?? 0;

          // Remo 2.000m -> actualiza row2000mBestSec y rowFtpWatts
          if (exLower.includes('2.000m') && exLower.includes('remo')) {
            if (dur > 0) {
              updatedProfile.row2000mBestSec = dur;
              if (!watts) {
                const pacePerMeter = dur / 2000;
                updatedProfile.rowFtpWatts = Math.round(2.8 / Math.pow(pacePerMeter, 3));
              }
            }
            if (watts > 0) {
              updatedProfile.rowFtpWatts = watts;
            }
          }

          // Bici FTP 20 min -> FTP = W * 0.95
          if (exLower.includes('ftp 20') && watts > 0) {
            updatedProfile.bikeFtpWatts = Math.round(watts * 0.95);
          }

          // Natación CSS: 400m y 200m
          if (exLower.includes('400m') && exLower.includes('css') && dur > 0) {
            swim400Sec = dur;
          }
          if (exLower.includes('200m') && exLower.includes('css') && dur > 0) {
            swim200Sec = dur;
          }
        }

        if (swim400Sec > swim200Sec && swim200Sec > 0) {
          const css100Sec = Math.round((swim400Sec - swim200Sec) / 2);
          updatedProfile.swimCssPace100mSec = css100Sec;
          newStatEntries.unshift({
            id: 'st_auto_css_' + Date.now(),
            category: 'swimming',
            name: 'Test CSS Natación (/100m)',
            distanceM: 100,
            durationSec: css100Sec,
            notes: `400m: ${Math.floor(swim400Sec / 60)}:${(swim400Sec % 60).toString().padStart(2, '0')} | 200m: ${Math.floor(swim200Sec / 60)}:${(swim200Sec % 60).toString().padStart(2, '0')}`,
            date: todayIso,
          });
          statsChanged = true;
        }
      }

      // Cada 3 entrenos completados avanzamos 1 semana de sobrecarga progresiva
      const completedCount = updatedWorkouts.filter((w) => w.status === 'completed' && !w.isAssessment).length;
      const nextWeek = Math.max(1, Math.floor(completedCount / 3) + 1);
      if (nextWeek !== (currentProfile.progressionWeek || 1)) {
        updatedProfile = { ...currentProfile, progressionWeek: nextWeek };
        profileChanged = true;
      }

      // Guardar impresiones del atleta y respuesta del Coach en la memoria del chat
      if (feedback?.notes || feedback?.coachFeedback) {
        const nowIso = new Date().toISOString();
        if (feedback.notes) {
          updatedChat.push({
            id: 'msg_post_user_' + Date.now(),
            sender: 'user',
            text: `He terminado "${completedWorkout.title}" (${completedWorkout.durationMin} min, RPE ${completedWorkout.postRpe}/10). Mis impresiones: ${feedback.notes}`,
            timestamp: nowIso,
          });
        }
        if (feedback.coachFeedback) {
          updatedChat.push({
            id: 'msg_post_coach_' + (Date.now() + 1),
            sender: 'coach',
            text: feedback.coachFeedback,
            timestamp: nowIso,
          });
        }
        chatChanged = true;
      }
    }

    set({
      workouts: updatedWorkouts,
      activeWorkout: null,
      records: currentRecords,
      profile: updatedProfile,
      chatHistory: updatedChat,
      statEntries: newStatEntries,
    });

    await Promise.all([
      AsyncStorage.setItem(keys.WORKOUTS, JSON.stringify(updatedWorkouts)),
      AsyncStorage.removeItem(keys.ACTIVE_WORKOUT),
      newRecordsFound ? AsyncStorage.setItem(keys.RECORDS, JSON.stringify(currentRecords)) : Promise.resolve(),
      profileChanged ? AsyncStorage.setItem(keys.PROFILE, JSON.stringify(updatedProfile)) : Promise.resolve(),
      chatChanged ? AsyncStorage.setItem(keys.CHAT, JSON.stringify(updatedChat)) : Promise.resolve(),
      statsChanged ? AsyncStorage.setItem(keys.STAT_ENTRIES, JSON.stringify(newStatEntries)) : Promise.resolve(),
    ]);
    get().syncToCloud().catch(() => {});

    return completedWorkout;
  },

  addWorkout: async (workout) => {
    const keys = getStorageKeys(get().activeUserId);
    const updated = [workout, ...get().workouts];
    set({ workouts: updated });
    await AsyncStorage.setItem(keys.WORKOUTS, JSON.stringify(updated));
    get().syncToCloud().catch(() => {});
  },

  updateWorkout: async (workout) => {
    const keys = getStorageKeys(get().activeUserId);
    const updated = get()
      .workouts.map((w) => (w.id === workout.id ? workout : w))
      .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate));
    set({ workouts: updated });
    await AsyncStorage.setItem(keys.WORKOUTS, JSON.stringify(updated));
    get().syncToCloud().catch(() => {});
  },

  deleteWorkout: async (id) => {
    const keys = getStorageKeys(get().activeUserId);
    const list = get().workouts;
    const idx = list.findIndex((w) => w.id === id);
    const target = idx >= 0 ? list[idx] : null;
    const updated = list.filter((w) => w.id !== id);
    set({
      workouts: updated,
      lastDeletedItem: target
        ? { kind: 'workout', item: target, index: idx, label: target.title }
        : get().lastDeletedItem,
    });
    await AsyncStorage.setItem(keys.WORKOUTS, JSON.stringify(updated));
    get().syncToCloud().catch(() => {});
  },

  toggleWorkoutStar: async (id) => {
    const keys = getStorageKeys(get().activeUserId);
    const currentWorkouts = get().workouts;
    const target = currentWorkouts.find((w) => w.id === id);
    if (!target) return;

    const nextStarred = !target.isStarred;
    const updatedWorkouts = currentWorkouts.map((w) =>
      w.id === id ? { ...w, isStarred: nextStarred } : w
    );

    let updatedStats = [...get().statEntries];
    const currentRecords = [...get().records];
    let recordsChanged = false;

    if (nextStarred) {
      const alreadyLinked = updatedStats.some((e) => e.workoutId === target.id);
      if (!alreadyLinked) {
        const added: StatEntry[] = [];
        for (const block of target.blocks) {
          for (const s of block.sets) {
            const created = buildStatEntriesForSet(s, target, target.scheduledDate, 'st_star');
            if (created.length > 0) added.push(...created);

            const wKg = s.actualWeightKg ?? s.targetWeightKg;
            if (wKg) {
              const existing = currentRecords.find(
                (r) => r.exerciseName === s.exerciseName && r.metricType === '1RM_kg'
              );
              if (!existing || wKg > existing.recordValue) {
                recordsChanged = true;
                if (existing) {
                  existing.recordValue = wKg;
                  existing.date = target.scheduledDate;
                  existing.workoutTitle = target.title;
                } else {
                  currentRecords.push({
                    id: 'pr_' + Date.now() + Math.random().toString(36).slice(2, 5),
                    exerciseName: s.exerciseName,
                    metricType: '1RM_kg',
                    recordValue: wKg,
                    unit: 'kg',
                    date: target.scheduledDate,
                    workoutTitle: target.title,
                  });
                }
              }
            }
          }
        }
        if (added.length > 0) {
          updatedStats = [...added, ...updatedStats];
        }
      }
    } else {
      updatedStats = updatedStats.filter((e) => e.workoutId !== target.id);
    }

    set({
      workouts: updatedWorkouts,
      statEntries: updatedStats,
      records: currentRecords,
    });

    await Promise.all([
      AsyncStorage.setItem(keys.WORKOUTS, JSON.stringify(updatedWorkouts)),
      AsyncStorage.setItem(keys.STAT_ENTRIES, JSON.stringify(updatedStats)),
      recordsChanged ? AsyncStorage.setItem(keys.RECORDS, JSON.stringify(currentRecords)) : Promise.resolve(),
    ]);
    get().syncToCloud().catch(() => {});
  },

  logManualWorkout: async (rawWorkout) => {
    const workout = normalizeWorkout({ ...rawWorkout, status: 'completed' });
    const includeInStats = Boolean(
      workout.isStarred || workout.isAssessment || workout.isMonthlyTest
    );
    const keys = getStorageKeys(get().activeUserId);
    const updatedWorkouts = [workout, ...get().workouts].sort((a, b) =>
      b.scheduledDate.localeCompare(a.scheduledDate)
    );
    const newStatEntries: StatEntry[] = [...get().statEntries];
    const currentRecords = [...get().records];
    let statsChanged = false;
    let recordsChanged = false;

    if (includeInStats) {
    for (const block of workout.blocks) {
      for (const s of block.sets) {
        const wKg = s.actualWeightKg ?? s.targetWeightKg;
        const reps = s.actualReps ?? s.targetReps;
        const dur = s.actualDurationSec ?? s.targetDurationSec;
        const dist = s.actualDistanceM ?? s.targetDistanceM;
        const watts = s.actualWattsAvg ?? s.targetWatts;

        if (wKg) {
          const existing = currentRecords.find(
            (r) => r.exerciseName === s.exerciseName && r.metricType === '1RM_kg'
          );
          if (!existing || wKg > existing.recordValue) {
            recordsChanged = true;
            if (existing) {
              existing.recordValue = wKg;
              existing.date = workout.scheduledDate;
              existing.workoutTitle = workout.title;
            } else {
              currentRecords.push({
                id: 'pr_' + Date.now() + Math.random().toString(36).slice(2, 5),
                exerciseName: s.exerciseName,
                metricType: '1RM_kg',
                recordValue: wKg,
                unit: 'kg',
                date: workout.scheduledDate,
                workoutTitle: workout.title,
              });
            }
          }
        }

        const created = buildStatEntriesForSet(s, workout, workout.scheduledDate, 'st_man');
        if (created.length > 0) {
          newStatEntries.unshift(...created);
          statsChanged = true;
        }
      }
    }

    if (workout.modality === 'hyrox_adapted') {
      const stationTimes = workout.blocks
        .flatMap((b) => b.sets)
        .filter((s) => (s.actualDurationSec ?? s.targetDurationSec ?? 0) > 0);
      if (stationTimes.length >= 2) {
        const totalHyroxSec = stationTimes.reduce(
          (acc, s) => acc + (s.actualDurationSec ?? s.targetDurationSec ?? 0),
          0
        );
        newStatEntries.unshift({
          id: 'st_man_hyx_tot_' + Date.now(),
          workoutId: workout.id,
          category: 'hyrox',
          name: 'Hyrox Completo (Total)',
          durationSec: totalHyroxSec,
          notes: `${stationTimes.length} estaciones registradas`,
          date: workout.scheduledDate,
        });
        statsChanged = true;
      }
    }
    }

    set({
      workouts: updatedWorkouts,
      statEntries: newStatEntries,
      records: currentRecords,
    });

    await Promise.all([
      AsyncStorage.setItem(keys.WORKOUTS, JSON.stringify(updatedWorkouts)),
      statsChanged ? AsyncStorage.setItem(keys.STAT_ENTRIES, JSON.stringify(newStatEntries)) : Promise.resolve(),
      recordsChanged ? AsyncStorage.setItem(keys.RECORDS, JSON.stringify(currentRecords)) : Promise.resolve(),
    ]);
    get().syncToCloud().catch(() => {});
  },

  addChatMessage: async (msg) => {
    const keys = getStorageKeys(get().activeUserId);
    const updated = [...get().chatHistory, msg];
    set({ chatHistory: updated });
    await AsyncStorage.setItem(keys.CHAT, JSON.stringify(updated));
    get().syncToCloud().catch(() => {});
  },

  addStatEntry: async (entry) => {
    const keys = getStorageKeys(get().activeUserId);
    const updated = [entry, ...get().statEntries];
    set({ statEntries: updated });
    await AsyncStorage.setItem(keys.STAT_ENTRIES, JSON.stringify(updated));
    get().syncToCloud().catch(() => {});
  },

  addStatEntries: async (entries) => {
    if (entries.length === 0) return;
    const keys = getStorageKeys(get().activeUserId);
    const updated = [...entries, ...get().statEntries];
    set({ statEntries: updated });
    await AsyncStorage.setItem(keys.STAT_ENTRIES, JSON.stringify(updated));
    get().syncToCloud().catch(() => {});
  },

  deleteStatEntry: async (id) => {
    const keys = getStorageKeys(get().activeUserId);
    const list = get().statEntries;
    const idx = list.findIndex((e) => e.id === id);
    const target = idx >= 0 ? list[idx] : null;
    const updated = list.filter((e) => e.id !== id);
    set({
      statEntries: updated,
      lastDeletedItem: target
        ? { kind: 'stat', item: target, index: idx, label: target.name }
        : get().lastDeletedItem,
    });
    await AsyncStorage.setItem(keys.STAT_ENTRIES, JSON.stringify(updated));
    get().syncToCloud().catch(() => {});
  },

  recalculateStats: async () => {
    const keys = getStorageKeys(get().activeUserId);
    const currentStats = get().statEntries;
    const currentWorkouts = get().workouts;
    const seen = new Set<string>();
    const cleaned: StatEntry[] = [];
    let fixedCount = 0;

    for (const e of currentStats) {
      const linked = e.workoutId ? currentWorkouts.find((w) => w.id === e.workoutId) : undefined;
      const newCat =
        e.category === 'hyrox'
          ? 'hyrox'
          : classifyExerciseCategory(e.name, linked?.modality || (e.category === 'sports' ? 'other_sport' : 'strength'));

      if (newCat !== e.category) fixedCount++;
      const sig =
        e.distanceM && e.distanceM > 0 && newCat !== 'hyrox'
          ? `${e.date}|${newCat}|${e.name}|${e.distanceM}`
          : `${e.date}|${newCat}|${e.name}|${e.distanceM || 0}|${e.durationSec || 0}|${e.weightKg || 0}`;
      if (seen.has(sig)) {
        fixedCount++;
        continue;
      }
      seen.add(sig);
      cleaned.push({ ...e, category: newCat });
    }

    set({ statEntries: cleaned });
    await AsyncStorage.setItem(keys.STAT_ENTRIES, JSON.stringify(cleaned));
    get().syncToCloud().catch(() => {});
    return fixedCount;
  },

  undoLastDelete: async () => {
    const backup = get().lastDeletedItem;
    if (!backup) return;
    const keys = getStorageKeys(get().activeUserId);

    if (backup.kind === 'workout') {
      const current = [...get().workouts];
      const insertAt = Math.min(Math.max(0, backup.index), current.length);
      current.splice(insertAt, 0, backup.item);
      set({ workouts: current, lastDeletedItem: null });
      await AsyncStorage.setItem(keys.WORKOUTS, JSON.stringify(current));
    } else {
      const current = [...get().statEntries];
      const insertAt = Math.min(Math.max(0, backup.index), current.length);
      current.splice(insertAt, 0, backup.item);
      set({ statEntries: current, lastDeletedItem: null });
      await AsyncStorage.setItem(keys.STAT_ENTRIES, JSON.stringify(current));
    }
    get().syncToCloud().catch(() => {});
  },

  dismissLastDeleted: () => {
    set({ lastDeletedItem: null });
  },

  clearActiveWorkout: () => {
    const keys = getStorageKeys(get().activeUserId);
    set({ activeWorkout: null });
    AsyncStorage.removeItem(keys.ACTIVE_WORKOUT);
  },

  syncToCloud: async () => {
    const userId = get().activeUserId;
    if (!userId) return false;
    return cloudSyncService.pushUserData(userId, {
      profile: get().profile,
      workouts: get().workouts,
      records: get().records,
      chatHistory: get().chatHistory,
      statEntries: get().statEntries,
    });
  },

  syncFromCloud: async () => {
    const userId = get().activeUserId;
    if (!userId) return false;
    const remote = await cloudSyncService.pullUserData(userId);
    if (!remote) return false;
    const keys = getStorageKeys(userId);
    set({
      profile: remote.profile || get().profile,
      workouts: Array.isArray(remote.workouts) ? remote.workouts : get().workouts,
      records: Array.isArray(remote.records) ? remote.records : get().records,
      chatHistory: Array.isArray(remote.chatHistory) ? remote.chatHistory : get().chatHistory,
      statEntries: Array.isArray(remote.statEntries) ? remote.statEntries : get().statEntries,
    });
    await Promise.all([
      remote.profile ? AsyncStorage.setItem(keys.PROFILE, JSON.stringify(remote.profile)) : Promise.resolve(),
      Array.isArray(remote.workouts) ? AsyncStorage.setItem(keys.WORKOUTS, JSON.stringify(remote.workouts)) : Promise.resolve(),
      Array.isArray(remote.records) ? AsyncStorage.setItem(keys.RECORDS, JSON.stringify(remote.records)) : Promise.resolve(),
      Array.isArray(remote.chatHistory) ? AsyncStorage.setItem(keys.CHAT, JSON.stringify(remote.chatHistory)) : Promise.resolve(),
      Array.isArray(remote.statEntries) ? AsyncStorage.setItem(keys.STAT_ENTRIES, JSON.stringify(remote.statEntries)) : Promise.resolve(),
    ]);
    return true;
  },
}));
