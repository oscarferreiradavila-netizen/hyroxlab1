import { Workout, TrainingModality, StatEntry } from '../types/training';
import { formatDurationMin } from './formatters';
import { estimateBikeMetersFromWatts } from './ergMath';

export interface ModalityStat {
  modality: TrainingModality;
  label: string;
  emoji: string;
  count: number;
  minutes: number;
}

export interface PeriodSummary {
  key: string;
  label: string;
  sessions: number;
  totalMin: number;
  totalCalories: number;
  avgRpe: number | null;
  modalities: ModalityStat[];
}

const MODALITY_META: Record<TrainingModality, { label: string; emoji: string }> = {
  hyrox_adapted: { label: 'Hyrox', emoji: '⚡' },
  crossfit_no_impact: { label: 'CrossFit', emoji: '🏋️' },
  strength: { label: 'Pesas', emoji: '💪' },
  bike_erg: { label: 'Bici', emoji: '🚴' },
  rowing: { label: 'Remo', emoji: '🚣' },
  swimming: { label: 'Nadar', emoji: '🏊' },
  running: { label: 'Carrera', emoji: '🏃' },
  other_sport: { label: 'Deporte', emoji: '🏄' },
};

const MONTHS_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function parseIsoDate(iso: string): Date | null {
  const parts = iso.split('-').map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => isNaN(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getMondayOfWeek(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0);
  const day = copy.getDay(); // 0=Dom, 1=Lun...
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function aggregateWorkouts(key: string, label: string, list: Workout[]): PeriodSummary {
  let totalMin = 0;
  let totalCalories = 0;
  let rpeSum = 0;
  let rpeCount = 0;
  const modMap: Partial<Record<TrainingModality, ModalityStat>> = {};

  for (const w of list) {
    const mins = w.durationMin || 0;
    totalMin += mins;
    if (w.calories) totalCalories += w.calories;
    if (w.postRpe) {
      rpeSum += w.postRpe;
      rpeCount++;
    }
    const meta = MODALITY_META[w.modality] || { label: w.modality, emoji: '🏅' };
    if (!modMap[w.modality]) {
      modMap[w.modality] = {
        modality: w.modality,
        label: meta.label,
        emoji: meta.emoji,
        count: 0,
        minutes: 0,
      };
    }
    modMap[w.modality]!.count += 1;
    modMap[w.modality]!.minutes += mins;
  }

  const modalities = Object.values(modMap).sort((a, b) => b.count - a.count || b.minutes - a.minutes);

  return {
    key,
    label,
    sessions: list.length,
    totalMin,
    totalCalories,
    avgRpe: rpeCount > 0 ? Math.round((rpeSum / rpeCount) * 10) / 10 : null,
    modalities,
  };
}

export function buildWeeklySummaries(completedWorkouts: Workout[], count = 6, refDate = new Date()): PeriodSummary[] {
  const currentMonday = getMondayOfWeek(refDate);
  const weeks: { key: string; label: string; list: Workout[] }[] = [];

  for (let i = count - 1; i >= 0; i--) {
    const monday = new Date(currentMonday);
    monday.setDate(currentMonday.getDate() - i * 7);
    const key = toIsoDate(monday);
    const label =
      i === 0
        ? 'Esta sem.'
        : i === 1
        ? 'Sem. pas.'
        : `${monday.getDate()} ${MONTHS_SHORT[monday.getMonth()]}`;
    weeks.push({ key, label, list: [] });
  }

  for (const w of completedWorkouts) {
    const d = parseIsoDate(w.scheduledDate);
    if (!d) continue;
    const wkKey = toIsoDate(getMondayOfWeek(d));
    const bucket = weeks.find((wk) => wk.key === wkKey);
    if (bucket) bucket.list.push(w);
  }

  return weeks.map((wk) => aggregateWorkouts(wk.key, wk.label, wk.list));
}

export function buildMonthlySummaries(completedWorkouts: Workout[], count = 6, refDate = new Date()): PeriodSummary[] {
  const months: { key: string; label: string; list: Workout[] }[] = [];

  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(refDate.getFullYear(), refDate.getMonth() - i, 1, 12, 0, 0);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = `${MONTHS_SHORT[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`;
    months.push({ key, label, list: [] });
  }

  for (const w of completedWorkouts) {
    const key = (w.scheduledDate || '').slice(0, 7);
    const bucket = months.find((m) => m.key === key);
    if (bucket) bucket.list.push(w);
  }

  return months.map((m) => aggregateWorkouts(m.key, m.label, m.list));
}

export function buildTrainingNarrative(
  currentWeek: PeriodSummary,
  prevWeek: PeriodSummary,
  currentMonth: PeriodSummary,
  prevMonth: PeriodSummary
): string[] {
  const lines: string[] = [];

  const weekMinDiff = currentWeek.totalMin - prevWeek.totalMin;
  const weekDiffTxt =
    prevWeek.sessions === 0
      ? ''
      : weekMinDiff > 0
      ? ` (+${formatDurationMin(weekMinDiff)} vs semana pasada)`
      : weekMinDiff < 0
      ? ` (-${formatDurationMin(Math.abs(weekMinDiff))} vs semana pasada)`
      : ' (igual tiempo que la semana pasada)';

  lines.push(
    `Esta semana llevas ${currentWeek.sessions} sesión(es) y ${formatDurationMin(currentWeek.totalMin)}${weekDiffTxt}.`
  );

  if (currentMonth.sessions > 0) {
    const topMods = currentMonth.modalities
      .slice(0, 3)
      .map((m) => `${m.emoji} ${m.label} (${m.count})`)
      .join(', ');
    const monthDiff = currentMonth.totalMin - prevMonth.totalMin;
    const monthDiffTxt =
      prevMonth.sessions > 0
        ? monthDiff >= 0
          ? ` (+${formatDurationMin(monthDiff)} vs mes anterior)`
          : ` (-${formatDurationMin(Math.abs(monthDiff))} vs mes anterior)`
        : '';
    lines.push(
      `Este mes sumas ${currentMonth.sessions} sesiones (${formatDurationMin(currentMonth.totalMin)})${monthDiffTxt}. Lo que más estás entrenando: ${topMods}.`
    );
  } else {
    lines.push('Aún no hay sesiones completadas este mes.');
  }

  if (currentWeek.avgRpe !== null || currentMonth.avgRpe !== null) {
    const rpeVal = currentWeek.avgRpe ?? currentMonth.avgRpe;
    lines.push(
      `Esfuerzo medio percibido reciente: RPE ${rpeVal}/10${
        rpeVal! >= 8.5 ? ' (carga alta, vigila la recuperación)' : rpeVal! <= 6.5 ? ' (margen para progresar carga)' : ' (zona óptima de progreso)'
      }.`
    );
  }

  return lines;
}

export interface DisciplineKmPeriod {
  key: string;
  label: string;
  bikeKm: number;
  runningKm: number;
  swimmingKm: number;
  rowingKm: number;
  totalKm: number;
}

type CardioKey = 'bike' | 'running' | 'swimming' | 'rowing';

function detectCardioDiscipline(name: string, fallbackModality?: TrainingModality): CardioKey | null {
  const lower = (name || '').toLowerCase();
  if (
    lower.includes('remo con barra') ||
    lower.includes('remo manc') ||
    lower.includes('remo en punta') ||
    lower.includes('remo gironda') ||
    lower.includes('pendlay') ||
    lower.includes('seal row') ||
    lower.includes('sled') ||
    lower.includes('farmers') ||
    lower.includes('lunges') ||
    lower.includes('zancadas') ||
    lower.includes('wall ball') ||
    lower.includes('burpee') ||
    lower.includes('skierg')
  ) {
    return null;
  }
  if (/\b(bici|bike|bikeerg|ciclismo|spinning)\b/.test(lower)) return 'bike';
  if (/\b(nadar|natación|natacion|crol|piscina|espalda|braza|mariposa)\b/.test(lower)) return 'swimming';
  if (/\b(remo|rowerg|rowing|row)\b/.test(lower)) return 'rowing';
  if (/\b(carrera|correr|running|run|trote|rodaje|series|maratón|maraton|fartlek)\b/.test(lower)) {
    return 'running';
  }
  if (fallbackModality === 'bike_erg') return 'bike';
  if (fallbackModality === 'running') return 'running';
  if (fallbackModality === 'swimming') return 'swimming';
  if (fallbackModality === 'rowing') return 'rowing';
  return null;
}

export interface KmAuditItem {
  id: string;
  source: 'workout' | 'stat';
  date: string;
  title: string;
  discipline: CardioKey;
  km: number;
}

export function buildDisciplineKmSummaries(
  completedWorkouts: Workout[],
  statEntries: StatEntry[],
  monthCount = 6,
  refDate = new Date(),
  defaultBikeWatts = 145
): { monthly: DisciplineKmPeriod[]; yearly: DisciplineKmPeriod[]; auditItems: KmAuditItem[] } {
  const monthBuckets: Record<string, { bikeM: number; runM: number; swimM: number; rowM: number }> = {};
  const yearBuckets: Record<string, { bikeM: number; runM: number; swimM: number; rowM: number }> = {};
  const seenWorkoutSignatures = new Set<string>();
  const auditItems: KmAuditItem[] = [];

  const addMeters = (
    id: string,
    source: 'workout' | 'stat',
    title: string,
    dateStr: string,
    disc: CardioKey | null,
    meters: number
  ) => {
    if (!disc || !meters || meters <= 0 || !dateStr || dateStr.length < 7) return;
    const mKey = dateStr.slice(0, 7);
    const yKey = dateStr.slice(0, 4);
    if (!monthBuckets[mKey]) monthBuckets[mKey] = { bikeM: 0, runM: 0, swimM: 0, rowM: 0 };
    if (!yearBuckets[yKey]) yearBuckets[yKey] = { bikeM: 0, runM: 0, swimM: 0, rowM: 0 };

    const targetField =
      disc === 'bike' ? 'bikeM' : disc === 'running' ? 'runM' : disc === 'swimming' ? 'swimM' : 'rowM';
    monthBuckets[mKey][targetField] += meters;
    yearBuckets[yKey][targetField] += meters;
    auditItems.push({
      id,
      source,
      date: dateStr,
      title,
      discipline: disc,
      km: Math.round((meters / 1000) * 100) / 100,
    });
  };

  const completedWorkoutIds = new Set(completedWorkouts.map((w) => w.id));

  for (const w of completedWorkouts) {
    let workoutBikeMetersAdded = 0;
    let workoutBikeWattsSum = 0;
    let workoutBikeWattsCount = 0;

    for (const b of w.blocks) {
      const roundsMultiplier = b.rounds && b.rounds > 1 ? b.rounds : 1;
      for (const s of b.sets) {
        const disc = detectCardioDiscipline(s.exerciseName, w.modality);
        if (!disc) continue;

        const wts = s.actualWattsAvg ?? s.targetWatts;
        if (disc === 'bike' && wts && wts > 0) {
          workoutBikeWattsSum += wts;
          workoutBikeWattsCount++;
        }

        const rawDist = s.actualDistanceM ?? s.targetDistanceM ?? 0;
        let dist = rawDist > 0 ? rawDist * roundsMultiplier : 0;

        if (dist <= 0 && disc === 'bike') {
          const setDur = s.actualDurationSec ?? s.targetDurationSec ?? 0;
          if (setDur > 0) {
            dist = (estimateBikeMetersFromWatts(wts || defaultBikeWatts, setDur) || 0) * roundsMultiplier;
          }
        }

        if (dist > 0) {
          if (disc === 'bike') workoutBikeMetersAdded += dist;
          seenWorkoutSignatures.add(`${w.scheduledDate}|${disc}|${dist}`);
          seenWorkoutSignatures.add(`${w.scheduledDate}|${disc}|${rawDist}`);
          addMeters(
            w.id,
            'workout',
            `${w.title} (${s.exerciseName}${roundsMultiplier > 1 ? ` ×${roundsMultiplier}` : ''})`,
            w.scheduledDate,
            disc,
            dist
          );
        }
      }
    }

    // Si el entreno es de Bici pero no tenía distancia ni duración en los sets, estimar con la duración total del entreno + vatios (o Z2 base)
    if (w.modality === 'bike_erg' && workoutBikeMetersAdded === 0 && (w.actualDurationSec || w.durationMin > 0)) {
      const durSec = w.actualDurationSec || w.durationMin * 60;
      const avgW = workoutBikeWattsCount > 0 ? Math.round(workoutBikeWattsSum / workoutBikeWattsCount) : defaultBikeWatts;
      const estM = estimateBikeMetersFromWatts(avgW, durSec) || 0;
      if (estM > 0) {
        seenWorkoutSignatures.add(`${w.scheduledDate}|bike|${estM}`);
        addMeters(w.id, 'workout', `${w.title} (Est. ${avgW}W)`, w.scheduledDate, 'bike', estM);
      }
    }
  }

  // Sumar también marcas de Estadísticas que no provengan de un workout ya contado arriba
  for (const e of statEntries) {
    if (e.workoutId && completedWorkoutIds.has(e.workoutId)) continue;
    const fromName = detectCardioDiscipline(e.name);
    const disc: CardioKey | null =
      fromName ||
      (e.category === 'bike'
        ? 'bike'
        : e.category === 'running'
        ? 'running'
        : e.category === 'swimming'
        ? 'swimming'
        : e.category === 'rowing'
        ? 'rowing'
        : null);
    let dist = e.distanceM || 0;
    if (dist <= 0 && disc === 'bike' && e.durationSec && e.durationSec > 0) {
      dist = estimateBikeMetersFromWatts(e.watts || defaultBikeWatts, e.durationSec) || 0;
    }
    if (dist <= 0) continue;
    if (disc && seenWorkoutSignatures.has(`${e.date}|${disc}|${dist}`)) {
      continue;
    }
    addMeters(e.id, 'stat', e.name, e.date, disc, dist);
  }

  const toKm = (m: number) => Math.round((m / 1000) * 100) / 100;

  const monthly: DisciplineKmPeriod[] = [];
  for (let i = monthCount - 1; i >= 0; i--) {
    const d = new Date(refDate.getFullYear(), refDate.getMonth() - i, 1, 12, 0, 0);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = `${MONTHS_SHORT[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`;
    const b = monthBuckets[key] || { bikeM: 0, runM: 0, swimM: 0, rowM: 0 };
    const bikeKm = toKm(b.bikeM);
    const runningKm = toKm(b.runM);
    const swimmingKm = toKm(b.swimM);
    const rowingKm = toKm(b.rowM);
    monthly.push({
      key,
      label,
      bikeKm,
      runningKm,
      swimmingKm,
      rowingKm,
      totalKm: Math.round((bikeKm + runningKm + swimmingKm + rowingKm) * 100) / 100,
    });
  }

  const curYear = refDate.getFullYear();
  const yearKeys = Array.from(
    new Set([String(curYear - 1), String(curYear), ...Object.keys(yearBuckets)])
  ).sort();

  const yearly: DisciplineKmPeriod[] = yearKeys.map((key) => {
    const b = yearBuckets[key] || { bikeM: 0, runM: 0, swimM: 0, rowM: 0 };
    const bikeKm = toKm(b.bikeM);
    const runningKm = toKm(b.runM);
    const swimmingKm = toKm(b.swimM);
    const rowingKm = toKm(b.rowM);
    return {
      key,
      label: key,
      bikeKm,
      runningKm,
      swimmingKm,
      rowingKm,
      totalKm: Math.round((bikeKm + runningKm + swimmingKm + rowingKm) * 100) / 100,
    };
  });

  return { monthly, yearly, auditItems };
}
