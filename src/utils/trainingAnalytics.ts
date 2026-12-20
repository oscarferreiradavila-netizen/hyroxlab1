import { Workout, TrainingModality } from '../types/training';
import { formatDurationMin } from './formatters';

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
