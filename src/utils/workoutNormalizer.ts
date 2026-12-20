import { BlockType, TrainingModality, Workout, WorkoutBlock, WorkoutSet } from '../types/training';

const VALID_MODALITIES: TrainingModality[] = [
  'hyrox_adapted',
  'crossfit_no_impact',
  'strength',
  'bike_erg',
  'rowing',
  'swimming',
  'running',
  'other_sport',
];

const VALID_BLOCK_TYPES: BlockType[] = [
  'warmup',
  'main',
  'intervals',
  'amrap',
  'emom',
  'for_time',
  'cooldown',
];

export function toOptionalNumber(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : undefined;
  }
  if (typeof val === 'string') {
    const cleaned = val.trim().replace(',', '.');
    const match = cleaned.match(/-?\d+(?:\.\d+)?/);
    if (!match) return undefined;
    const parsed = parseFloat(match[0]);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

export function normalizeWorkoutSet(raw: any, fallbackId: string): WorkoutSet {
  const s = raw && typeof raw === 'object' ? raw : {};
  const name =
    typeof s.exerciseName === 'string' && s.exerciseName.trim()
      ? s.exerciseName.trim()
      : typeof s.name === 'string' && s.name.trim()
      ? s.name.trim()
      : 'Ejercicio';

  return {
    id: typeof s.id === 'string' && s.id.trim() ? s.id : fallbackId,
    exerciseName: name,
    isNoImpactAlternative: Boolean(s.isNoImpactAlternative),
    targetReps: toOptionalNumber(s.targetReps ?? s.reps),
    targetWeightKg: toOptionalNumber(s.targetWeightKg ?? s.weightKg),
    targetWatts: toOptionalNumber(s.targetWatts ?? s.watts),
    targetPacePer100m:
      typeof s.targetPacePer100m === 'string' && s.targetPacePer100m.trim()
        ? s.targetPacePer100m.trim()
        : undefined,
    targetDurationSec: toOptionalNumber(s.targetDurationSec ?? s.durationSec),
    targetDistanceM: toOptionalNumber(s.targetDistanceM ?? s.distanceM),
    targetRestSec: toOptionalNumber(s.targetRestSec ?? s.restSec),
    actualReps: toOptionalNumber(s.actualReps),
    actualWeightKg: toOptionalNumber(s.actualWeightKg),
    actualWattsAvg: toOptionalNumber(s.actualWattsAvg),
    actualWattsMax: toOptionalNumber(s.actualWattsMax),
    actualDurationSec: toOptionalNumber(s.actualDurationSec),
    actualDistanceM: toOptionalNumber(s.actualDistanceM),
    actualRpe: toOptionalNumber(s.actualRpe),
    completed: Boolean(s.completed),
  };
}

export function normalizeWorkout(raw: any, fallbackTitle = 'Entrenamiento Personalizado'): Workout {
  const w = raw && typeof raw === 'object' ? raw : {};

  const title =
    typeof w.title === 'string' && w.title.trim() ? w.title.trim() : fallbackTitle;

  const modality: TrainingModality = VALID_MODALITIES.includes(w.modality)
    ? w.modality
    : 'hyrox_adapted';

  const todayIso = new Date().toISOString().split('T')[0];
  const scheduledDate =
    typeof w.scheduledDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(w.scheduledDate.trim())
      ? w.scheduledDate.trim()
      : todayIso;

  const durationMin = Math.max(1, Math.round(toOptionalNumber(w.durationMin) || 45));

  const rawBlocks = Array.isArray(w.blocks) ? w.blocks : [];
  const normalizedBlocks: WorkoutBlock[] = rawBlocks
    .filter((b: any) => b && typeof b === 'object')
    .map((b: any, bIdx: number) => {
      const rawSets = Array.isArray(b.sets)
        ? b.sets
        : Array.isArray(b.exercises)
        ? b.exercises
        : [];

      const blockType: BlockType = VALID_BLOCK_TYPES.includes(b.blockType)
        ? b.blockType
        : 'main';

      const roundsNum = toOptionalNumber(b.rounds);
      const timeCapNum = toOptionalNumber(b.timeCapSec);

      return {
        id: typeof b.id === 'string' && b.id.trim() ? b.id : `b_${bIdx + 1}`,
        blockType,
        title:
          typeof b.title === 'string' && b.title.trim()
            ? b.title.trim()
            : `Bloque ${bIdx + 1}`,
        instructions:
          typeof b.instructions === 'string' && b.instructions.trim()
            ? b.instructions.trim()
            : undefined,
        rounds: roundsNum && roundsNum > 0 ? Math.round(roundsNum) : 1,
        timeCapSec: timeCapNum && timeCapNum > 0 ? Math.round(timeCapNum) : undefined,
        sets: rawSets.map((s: any, sIdx: number) =>
          normalizeWorkoutSet(s, `s_${bIdx + 1}_${sIdx + 1}`)
        ),
      };
    });

  const finalBlocks: WorkoutBlock[] =
    normalizedBlocks.length > 0
      ? normalizedBlocks
      : [
          {
            id: 'b_default_1',
            blockType: 'main',
            title: 'Sesión Principal',
            rounds: 1,
            sets: [
              {
                id: 's_default_1',
                exerciseName: title,
                targetDurationSec: durationMin * 60,
                completed: false,
              },
            ],
          },
        ];

  const avgHr = toOptionalNumber(w.heartRate?.avgHr);
  const maxHr = toOptionalNumber(w.heartRate?.maxHr);
  const restingHr = toOptionalNumber(w.heartRate?.restingHr);
  const hasHeartRate =
    avgHr !== undefined ||
    maxHr !== undefined ||
    restingHr !== undefined ||
    w.heartRate?.timeInZ1Sec !== undefined;

  return {
    ...w,
    id: typeof w.id === 'string' && w.id.trim() ? w.id : `w_${Date.now()}`,
    title,
    modality,
    status:
      w.status === 'planned' ||
      w.status === 'in_progress' ||
      w.status === 'completed' ||
      w.status === 'cancelled'
        ? w.status
        : 'planned',
    scheduledDate,
    durationMin,
    actualDurationSec: toOptionalNumber(w.actualDurationSec),
    postRpe: toOptionalNumber(w.postRpe),
    calories: toOptionalNumber(w.calories),
    heartRate: hasHeartRate
      ? {
          ...w.heartRate,
          avgHr,
          maxHr,
          restingHr,
        }
      : undefined,
    blocks: finalBlocks,
  };
}
