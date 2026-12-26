import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Image,
} from 'react-native';
import { Award, Zap, Heart, Activity, Flame, Plus, Trash2, Clock, TrendingUp, Camera, Share2, Download, X, Play } from 'lucide-react-native';
import { useTrainingStore } from '../store/useTrainingStore';
import { StatCategory, StatEntry, Workout } from '../types/training';
import { showAlert } from '../utils/alert';
import { ProgressChart, ChartDataPoint } from '../components/ProgressChart';
import { ExerciseVisualPicker } from '../components/ExerciseVisualPicker';
import { wattsToRow500mSec, formatPace500m, wattsToBikeKmh } from '../utils/ergMath';
import { formatDurationMin } from '../utils/formatters';
import {
  buildWeeklySummaries,
  buildMonthlySummaries,
  buildTrainingNarrative,
  buildDisciplineKmSummaries,
  getMondayOfWeek,
} from '../utils/trainingAnalytics';
import {
  generateWeeklyInstagramPng,
  shareOrDownloadPng,
  IgFormat,
} from '../utils/instagramShareCard';

type StatsTab = 'overview' | StatCategory;

const TABS: { key: StatsTab; label: string; emoji: string }[] = [
  { key: 'overview', label: 'Resumen', emoji: '📊' },
  { key: 'strength', label: 'Pesas', emoji: '💪' },
  { key: 'crossfit', label: 'CrossFit & Heroes', emoji: '🏋️' },
  { key: 'rowing', label: 'Remo', emoji: '🚣' },
  { key: 'bike', label: 'Bici', emoji: '🚴' },
  { key: 'swimming', label: 'Nadar', emoji: '🏊' },
  { key: 'running', label: 'Carrera', emoji: '🏃' },
  { key: 'hyrox', label: 'Hyrox', emoji: '⚡' },
  { key: 'sports', label: 'Deportes', emoji: '🏄' },
];

const PRESETS: Record<StatCategory, string[]> = {
  strength: [
    'Sentadilla (Back Squat)',
    'Peso Muerto (Deadlift)',
    'Press Banca',
    'Press Militar',
    'Hip Thrust',
    'Remo con Barra',
    'Dominadas Lastradas',
  ],
  crossfit: [
    'Murph',
    'Fran',
    'Cindy',
    'Grace',
    'Helen',
    'DT',
    'Isabel',
    'Karen',
    'Clean & Jerk',
    'Snatch',
    'Thruster',
  ],
  rowing: [
    '500m Remo (Gym)',
    '1.000m Remo (Gym)',
    '2.000m Remo (Gym)',
    '5.000m Remo (Gym)',
    '10.000m Remo (Gym)',
    '500m Remo (Casa)',
    '1.000m Remo (Casa)',
    '2.000m Remo (Casa)',
    '5.000m Remo (Casa)',
    '10.000m Remo (Casa)',
  ],
  bike: ['1 km BikeErg', '4 km BikeErg', '10 km BikeErg', '20 km BikeErg', 'Test 20 min FTP'],
  swimming: ['100m Crol', '200m Crol', '400m Crol', '750m Crol', '1.000m Crol', '1.500m Crol'],
  running: ['400m Serie', '1 km', '5 km', '10 km', 'Media Maratón (21.1 km)', 'Maratón (42.2 km)'],
  hyrox: [
    'Hyrox Completo (Total)',
    'Carrera Km 1',
    'SkiErg 1.000m',
    'Carrera Km 2',
    'Sled Push 50m',
    'Carrera Km 3',
    'Sled Pull 50m',
    'Carrera Km 4',
    'Burpee Broad Jump 80m',
    'Carrera Km 5',
    'Remo 1.000m',
    'Carrera Km 6',
    'Farmers Carry 200m',
    'Carrera Km 7',
    'Sandbag Lunges 100m',
    'Carrera Km 8',
    'Wall Balls 100',
    'Roxzone',
  ],
  sports: [
    'Surf',
    'Windsurf',
    'Kitesurf',
    'Pádel',
    'Escalada',
    'Senderismo',
    'Paddle Surf (SUP)',
  ],
};

const HYROX_RACE_SPLITS: { name: string; shortLabel: string; kind: 'run' | 'station' | 'roxzone'; distanceM?: number }[] = [
  { name: 'Carrera Km 1', shortLabel: '🏃 Km 1', kind: 'run', distanceM: 1000 },
  { name: 'SkiErg 1.000m', shortLabel: '1. SkiErg 1.000m', kind: 'station', distanceM: 1000 },
  { name: 'Carrera Km 2', shortLabel: '🏃 Km 2', kind: 'run', distanceM: 1000 },
  { name: 'Sled Push 50m', shortLabel: '2. Sled Push 50m', kind: 'station', distanceM: 50 },
  { name: 'Carrera Km 3', shortLabel: '🏃 Km 3', kind: 'run', distanceM: 1000 },
  { name: 'Sled Pull 50m', shortLabel: '3. Sled Pull 50m', kind: 'station', distanceM: 50 },
  { name: 'Carrera Km 4', shortLabel: '🏃 Km 4', kind: 'run', distanceM: 1000 },
  { name: 'Burpee Broad Jump 80m', shortLabel: '4. Burpee Broad Jump 80m', kind: 'station', distanceM: 80 },
  { name: 'Carrera Km 5', shortLabel: '🏃 Km 5', kind: 'run', distanceM: 1000 },
  { name: 'Remo 1.000m', shortLabel: '5. Remo 1.000m', kind: 'station', distanceM: 1000 },
  { name: 'Carrera Km 6', shortLabel: '🏃 Km 6', kind: 'run', distanceM: 1000 },
  { name: 'Farmers Carry 200m', shortLabel: '6. Farmers Carry 200m', kind: 'station', distanceM: 200 },
  { name: 'Carrera Km 7', shortLabel: '🏃 Km 7', kind: 'run', distanceM: 1000 },
  { name: 'Sandbag Lunges 100m', shortLabel: '7. Sandbag Lunges 100m', kind: 'station', distanceM: 100 },
  { name: 'Carrera Km 8', shortLabel: '🏃 Km 8', kind: 'run', distanceM: 1000 },
  { name: 'Wall Balls 100', shortLabel: '8. Wall Balls 100', kind: 'station' },
  { name: 'Roxzone', shortLabel: '⏱️ Roxzone (Total transiciones)', kind: 'roxzone' },
];

function formatTime(sec?: number): string {
  if (!sec || sec <= 0) return '-';
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = sec % 60;
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const mIdx = parseInt(parts[1], 10) - 1;
  return `${parseInt(parts[2], 10)} ${months[mIdx] || parts[1]}`;
}

interface StatsScreenProps {
  onStartWorkout?: (workout: Workout) => void;
}

export const StatsScreen: React.FC<StatsScreenProps> = ({ onStartWorkout }) => {
  const { profile, records, workouts, statEntries, addStatEntry, addStatEntries, deleteStatEntry, updateProfile, setActiveWorkout } = useTrainingStore();
  const [activeTab, setActiveTab] = useState<StatsTab>('overview');
  const [selectedChartName, setSelectedChartName] = useState<string>('');

  // Estado para Carrera / Simulación Hyrox Completa (8 Km + 8 Estaciones)
  const [hyroxFormMode, setHyroxFormMode] = useState<'race' | 'single'>('race');
  const [hyroxDateInput, setHyroxDateInput] = useState<string>(new Date().toISOString().split('T')[0]);
  const [hyroxRaceLabel, setHyroxRaceLabel] = useState<string>('');
  const [hyroxSplits, setHyroxSplits] = useState<Record<string, { min: string; sec: string; alt?: string }>>({});

  // Estado para calculadora de FC Máxima por edad y Zonas de FC
  const [ageInput, setAgeInput] = useState<string>(profile.age ? String(profile.age) : '');
  const [restingHrInput, setRestingHrInput] = useState<string>(String(profile.restingHr || 58));
  const [hrFormula, setHrFormula] = useState<'tanaka' | 'fox'>('tanaka');
  const [hrZoneMethod, setHrZoneMethod] = useState<'karvonen' | 'percent'>('karvonen');
  const [overviewPeriodMode, setOverviewPeriodMode] = useState<'weeks' | 'months'>('weeks');
  const [igModalVisible, setIgModalVisible] = useState(false);
  const [igFormat, setIgFormat] = useState<IgFormat>('story');
  const [igImageUrl, setIgImageUrl] = useState<string | null>(null);
  const [rowingLocation, setRowingLocation] = useState<'gym' | 'casa'>('gym');
  const [rowingFilter, setRowingFilter] = useState<'all' | 'gym' | 'casa'>('all');
  const [kmPeriodMode, setKmPeriodMode] = useState<'monthly' | 'yearly'>('monthly');
  const [kmChartDiscipline, setKmChartDiscipline] = useState<'total' | 'bike' | 'running' | 'swimming' | 'rowing'>('total');

  // Formulario de nueva marca
  const [nameInput, setNameInput] = useState('');
  const [weightInput, setWeightInput] = useState('');
  const [repsInput, setRepsInput] = useState('');
  const [distanceInput, setDistanceInput] = useState('');
  const [timeMinInput, setTimeMinInput] = useState('');
  const [timeSecInput, setTimeSecInput] = useState('');
  const [wattsInput, setWattsInput] = useState('');
  const [notesInput, setNotesInput] = useState('');

  const completedList = workouts.filter((w) => w.status === 'completed');
  const totalMinutes = completedList.reduce((acc, w) => acc + (w.durationMin || 0), 0);

  const rowSplitSecPer500 =
    profile.rowFtpWatts > 0 ? Math.round(500 * Math.pow(2.8 / profile.rowFtpWatts, 1 / 3)) : 125;
  const estimatedErgTotalSec = 8 * (rowSplitSecPer500 * 2);
  const estimatedStationsTotalSec = 28 * 60;
  const estimatedHyroxTotalMin = Math.round((estimatedErgTotalSec + estimatedStationsTotalSec) / 60);

  const resetForm = () => {
    setNameInput('');
    setWeightInput('');
    setRepsInput('');
    setDistanceInput('');
    setTimeMinInput('');
    setTimeSecInput('');
    setWattsInput('');
    setNotesInput('');
  };

  const handleSelectTab = (tab: StatsTab) => {
    setActiveTab(tab);
    setSelectedChartName('');
    resetForm();
  };

  const handleSelectPreset = (preset: string) => {
    setNameInput(preset);
    // Autocompletar distancia numérica si el preset incluye metros o km
    const kmMatch = preset.match(/(\d+(?:\.\d+)?)\s*km/i);
    const mMatch = preset.match(/(\d+(?:\.\d+)?)\s*m/i);
    if (kmMatch) {
      setDistanceInput((parseFloat(kmMatch[1]) * 1000).toString());
    } else if (mMatch) {
      setDistanceInput(mMatch[1].replace('.', ''));
    } else if (preset.includes('1.000m')) {
      setDistanceInput('1000');
    } else if (preset.includes('2.000m')) {
      setDistanceInput('2000');
    } else if (preset.includes('5.000m')) {
      setDistanceInput('5000');
    } else if (preset.includes('10.000m')) {
      setDistanceInput('10000');
    } else if (preset.includes('1.500m')) {
      setDistanceInput('1500');
    }
  };

  const handleSaveEntry = async () => {
    if (activeTab === 'overview') return;
    if (!nameInput.trim()) {
      showAlert('Falta el nombre', 'Escribe o selecciona un movimiento, Hero WOD o distancia.');
      return;
    }

    const mins = parseInt(timeMinInput, 10) || 0;
    const secs = parseInt(timeSecInput, 10) || 0;
    const totalSec = mins * 60 + secs;

    let finalName = nameInput.trim();
    if (activeTab === 'rowing') {
      const lower = finalName.toLowerCase();
      if (!lower.includes('casa') && !lower.includes('gym')) {
        finalName = `${finalName} (${rowingLocation === 'casa' ? 'Casa' : 'Gym'})`;
      }
    }

    const newEntry: StatEntry = {
      id: 'st_' + Date.now(),
      category: activeTab,
      name: finalName,
      weightKg: weightInput ? parseFloat(weightInput.replace(',', '.')) : undefined,
      reps: repsInput ? parseInt(repsInput, 10) : undefined,
      distanceM: distanceInput ? parseInt(distanceInput, 10) : undefined,
      durationSec: totalSec > 0 ? totalSec : undefined,
      watts: wattsInput ? parseInt(wattsInput, 10) : undefined,
      notes: notesInput.trim() || undefined,
      date: new Date().toISOString().split('T')[0],
    };

    await addStatEntry(newEntry);
    if (activeTab === 'sports' && !(profile.customSports || []).includes(newEntry.name) && !(PRESETS.sports || []).includes(newEntry.name)) {
      await updateProfile({ customSports: [...(profile.customSports || []), newEntry.name] });
    }
    resetForm();
    showAlert('¡Marca Registrada!', `Se ha guardado "${newEntry.name}" en tus estadísticas.`);
  };

  const updateHyroxSplit = (splitName: string, field: 'min' | 'sec', value: string) => {
    const digitsOnly = value.replace(/[^0-9]/g, '');
    setHyroxSplits((prev) => ({
      ...prev,
      [splitName]: {
        min: field === 'min' ? digitsOnly : prev[splitName]?.min || '',
        sec: field === 'sec' ? digitsOnly : prev[splitName]?.sec || '',
        alt: prev[splitName]?.alt || '',
      },
    }));
  };

  const updateHyroxSplitAlt = (splitName: string, altText: string) => {
    setHyroxSplits((prev) => ({
      ...prev,
      [splitName]: {
        min: prev[splitName]?.min || '',
        sec: prev[splitName]?.sec || '',
        alt: altText,
      },
    }));
  };

  const getSplitSeconds = (splitName: string): number => {
    const val = hyroxSplits[splitName];
    if (!val) return 0;
    const m = parseInt(val.min, 10) || 0;
    const s = parseInt(val.sec, 10) || 0;
    return m * 60 + s;
  };

  const handleSaveHyroxRace = async () => {
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(hyroxDateInput.trim())
      ? hyroxDateInput.trim()
      : new Date().toISOString().split('T')[0];
    const tag = hyroxRaceLabel.trim();
    const baseId = Date.now();

    const entriesToAdd: StatEntry[] = [];
    let totalRunSec = 0;
    let totalStationsSec = 0;
    let totalRoxzoneSec = 0;
    let altCount = 0;

    HYROX_RACE_SPLITS.forEach((sp, idx) => {
      const sec = getSplitSeconds(sp.name);
      const altText = (hyroxSplits[sp.name]?.alt || '').trim();
      if (sec <= 0 && !altText) return;
      if (sp.kind === 'run') totalRunSec += sec;
      else if (sp.kind === 'station') totalStationsSec += sec;
      else totalRoxzoneSec += sec;
      if (altText) altCount++;

      const noteParts: string[] = [];
      if (tag) noteParts.push(tag);
      if (altText) noteParts.push(`Sustituido por: ${altText}`);

      entriesToAdd.push({
        id: `hyx_${baseId}_${idx}`,
        category: 'hyrox',
        name: sp.name,
        distanceM: sp.distanceM,
        durationSec: sec > 0 ? sec : undefined,
        notes: noteParts.length > 0 ? noteParts.join(' • ') : undefined,
        date: validDate,
      });
    });

    if (entriesToAdd.length === 0) {
      showAlert('Sin tiempos', 'Introduce al menos el tiempo de un km o una estación.');
      return;
    }

    const grandTotalSec = totalRunSec + totalStationsSec + totalRoxzoneSec;
    if (entriesToAdd.length >= 2 && grandTotalSec > 0) {
      const summaryParts: string[] = [];
      if (tag) summaryParts.push(tag);
      if (totalRunSec > 0) summaryParts.push(`8km: ${formatTime(totalRunSec)}`);
      if (totalStationsSec > 0) summaryParts.push(`Estaciones: ${formatTime(totalStationsSec)}`);
      if (totalRoxzoneSec > 0) summaryParts.push(`Roxzone: ${formatTime(totalRoxzoneSec)}`);
      if (altCount > 0) summaryParts.push(`${altCount} sust.`);
      entriesToAdd.unshift({
        id: `hyx_${baseId}_total`,
        category: 'hyrox',
        name: 'Hyrox Completo (Total)',
        durationSec: grandTotalSec,
        notes: summaryParts.join(' • ') || undefined,
        date: validDate,
      });
    }

    await addStatEntries(entriesToAdd);
    setHyroxSplits({});
    setHyroxRaceLabel('');
    if (entriesToAdd.length >= 2) {
      setSelectedChartName('Hyrox Completo (Total)');
    } else {
      setSelectedChartName(entriesToAdd[0].name);
    }
    showAlert(
      '¡Hyrox Registrado!',
      `Se han guardado ${entriesToAdd.length} marcas (${formatTime(grandTotalSec)} total). Ya puedes ver tu mejora por estación y por km en los gráficos.`
    );
  };

  const renderCategoryContent = (cat: StatCategory) => {
    const rawEntries = statEntries.filter((e) => {
      if (e.category !== cat) return false;
      // Mostrar siempre marcas añadidas en Estadísticas / RMs de pesas
      if (!e.workoutId) return true;
      // Si viene de un entrenamiento, mostrar solo si es Favorito (⭐) o Prueba de Nivel/Resistencia
      const linked = workouts.find((w) => w.id === e.workoutId);
      if (!linked) return true;
      return Boolean(linked.isStarred || linked.isAssessment || linked.isMonthlyTest);
    });
    const entries =
      cat === 'rowing' && rowingFilter !== 'all'
        ? rawEntries.filter((e) => {
            const lower = e.name.toLowerCase();
            if (rowingFilter === 'casa') return lower.includes('casa');
            return !lower.includes('casa');
          })
        : rawEntries;

    const presets =
      cat === 'sports'
        ? Array.from(new Set([...(PRESETS[cat] || []), ...(profile.customSports || [])]))
        : cat === 'rowing'
        ? (PRESETS.rowing || []).filter((p) =>
            rowingLocation === 'casa' ? p.includes('(Casa)') : p.includes('(Gym)')
          )
        : PRESETS[cat] || [];

    // Nombres únicos registrados para poder filtrar el gráfico
    const uniqueNames = Array.from(new Set(entries.map((e) => e.name)));
    const activeChartName =
      selectedChartName && uniqueNames.includes(selectedChartName)
        ? selectedChartName
        : uniqueNames[0] || '';

    // Datos ordenados cronológicamente (del más antiguo al más reciente) para el gráfico
    const chartEntries = entries
      .filter((e) => e.name === activeChartName)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));

    const weightChartData: ChartDataPoint[] = chartEntries
      .filter((e) => e.weightKg !== undefined)
      .map((e) => ({
        label: formatShortDate(e.date),
        value: e.weightKg!,
        displayValue: `${e.weightKg}kg`,
      }));

    const timeChartData: ChartDataPoint[] = chartEntries
      .filter((e) => e.durationSec !== undefined)
      .map((e) => ({
        label: formatShortDate(e.date),
        value: e.durationSec!,
        displayValue: formatTime(e.durationSec),
      }));

    const wattsChartData: ChartDataPoint[] = chartEntries
      .filter((e) => e.watts !== undefined)
      .map((e) => ({
        label: formatShortDate(e.date),
        value: e.watts!,
        displayValue: `${e.watts}W`,
      }));

    // Ritmo /500m para Remo
    const rowPaceChartData: ChartDataPoint[] =
      cat === 'rowing'
        ? chartEntries
            .filter((e) => e.distanceM && e.durationSec)
            .map((e) => {
              const split500 = Math.round((e.durationSec! / e.distanceM!) * 500);
              return {
                label: formatShortDate(e.date),
                value: split500,
                displayValue: formatTime(split500),
              };
            })
        : [];

    // Velocidad km/h para Bici
    const bikeSpeedChartData: ChartDataPoint[] =
      cat === 'bike'
        ? chartEntries
            .filter((e) => e.distanceM && e.durationSec)
            .map((e) => {
              const kmh = Math.round(((e.distanceM! / 1000) / (e.durationSec! / 3600)) * 10) / 10;
              return {
                label: formatShortDate(e.date),
                value: kmh,
                displayValue: `${kmh}`,
              };
            })
        : [];

    return (
      <View style={styles.categoryContainer}>
        {/* FILTRO REMO CASA VS REMO GYM */}
        {cat === 'rowing' && (
          <View style={styles.hyroxModeToggleRow}>
            {[
              { key: 'all' as const, label: '📊 Todos' },
              { key: 'gym' as const, label: '🏋️ Remo Gym' },
              { key: 'casa' as const, label: '🏠 Remo Casa' },
            ].map((f) => (
              <TouchableOpacity
                key={f.key}
                style={[styles.hyroxModeBtn, rowingFilter === f.key && styles.hyroxModeBtnActive]}
                onPress={() => {
                  setRowingFilter(f.key);
                  setSelectedChartName('');
                }}
              >
                <Text
                  style={[
                    styles.hyroxModeBtnText,
                    rowingFilter === f.key && styles.hyroxModeBtnTextActive,
                  ]}
                >
                  {f.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* GRÁFICOS DE MEJORA DE LA DISCIPLINA */}
        {uniqueNames.length > 0 && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionTitleRow}>
              <TrendingUp size={18} color="#10B981" />
              <Text style={styles.sectionTitle}>GRÁFICO DE MEJORA</Text>
            </View>

            {uniqueNames.length > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 12 }}
              >
                {uniqueNames.map((n) => (
                  <TouchableOpacity
                    key={n}
                    style={[
                      styles.presetChip,
                      activeChartName === n && styles.presetChipActive,
                    ]}
                    onPress={() => setSelectedChartName(n)}
                  >
                    <Text
                      style={[
                        styles.presetChipText,
                        activeChartName === n && styles.presetChipTextActive,
                      ]}
                    >
                      {n}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            {rowPaceChartData.length > 0 && (
              <ProgressChart
                title={`Ritmo cada 500m: ${activeChartName}`}
                subtitle="Minutos y segundos cada 500 metros (min:seg /500m)"
                data={rowPaceChartData}
                higherIsBetter={false}
                accentColor="#F59E0B"
              />
            )}

            {weightChartData.length > 0 && (
              <ProgressChart
                title={`Progresión de Peso: ${activeChartName}`}
                subtitle="Carga máxima registrada (kg)"
                data={weightChartData}
                higherIsBetter={true}
                accentColor="#F59E0B"
              />
            )}

            {timeChartData.length > 0 && (
              <ProgressChart
                title={`Evolución de Tiempo: ${activeChartName}`}
                subtitle="Menor tiempo = mayor rendimiento"
                data={timeChartData}
                higherIsBetter={false}
                accentColor="#38BDF8"
              />
            )}

            {wattsChartData.length > 0 && (
              <ProgressChart
                title={`Evolución de Potencia: ${activeChartName}`}
                subtitle="Vatios medios (W)"
                data={wattsChartData}
                higherIsBetter={true}
                accentColor="#10B981"
              />
            )}

            {rowPaceChartData.length > 0 && (
              <ProgressChart
                title={`Ritmo cada 500m: ${activeChartName}`}
                subtitle="Tiempo medio cada 500 metros (min:seg /500m)"
                data={rowPaceChartData}
                higherIsBetter={false}
                accentColor="#F59E0B"
              />
            )}

            {bikeSpeedChartData.length > 0 && (
              <ProgressChart
                title={`Velocidad Media (km/h): ${activeChartName}`}
                subtitle="Kilómetros por hora promedio"
                data={bikeSpeedChartData}
                higherIsBetter={true}
                accentColor="#F59E0B"
              />
            )}
          </View>
        )}

        {/* RESUMEN DE PROGRESO HYROX (PR vs ÚLTIMO) */}
        {cat === 'hyrox' && entries.length > 0 && (() => {
          const orderedNames = [
            'Hyrox Completo (Total)',
            'HYROX Half-Sim (Total)',
            'HYROX PFT (Total)',
            ...HYROX_RACE_SPLITS.map((s) => s.name),
          ];
          const extraNames = uniqueNames.filter((n) => !orderedNames.includes(n));
          const rows = [...orderedNames, ...extraNames]
            .map((name) => {
              const items = entries
                .filter((e) => e.name === name && e.durationSec && e.durationSec > 0)
                .sort((a, b) => b.date.localeCompare(a.date));
              if (items.length === 0) return null;
              const latest = items[0].durationSec!;
              const best = Math.min(...items.map((i) => i.durationSec!));
              const prev = items.length >= 2 ? items[1].durationSec! : null;
              const diff = prev !== null ? latest - prev : null;
              return { name, latest, best, diff, count: items.length };
            })
            .filter(Boolean) as { name: string; latest: number; best: number; diff: number | null; count: number }[];

          if (rows.length === 0) return null;
          return (
            <View style={styles.sectionCard}>
              <View style={styles.sectionTitleRow}>
                <Zap size={18} color="#F59E0B" />
                <Text style={styles.sectionTitle}>PROGRESO HYROX (ÚLTIMO VS MEJOR)</Text>
              </View>
              <Text style={[styles.presetsLabel, { marginBottom: 10 }]}>
                Toca cualquier estación o km para ver su gráfico de evolución arriba:
              </Text>
              <View style={styles.hyroxSummaryHeader}>
                <Text style={[styles.hyroxColHead, { flex: 1.7 }]}>ESTACIÓN / KM</Text>
                <Text style={[styles.hyroxColHead, { flex: 0.7, textAlign: 'right' }]}>ÚLTIMO</Text>
                <Text style={[styles.hyroxColHead, { flex: 0.7, textAlign: 'right' }]}>MEJOR</Text>
                <Text style={[styles.hyroxColHead, { flex: 0.7, textAlign: 'right' }]}>Δ</Text>
              </View>
              {rows.map((r) => {
                const isSelected = activeChartName === r.name;
                const isTotal = r.name === 'Hyrox Completo (Total)';
                const diffText =
                  r.diff === null
                    ? '—'
                    : r.diff === 0
                    ? '='
                    : r.diff < 0
                    ? `-${formatTime(Math.abs(r.diff))}`
                    : `+${formatTime(r.diff)}`;
                const diffColor =
                  r.diff === null || r.diff === 0
                    ? '#64748B'
                    : r.diff < 0
                    ? '#10B981'
                    : '#F97316';
                return (
                  <TouchableOpacity
                    key={r.name}
                    style={[
                      styles.hyroxSummaryRow,
                      isTotal && styles.hyroxSummaryRowTotal,
                      isSelected && styles.hyroxSummaryRowSelected,
                    ]}
                    onPress={() => setSelectedChartName(r.name)}
                  >
                    <Text
                      style={[
                        styles.hyroxSummaryName,
                        isTotal && { color: '#F59E0B', fontWeight: '900' },
                      ]}
                      numberOfLines={1}
                    >
                      {r.name}
                    </Text>
                    <Text style={styles.hyroxSummaryTime}>{formatTime(r.latest)}</Text>
                    <Text style={[styles.hyroxSummaryTime, { color: '#38BDF8', fontWeight: '800' }]}>
                      {formatTime(r.best)}
                    </Text>
                    <Text style={[styles.hyroxSummaryDiff, { color: diffColor }]}>
                      {diffText}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          );
        })()}

        {/* SELECTOR MODO HYROX: CARRERA COMPLETA vs ESTACIÓN SUELTA */}
        {cat === 'hyrox' && (
          <View style={styles.hyroxModeToggleRow}>
            <TouchableOpacity
              style={[
                styles.hyroxModeBtn,
                hyroxFormMode === 'race' && styles.hyroxModeBtnActive,
              ]}
              onPress={() => setHyroxFormMode('race')}
            >
              <Text
                style={[
                  styles.hyroxModeBtnText,
                  hyroxFormMode === 'race' && styles.hyroxModeBtnTextActive,
                ]}
              >
                🏁 Carrera Completa (8 Km + 8 Est.)
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.hyroxModeBtn,
                hyroxFormMode === 'single' && styles.hyroxModeBtnActive,
              ]}
              onPress={() => setHyroxFormMode('single')}
            >
              <Text
                style={[
                  styles.hyroxModeBtnText,
                  hyroxFormMode === 'single' && styles.hyroxModeBtnTextActive,
                ]}
              >
                ⏱️ Estación o Km suelto
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* FORMULARIO COMPLETO DE HYROX (8 KM + 8 ESTACIONES + ROXZONE) */}
        {cat === 'hyrox' && hyroxFormMode === 'race' && (() => {
          let totalRun = 0;
          let totalStations = 0;
          let totalRox = 0;
          HYROX_RACE_SPLITS.forEach((sp) => {
            const sec = getSplitSeconds(sp.name);
            if (sp.kind === 'run') totalRun += sec;
            else if (sp.kind === 'station') totalStations += sec;
            else totalRox += sec;
          });
          const grandTotal = totalRun + totalStations + totalRox;

          return (
            <View style={styles.sectionCard}>
              <Text style={styles.formTitle}>REGISTRAR HYROX COMPLETO (TIEMPO POR KM Y ESTACIÓN)</Text>
              <Text style={[styles.presetsLabel, { marginBottom: 12 }]}>
                Rellena los parciales que tengas (min : seg). Cada km y cada estación se guardará por separado para ver tu evolución exacta.
              </Text>

              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>FECHA (AAAA-MM-DD)</Text>
                  <TextInput
                    style={styles.textInput}
                    value={hyroxDateInput}
                    onChangeText={setHyroxDateInput}
                    placeholder="2026-12-15"
                    placeholderTextColor="#64748B"
                  />
                </View>
                <View style={{ flex: 1.4 }}>
                  <Text style={styles.inputLabel}>EVENTO / NOTA (OPCIONAL)</Text>
                  <TextInput
                    style={styles.textInput}
                    value={hyroxRaceLabel}
                    onChangeText={setHyroxRaceLabel}
                    placeholder="Ej: Hyrox Madrid, Simulación..."
                    placeholderTextColor="#64748B"
                  />
                </View>
              </View>

              {HYROX_RACE_SPLITS.map((sp) => {
                const val = hyroxSplits[sp.name] || { min: '', sec: '', alt: '' };
                const isRun = sp.kind === 'run';
                const isStation = sp.kind === 'station';
                const isRox = sp.kind === 'roxzone';
                return (
                  <View
                    key={sp.name}
                    style={[
                      styles.hyroxSplitRow,
                      isRun && styles.hyroxSplitRowRun,
                      isRox && styles.hyroxSplitRowRox,
                      { flexDirection: 'column', alignItems: 'stretch' },
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text
                        style={[
                          styles.hyroxSplitLabel,
                          isRun && { color: '#38BDF8' },
                          isRox && { color: '#94A3B8' },
                        ]}
                      >
                        {sp.shortLabel}
                      </Text>
                      <View style={styles.hyroxSplitTimeBox}>
                        <TextInput
                          style={styles.hyroxSplitInput}
                          value={val.min}
                          onChangeText={(t) => updateHyroxSplit(sp.name, 'min', t)}
                          keyboardType="numeric"
                          placeholder="min"
                          placeholderTextColor="#475569"
                          maxLength={2}
                        />
                        <Text style={styles.timeColon}>:</Text>
                        <TextInput
                          style={styles.hyroxSplitInput}
                          value={val.sec}
                          onChangeText={(t) => updateHyroxSplit(sp.name, 'sec', t)}
                          keyboardType="numeric"
                          placeholder="seg"
                          placeholderTextColor="#475569"
                          maxLength={2}
                        />
                      </View>
                    </View>
                    {isStation && (
                      <TextInput
                        style={styles.hyroxAltInput}
                        value={val.alt || ''}
                        onChangeText={(t) => updateHyroxSplitAlt(sp.name, t)}
                        placeholder="¿Sin material? Escribe qué hiciste (ej: Bici 1km, Peso muerto...)"
                        placeholderTextColor="#475569"
                      />
                    )}
                  </View>
                );
              })}

              {/* TOTALES EN VIVO */}
              <View style={styles.hyroxTotalsBox}>
                <View style={styles.hyroxTotalCol}>
                  <Text style={styles.hyroxTotalLabel}>CARRERA (8 KM)</Text>
                  <Text style={[styles.hyroxTotalVal, { color: '#38BDF8' }]}>
                    {totalRun > 0 ? formatTime(totalRun) : '—'}
                  </Text>
                </View>
                <View style={styles.hyroxTotalCol}>
                  <Text style={styles.hyroxTotalLabel}>ESTACIONES</Text>
                  <Text style={[styles.hyroxTotalVal, { color: '#10B981' }]}>
                    {totalStations > 0 ? formatTime(totalStations) : '—'}
                  </Text>
                </View>
                <View style={styles.hyroxTotalCol}>
                  <Text style={styles.hyroxTotalLabel}>TOTAL HYROX</Text>
                  <Text style={[styles.hyroxTotalVal, { color: '#F59E0B' }]}>
                    {grandTotal > 0 ? formatTime(grandTotal) : '—'}
                  </Text>
                </View>
              </View>

              <TouchableOpacity style={styles.addStatButton} onPress={handleSaveHyroxRace}>
                <Plus size={18} color="#0F172A" />
                <Text style={styles.addStatButtonText}>GUARDAR HYROX COMPLETO</Text>
              </TouchableOpacity>
            </View>
          );
        })()}

        {/* FORMULARIO PARA AÑADIR MARCA */}
        {(cat !== 'hyrox' || hyroxFormMode === 'single') && (
        <View style={styles.sectionCard}>
          <Text style={styles.formTitle}>
            {cat === 'strength' && 'REGISTRAR PESO Y REPS (FUERZA)'}
            {cat === 'crossfit' && 'REGISTRAR WOD / HERO / MOVIMIENTO'}
            {cat === 'rowing' && 'REGISTRAR TIEMPO Y DISTANCIA EN REMO'}
            {cat === 'bike' && 'REGISTRAR TIEMPO Y DISTANCIA EN BICI'}
            {cat === 'swimming' && 'REGISTRAR TIEMPO Y DISTANCIA EN PISCINA'}
            {cat === 'running' && 'REGISTRAR TIEMPO Y DISTANCIA EN CARRERA'}
            {cat === 'hyrox' && 'REGISTRAR ESTACIÓN HYROX'}
            {cat === 'sports' && 'REGISTRAR SESIÓN DE DEPORTE (SURF, WINDSURF...)'}
          </Text>

          {cat === 'strength' ? (
            <ExerciseVisualPicker
              selectedName={nameInput}
              onSelect={(name) => setNameInput(name)}
              includeErgs={false}
            />
          ) : (
            <>
              {cat === 'rowing' && (
                <View style={[styles.hyroxModeToggleRow, { marginBottom: 10 }]}>
                  <TouchableOpacity
                    style={[styles.hyroxModeBtn, rowingLocation === 'gym' && styles.hyroxModeBtnActive]}
                    onPress={() => {
                      setRowingLocation('gym');
                      if (nameInput.includes('(Casa)')) setNameInput(nameInput.replace('(Casa)', '(Gym)'));
                    }}
                  >
                    <Text
                      style={[
                        styles.hyroxModeBtnText,
                        rowingLocation === 'gym' && styles.hyroxModeBtnTextActive,
                      ]}
                    >
                      🏋️ Remo Gym (Concept2)
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.hyroxModeBtn, rowingLocation === 'casa' && styles.hyroxModeBtnActive]}
                    onPress={() => {
                      setRowingLocation('casa');
                      if (nameInput.includes('(Gym)')) setNameInput(nameInput.replace('(Gym)', '(Casa)'));
                    }}
                  >
                    <Text
                      style={[
                        styles.hyroxModeBtnText,
                        rowingLocation === 'casa' && styles.hyroxModeBtnTextActive,
                      ]}
                    >
                      🏠 Remo Casa
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
              <Text style={styles.presetsLabel}>Selección rápida (toca para rellenar):</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.presetsScroll}>
                {presets.map((p) => (
                  <TouchableOpacity
                    key={p}
                    style={[styles.presetChip, nameInput === p && styles.presetChipActive]}
                    onPress={() => handleSelectPreset(p)}
                  >
                    <Text style={[styles.presetChipText, nameInput === p && styles.presetChipTextActive]}>
                      {p}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </>
          )}

          <View style={styles.inputRowFull}>
            <Text style={styles.inputLabel}>
              {cat === 'strength'
                ? 'MOVIMIENTO:'
                : cat === 'crossfit'
                ? 'HERO WOD / MOVIMIENTO:'
                : cat === 'hyrox'
                ? 'ESTACIÓN:'
                : 'PRUEBA / DISTANCIA:'}
            </Text>
            <TextInput
              style={styles.textInput}
              value={nameInput}
              onChangeText={setNameInput}
              placeholder={
                cat === 'strength'
                  ? 'Ej: Sentadilla, Press Banca...'
                  : cat === 'crossfit'
                  ? 'Ej: Murph, Fran, Snatch...'
                  : 'Ej: 2.000m, 400m Crol, 10 km...'
              }
              placeholderTextColor="#64748B"
            />
          </View>

          {/* CAMPOS NUMÉRICOS SEGÚN TIPO */}
          <View style={styles.numericFieldsGrid}>
            {(cat === 'strength' || cat === 'crossfit' || cat === 'hyrox') && (
              <View style={styles.fieldBox}>
                <Text style={styles.inputLabel}>PESO (KG)</Text>
                <TextInput
                  style={styles.numInput}
                  value={weightInput}
                  onChangeText={setWeightInput}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor="#64748B"
                />
              </View>
            )}

            {(cat === 'strength' || cat === 'crossfit') && (
              <View style={styles.fieldBox}>
                <Text style={styles.inputLabel}>REPS</Text>
                <TextInput
                  style={styles.numInput}
                  value={repsInput}
                  onChangeText={setRepsInput}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor="#64748B"
                />
              </View>
            )}

            {(cat === 'rowing' || cat === 'bike' || cat === 'swimming' || cat === 'running' || cat === 'hyrox' || cat === 'sports') && (
              <View style={styles.fieldBox}>
                <Text style={styles.inputLabel}>DISTANCIA (M)</Text>
                <TextInput
                  style={styles.numInput}
                  value={distanceInput}
                  onChangeText={setDistanceInput}
                  keyboardType="numeric"
                  placeholder="Ej: 2000"
                  placeholderTextColor="#64748B"
                />
              </View>
            )}

            {cat !== 'strength' && (
              <View style={styles.fieldBoxWide}>
                <Text style={styles.inputLabel}>TIEMPO (MIN : SEG)</Text>
                <View style={styles.timeInputsRow}>
                  <TextInput
                    style={styles.timeNumInput}
                    value={timeMinInput}
                    onChangeText={setTimeMinInput}
                    keyboardType="numeric"
                    placeholder="min"
                    placeholderTextColor="#64748B"
                    maxLength={3}
                  />
                  <Text style={styles.timeColon}>:</Text>
                  <TextInput
                    style={styles.timeNumInput}
                    value={timeSecInput}
                    onChangeText={setTimeSecInput}
                    keyboardType="numeric"
                    placeholder="seg"
                    placeholderTextColor="#64748B"
                    maxLength={2}
                  />
                </View>
              </View>
            )}

            {(cat === 'rowing' || cat === 'bike') && (
              <View style={styles.fieldBox}>
                <Text style={styles.inputLabel}>VATIOS (W)</Text>
                <TextInput
                  style={styles.numInput}
                  value={wattsInput}
                  onChangeText={setWattsInput}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor="#64748B"
                />
              </View>
            )}
          </View>

          <View style={styles.inputRowFull}>
            <Text style={styles.inputLabel}>NOTAS (OPCIONAL):</Text>
            <TextInput
              style={styles.textInput}
              value={notesInput}
              onChangeText={setNotesInput}
              placeholder="Ej: Con chaleco 9kg, Rx, piscina 25m..."
              placeholderTextColor="#64748B"
            />
          </View>

          <TouchableOpacity style={styles.addStatButton} onPress={handleSaveEntry}>
            <Plus size={18} color="#0F172A" />
            <Text style={styles.addStatButtonText}>GUARDAR MARCA</Text>
          </TouchableOpacity>
        </View>
        )}

        {/* LISTADO DE MARCAS REGISTRADAS */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionTitleRow}>
            <Award size={18} color="#F59E0B" />
            <Text style={styles.sectionTitle}>TUS MARCAS Y PROGRESIÓN ({entries.length})</Text>
          </View>

          {entries.length === 0 ? (
            <Text style={styles.emptyCatText}>
              Todavía no hay registros en esta categoría. ¡Añade tu primera marca arriba!
            </Text>
          ) : (
            <View style={styles.recordsList}>
              {entries.map((entry) => {
                // Calcular 1RM estimado (Fórmula Brzycki / Epley) para pesas
                const est1RM =
                  entry.category === 'strength' && entry.weightKg && entry.reps && entry.reps > 1
                    ? Math.round(entry.weightKg * (1 + entry.reps / 30))
                    : entry.weightKg;

                // Calcular ritmo por 500m en remo o por 100m en piscina
                let paceText = '';
                if (entry.category === 'rowing' && entry.distanceM && entry.durationSec) {
                  const split500 = Math.round((entry.durationSec / entry.distanceM) * 500);
                  paceText = `Ritmo: ${formatTime(split500)} /500m`;
                } else if (entry.category === 'swimming' && entry.distanceM && entry.durationSec) {
                  const split100 = Math.round((entry.durationSec / entry.distanceM) * 100);
                  paceText = `Ritmo: ${formatTime(split100)} /100m`;
                } else if (entry.category === 'running' && entry.distanceM && entry.durationSec) {
                  const splitKm = Math.round((entry.durationSec / entry.distanceM) * 1000);
                  paceText = `Ritmo: ${formatTime(splitKm)} /km`;
                } else if (entry.category === 'bike' && entry.distanceM && entry.durationSec) {
                  const kmh = ((entry.distanceM / 1000) / (entry.durationSec / 3600)).toFixed(1);
                  paceText = `Vel: ${kmh} km/h`;
                }

                const linkedW = entry.workoutId ? workouts.find((w) => w.id === entry.workoutId) : undefined;
                const badgeText =
                  linkedW?.isAssessment || linkedW?.isMonthlyTest
                    ? '🎯 Test Nivel'
                    : linkedW?.isStarred
                    ? '⭐ Favorito'
                    : entry.category === 'strength' && entry.weightKg
                    ? '💪 RM Pesas'
                    : null;

                return (
                  <View key={entry.id} style={styles.entryCard}>
                    <View style={styles.entryMainRow}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Text style={styles.entryTitle}>{entry.name}</Text>
                          {badgeText && (
                            <Text style={{ fontSize: 10, fontWeight: '900', color: '#F59E0B', backgroundColor: 'rgba(245, 158, 11, 0.16)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 }}>
                              {badgeText}
                            </Text>
                          )}
                        </View>
                        <Text style={styles.entryDate}>{entry.date}</Text>
                        {entry.notes && <Text style={styles.entryNotes}>{entry.notes}</Text>}
                      </View>

                      <View style={styles.entryMetricsCol}>
                        {entry.weightKg !== undefined && (
                          <Text style={styles.entryHighlight}>
                            {entry.weightKg} kg {entry.reps ? `× ${entry.reps} reps` : ''}
                          </Text>
                        )}
                        {entry.weightKg === undefined && entry.reps !== undefined && (
                          <Text style={styles.entryHighlight}>{entry.reps} reps</Text>
                        )}
                        {entry.durationSec !== undefined && (
                          <View style={styles.timeBadge}>
                            <Clock size={12} color="#38BDF8" />
                            <Text style={styles.entryTime}>{formatTime(entry.durationSec)}</Text>
                          </View>
                        )}
                        {entry.watts !== undefined && (
                          <Text style={styles.entrySubMetric}>{entry.watts} W medios</Text>
                        )}
                        {paceText !== '' && <Text style={styles.entryPace}>{paceText}</Text>}
                        {est1RM && entry.reps && entry.reps > 1 && (
                          <Text style={styles.entry1RM}>1RM est: {est1RM} kg</Text>
                        )}
                      </View>

                      <TouchableOpacity
                        style={styles.deleteBtn}
                        onPress={() => deleteStatEntry(entry.id)}
                      >
                        <Trash2 size={16} color="#EF4444" />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* ENTRENAMIENTOS COMPLETADOS DE ESTA DISCIPLINA */}
        {(() => {
          const catToMod: Record<StatCategory, string[]> = {
            strength: ['strength'],
            crossfit: ['crossfit_no_impact'],
            rowing: ['rowing'],
            bike: ['bike_erg'],
            swimming: ['swimming'],
            running: ['running'],
            hyrox: ['hyrox_adapted'],
            sports: ['other_sport'],
          };
          const keywordsByCat: Record<StatCategory, string[]> = {
            strength: ['sentadilla', 'peso muerto', 'press', 'hip thrust', 'dominada', 'curl', 'banca'],
            crossfit: ['murph', 'fran', 'cindy', 'wod', 'amrap', 'emom', 'thruster', 'snatch'],
            rowing: ['remo', 'rowerg'],
            bike: ['bici', 'bike'],
            swimming: ['nad', 'crol', 'piscina'],
            running: ['carrera', 'correr', 'run', 'km'],
            hyrox: ['hyrox', 'sled', 'skierg', 'farmers', 'wall ball', 'lunges', 'burpee broad'],
            sports: ['surf', 'windsurf', 'pádel', 'padel', 'escalada', 'senderismo'],
          };
          const mods = catToMod[cat] || [];
          const kws = keywordsByCat[cat] || [];
          const catWorkouts = completedList
            .filter((w) => {
              if (mods.includes(w.modality)) return true;
              return w.blocks.some((b) =>
                b.sets.some((s) => kws.some((k) => s.exerciseName.toLowerCase().includes(k)))
              );
            })
            .slice(0, 10);

          if (catWorkouts.length === 0) return null;
          return (
            <View style={styles.sectionCard}>
              <View style={styles.sectionTitleRow}>
                <Activity size={18} color="#38BDF8" />
                <Text style={styles.sectionTitle}>
                  ENTRENAMIENTOS HECHOS ({catWorkouts.length})
                </Text>
              </View>
              <View style={{ gap: 8 }}>
                {catWorkouts.map((w) => {
                  const setsSummary = w.blocks
                    .flatMap((b) => b.sets)
                    .slice(0, 4)
                    .map((s) => s.exerciseName)
                    .join(' • ');
                  return (
                    <View key={w.id} style={styles.analyticsPeriodRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.analyticsPeriodLabel}>{w.title}</Text>
                        <Text style={styles.analyticsPeriodMods} numberOfLines={1}>
                          {w.scheduledDate}
                          {setsSummary ? ` • ${setsSummary}` : ''}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.analyticsPeriodVal}>
                          {formatDurationMin(w.durationMin, true)}
                        </Text>
                        <Text style={styles.analyticsPeriodRpe}>
                          {w.calories ? `${w.calories} kcal` : ''}
                          {w.heartRate?.avgHr ? `${w.calories ? ' • ' : ''}${w.heartRate.avgHr} bpm` : ''}
                          {!w.calories && !w.heartRate?.avgHr && w.postRpe ? `RPE ${w.postRpe}/10` : ''}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })()}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>ESTADÍSTICAS Y MARCAS</Text>
        <Text style={styles.headerSubtitle}>Pesas, CrossFit Heroes, Remo, Bici, Piscina y Hyrox</Text>
      </View>

      {/* SUB-PESTAÑAS POR DISCIPLINA */}
      <View style={styles.tabsWrapper}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsScroll}>
          {TABS.map((t) => {
            const isActive = activeTab === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                style={[styles.tabPill, isActive && styles.tabPillActive]}
                onPress={() => handleSelectTab(t.key)}
              >
                <Text style={styles.tabEmoji}>{t.emoji}</Text>
                <Text style={[styles.tabPillText, isActive && styles.tabPillTextActive]}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {activeTab === 'overview' ? (
          <>
            {/* ESTIMADOR HYROX (HALF-SIM × 2.10-2.20 O BASE ERG) */}
            {(() => {
              const latestHalfSim = statEntries
                .filter((e) => e.category === 'hyrox' && e.name === 'HYROX Half-Sim (Total)' && e.durationSec && e.durationSec > 0)
                .sort((a, b) => b.date.localeCompare(a.date))[0];
              const estLowMin = latestHalfSim ? Math.round((latestHalfSim.durationSec! * 2.1) / 60) : null;
              const estHighMin = latestHalfSim ? Math.round((latestHalfSim.durationSec! * 2.2) / 60) : null;

              return (
                <View style={styles.hyroxCard}>
                  <View style={styles.hyroxTopRow}>
                    <View>
                      <Text style={styles.hyroxCardBadge}>
                        {latestHalfSim ? 'ESTIMACIÓN HYROX (SEGÚN HALF-SIM)' : 'TIEMPO HYROX ADAPTADO ESTIMADO'}
                      </Text>
                      <Text style={styles.hyroxTimeText}>
                        {latestHalfSim && estLowMin && estHighMin
                          ? `${formatDurationMin(estLowMin)} – ${formatDurationMin(estHighMin)}`
                          : formatDurationMin(estimatedHyroxTotalMin)}
                      </Text>
                    </View>
                    <View style={styles.hyroxPaceBox}>
                      <Text style={styles.hyroxPaceLabel}>
                        {latestHalfSim ? 'ÚLTIMO HALF-SIM' : 'RITMO BASE REMO/BIKE'}
                      </Text>
                      <Text style={styles.hyroxPaceValue}>
                        {latestHalfSim
                          ? formatTime(latestHalfSim.durationSec)
                          : `${Math.floor(rowSplitSecPer500 / 60)}:${(rowSplitSecPer500 % 60).toString().padStart(2, '0')} /500m`}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.hyroxFootnote}>
                    {latestHalfSim
                      ? '*Calculado multiplicando tu HYROX Half-Sim por 2,10–2,20 (factor de fatiga en la 2ª mitad).'
                      : '*Calculado para 8x1000m Ergómetros en sustitución de las carreras + 8 estaciones sin impacto.'}
                  </Text>
                </View>
              );
            })()}

            {/* RESUMEN SEMANAL */}
            <View style={styles.kpiRow}>
              <View style={styles.kpiCard}>
                <Activity size={18} color="#38BDF8" />
                <Text style={styles.kpiValue}>{completedList.length}</Text>
                <Text style={styles.kpiLabel}>SESIONES TOTALES</Text>
              </View>
              <View style={styles.kpiCard}>
                <Flame size={18} color="#F59E0B" />
                <Text style={styles.kpiValue}>{formatDurationMin(totalMinutes, true)}</Text>
                <Text style={styles.kpiLabel}>VOLUMEN ACUMULADO</Text>
              </View>
              <View style={styles.kpiCard}>
                <Heart size={18} color="#EF4444" />
                <Text style={styles.kpiValue}>{profile.restingHr} bpm</Text>
                <Text style={styles.kpiLabel}>FC REPOSO BASE</Text>
              </View>
            </View>

            {/* RESUMEN SEMANAL Y MENSUAL (COMPARATIVA + RESUMEN DE LO ENTRENADO) */}
            {(() => {
              const weeklyData = buildWeeklySummaries(completedList, 6);
              const monthlyData = buildMonthlySummaries(completedList, 6);
              const currentWeek = weeklyData[weeklyData.length - 1];
              const prevWeek = weeklyData[weeklyData.length - 2];
              const currentMonth = monthlyData[monthlyData.length - 1];
              const prevMonth = monthlyData[monthlyData.length - 2];

              const activeList = overviewPeriodMode === 'weeks' ? weeklyData : monthlyData;
              const currentPeriod = overviewPeriodMode === 'weeks' ? currentWeek : currentMonth;
              const prevPeriod = overviewPeriodMode === 'weeks' ? prevWeek : prevMonth;
              const narrativeLines = buildTrainingNarrative(currentWeek, prevWeek, currentMonth, prevMonth);

              const minDiff = currentPeriod.totalMin - prevPeriod.totalMin;
              const sesDiff = currentPeriod.sessions - prevPeriod.sessions;

              const openInstagramPreview = (fmt: IgFormat) => {
                const thisWeekWorkouts = completedList.filter((w) => {
                  const parts = (w.scheduledDate || '').split('-').map((n) => parseInt(n, 10));
                  if (parts.length !== 3 || parts.some((n) => isNaN(n))) return false;
                  const d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
                  const mon = getMondayOfWeek(d);
                  const key = `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-${String(mon.getDate()).padStart(2, '0')}`;
                  return key === currentWeek.key;
                });
                const url = generateWeeklyInstagramPng({
                  athleteName: profile.name,
                  weekSummary: currentWeek,
                  prevWeekSummary: prevWeek,
                  weekWorkouts: thisWeekWorkouts,
                  format: fmt,
                });
                if (!url) {
                  showAlert('Disponible en la Web App', 'Abre HyroxLab en Safari/Chrome para generar y descargar la imagen PNG.');
                  return;
                }
                setIgFormat(fmt);
                setIgImageUrl(url);
                setIgModalVisible(true);
              };
              const chartData: ChartDataPoint[] = activeList.map((p) => ({
                label: p.label,
                value: p.totalMin,
                displayValue: formatDurationMin(p.totalMin, true),
              }));

              return (
                <View style={styles.sectionCard}>
                  <View style={styles.sectionTitleRow}>
                    <TrendingUp size={18} color="#10B981" />
                    <Text style={styles.sectionTitle}>ESTADÍSTICAS SEMANALES Y MENSUALES</Text>
                  </View>

                  {/* Selector Semanas / Meses */}
                  <View style={styles.hyroxModeToggleRow}>
                    <TouchableOpacity
                      style={[
                        styles.hyroxModeBtn,
                        overviewPeriodMode === 'weeks' && styles.hyroxModeBtnActive,
                      ]}
                      onPress={() => setOverviewPeriodMode('weeks')}
                    >
                      <Text
                        style={[
                          styles.hyroxModeBtnText,
                          overviewPeriodMode === 'weeks' && styles.hyroxModeBtnTextActive,
                        ]}
                      >
                        📅 Comparar Semanas
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.hyroxModeBtn,
                        overviewPeriodMode === 'months' && styles.hyroxModeBtnActive,
                      ]}
                      onPress={() => setOverviewPeriodMode('months')}
                    >
                      <Text
                        style={[
                          styles.hyroxModeBtnText,
                          overviewPeriodMode === 'months' && styles.hyroxModeBtnTextActive,
                        ]}
                      >
                        🗓️ Comparar Meses
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Resumen narrativo automático */}
                  <View style={styles.analyticsSummaryBox}>
                    <Text style={styles.analyticsSummaryTitle}>📋 RESUMEN DE TU ENTRENAMIENTO</Text>
                    {narrativeLines.map((line, i) => (
                      <Text key={i} style={styles.analyticsSummaryLine}>
                        • {line}
                      </Text>
                    ))}
                    <TouchableOpacity
                      style={styles.igGenerateBtn}
                      onPress={() => openInstagramPreview(igFormat)}
                    >
                      <Camera size={16} color="#0F172A" />
                      <Text style={styles.igGenerateBtnText}>📸 CREAR FOTO PARA INSTAGRAM</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Comparativa Actual vs Anterior */}
                  <View style={styles.hyroxTotalsBox}>
                    <View style={styles.hyroxTotalCol}>
                      <Text style={styles.hyroxTotalLabel}>
                        {overviewPeriodMode === 'weeks' ? 'ESTA SEMANA' : 'ESTE MES'}
                      </Text>
                      <Text style={[styles.hyroxTotalVal, { color: '#38BDF8' }]}>
                        {currentPeriod.sessions} ses. • {formatDurationMin(currentPeriod.totalMin, true)}
                      </Text>
                    </View>
                    <View style={styles.hyroxTotalCol}>
                      <Text style={styles.hyroxTotalLabel}>
                        {overviewPeriodMode === 'weeks' ? 'SEM. PASADA' : 'MES ANTERIOR'}
                      </Text>
                      <Text style={[styles.hyroxTotalVal, { color: '#94A3B8' }]}>
                        {prevPeriod.sessions} ses. • {formatDurationMin(prevPeriod.totalMin, true)}
                      </Text>
                    </View>
                    <View style={styles.hyroxTotalCol}>
                      <Text style={styles.hyroxTotalLabel}>DIFERENCIA</Text>
                      <Text
                        style={[
                          styles.hyroxTotalVal,
                          { color: minDiff >= 0 ? '#10B981' : '#F97316' },
                        ]}
                      >
                        {minDiff >= 0 ? `+${formatDurationMin(minDiff, true)}` : `-${formatDurationMin(Math.abs(minDiff), true)}`} ({sesDiff >= 0 ? `+${sesDiff}` : sesDiff})
                      </Text>
                    </View>
                  </View>

                  {/* Gráfico de volumen por semana o mes */}
                  <ProgressChart
                    title={
                      overviewPeriodMode === 'weeks'
                        ? 'Minutos entrenados por semana (últimas 6)'
                        : 'Minutos entrenados por mes (últimos 6)'
                    }
                    subtitle="Comparativa de volumen semanal / mensual"
                    data={chartData}
                    higherIsBetter={true}
                    accentColor="#10B981"
                  />

                  {/* Qué estás entrenando en el periodo actual */}
                  {currentPeriod.modalities.length > 0 && (
                    <View style={{ marginTop: 12, marginBottom: 10 }}>
                      <Text style={styles.analyticsSubhead}>
                        DISCIPLINAS EN {overviewPeriodMode === 'weeks' ? 'ESTA SEMANA' : 'ESTE MES'}:
                      </Text>
                      <View style={{ gap: 6 }}>
                        {currentPeriod.modalities.map((m) => {
                          const pct =
                            currentPeriod.totalMin > 0
                              ? Math.max(8, Math.round((m.minutes / currentPeriod.totalMin) * 100))
                              : 20;
                          return (
                            <View key={m.modality} style={styles.analyticsModRow}>
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 }}>
                                <Text style={styles.analyticsModName}>
                                  {m.emoji} {m.label}
                                </Text>
                                <Text style={styles.analyticsModMeta}>
                                  {m.count} ses. • {formatDurationMin(m.minutes, true)} ({pct}%)
                                </Text>
                              </View>
                              <View style={styles.hrBarTrack}>
                                <View style={[styles.hrBarFill, { backgroundColor: '#38BDF8', width: `${pct}%` as any }]} />
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  {/* Tabla comparativa de los últimos 6 periodos */}
                  <Text style={[styles.analyticsSubhead, { marginTop: 6 }]}>
                    HISTORIAL COMPARATIVO ({overviewPeriodMode === 'weeks' ? 'SEMANAS' : 'MESES'}):
                  </Text>
                  <View style={{ gap: 5 }}>
                    {activeList
                      .slice()
                      .reverse()
                      .map((p) => {
                        const modSummary =
                          p.modalities.length > 0
                            ? p.modalities.map((m) => `${m.count}× ${m.label}`).join(' • ')
                            : 'Sin sesiones registradas';
                        return (
                          <View key={p.key} style={styles.analyticsPeriodRow}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.analyticsPeriodLabel}>{p.label}</Text>
                              <Text style={styles.analyticsPeriodMods} numberOfLines={1}>
                                {modSummary}
                              </Text>
                            </View>
                            <View style={{ alignItems: 'flex-end' }}>
                              <Text style={styles.analyticsPeriodVal}>
                                {p.sessions} ses. • {formatDurationMin(p.totalMin, true)}
                              </Text>
                              {p.avgRpe !== null && (
                                <Text style={styles.analyticsPeriodRpe}>RPE {p.avgRpe}/10</Text>
                              )}
                            </View>
                          </View>
                        );
                      })}
                  </View>
                </View>
              );
            })()}

            {/* KILÓMETROS REALIZADOS EN BICI, CORRER, NATACIÓN Y REMO (MENSUAL Y ANUAL) */}
            {(() => {
              const { monthly, yearly } = buildDisciplineKmSummaries(completedList, statEntries, 6);
              const list = kmPeriodMode === 'monthly' ? monthly : yearly;
              const current = list[list.length - 1];
              const previous = list[list.length - 2] || {
                key: '',
                label: '',
                bikeKm: 0,
                runningKm: 0,
                swimmingKm: 0,
                rowingKm: 0,
                totalKm: 0,
              };

              const fmtKm = (val: number) => `${val % 1 === 0 ? val : val.toFixed(2).replace(/0$/, '')} km`;
              const fmtDelta = (cur: number, prev: number) => {
                const diff = Math.round((cur - prev) * 100) / 100;
                if (diff === 0) return '=';
                return `${diff > 0 ? '+' : ''}${diff.toFixed(1)} km`;
              };

              const chartPoints: ChartDataPoint[] = list.map((p) => {
                const val =
                  kmChartDiscipline === 'bike'
                    ? p.bikeKm
                    : kmChartDiscipline === 'running'
                    ? p.runningKm
                    : kmChartDiscipline === 'swimming'
                    ? p.swimmingKm
                    : kmChartDiscipline === 'rowing'
                    ? p.rowingKm
                    : p.totalKm;
                return {
                  label: p.label,
                  value: val,
                  displayValue: `${val.toFixed(1)}`,
                };
              });

              const discCards = [
                { key: 'bike' as const, label: '🚴 Bici', cur: current.bikeKm, prev: previous.bikeKm, color: '#F59E0B' },
                { key: 'running' as const, label: '🏃 Correr', cur: current.runningKm, prev: previous.runningKm, color: '#10B981' },
                { key: 'swimming' as const, label: '🏊 Natación', cur: current.swimmingKm, prev: previous.swimmingKm, color: '#38BDF8' },
                { key: 'rowing' as const, label: '🚣 Remo', cur: current.rowingKm, prev: previous.rowingKm, color: '#A78BFA' },
              ];

              return (
                <View style={styles.sectionCard}>
                  <View style={styles.sectionTitleRow}>
                    <TrendingUp size={18} color="#38BDF8" />
                    <Text style={styles.sectionTitle}>KILÓMETROS MENSUALES Y ANUALES</Text>
                  </View>

                  <View style={styles.hyroxModeToggleRow}>
                    <TouchableOpacity
                      style={[styles.hyroxModeBtn, kmPeriodMode === 'monthly' && styles.hyroxModeBtnActive]}
                      onPress={() => setKmPeriodMode('monthly')}
                    >
                      <Text style={[styles.hyroxModeBtnText, kmPeriodMode === 'monthly' && styles.hyroxModeBtnTextActive]}>
                        🗓️ Mensual (6 meses)
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.hyroxModeBtn, kmPeriodMode === 'yearly' && styles.hyroxModeBtnActive]}
                      onPress={() => setKmPeriodMode('yearly')}
                    >
                      <Text style={[styles.hyroxModeBtnText, kmPeriodMode === 'yearly' && styles.hyroxModeBtnTextActive]}>
                        📆 Anual (Por años)
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* 4 tarjetas por disciplina */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                    {discCards.map((dc) => {
                      const diff = dc.cur - dc.prev;
                      return (
                        <View
                          key={dc.key}
                          style={{
                            width: '48%',
                            flexGrow: 1,
                            backgroundColor: '#0F172A',
                            borderRadius: 11,
                            padding: 10,
                            borderWidth: 1,
                            borderColor: '#334155',
                          }}
                        >
                          <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#94A3B8' }}>
                            {dc.label} ({current.label})
                          </Text>
                          <Text style={{ fontSize: 18, fontWeight: '900', color: dc.color, marginVertical: 2 }}>
                            {fmtKm(dc.cur)}
                          </Text>
                          <Text style={{ fontSize: 10.5, fontWeight: '700', color: diff >= 0 ? '#10B981' : '#F97316' }}>
                            vs {previous.label || 'ant.'}: {fmtDelta(dc.cur, dc.prev)}
                          </Text>
                        </View>
                      );
                    })}
                  </View>

                  {/* Selector de disciplina para gráfico comparativo */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                    {[
                      { key: 'total' as const, label: 'Total km' },
                      { key: 'bike' as const, label: '🚴 Bici' },
                      { key: 'running' as const, label: '🏃 Correr' },
                      { key: 'swimming' as const, label: '🏊 Natación' },
                      { key: 'rowing' as const, label: '🚣 Remo' },
                    ].map((opt) => (
                      <TouchableOpacity
                        key={opt.key}
                        style={[styles.presetChip, kmChartDiscipline === opt.key && styles.presetChipActive]}
                        onPress={() => setKmChartDiscipline(opt.key)}
                      >
                        <Text
                          style={[
                            styles.presetChipText,
                            kmChartDiscipline === opt.key && styles.presetChipTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  <ProgressChart
                    title={
                      kmPeriodMode === 'monthly'
                        ? `Kilómetros por mes (${kmChartDiscipline === 'total' ? 'Todas' : discCards.find((d) => d.key === kmChartDiscipline)?.label})`
                        : `Kilómetros por año (${kmChartDiscipline === 'total' ? 'Todas' : discCards.find((d) => d.key === kmChartDiscipline)?.label})`
                    }
                    subtitle="Comparativa de volumen en kilómetros"
                    data={chartPoints}
                    higherIsBetter={true}
                    accentColor="#38BDF8"
                  />

                  {/* Tabla comparativa */}
                  <View style={{ marginTop: 10, gap: 5 }}>
                    <View style={styles.hyroxSummaryHeader}>
                      <Text style={[styles.hyroxColHead, { flex: 1.1 }]}>PERIODO</Text>
                      <Text style={[styles.hyroxColHead, { flex: 0.7, textAlign: 'right' }]}>🚴</Text>
                      <Text style={[styles.hyroxColHead, { flex: 0.7, textAlign: 'right' }]}>🏃</Text>
                      <Text style={[styles.hyroxColHead, { flex: 0.7, textAlign: 'right' }]}>🏊</Text>
                      <Text style={[styles.hyroxColHead, { flex: 0.7, textAlign: 'right' }]}>🚣</Text>
                    </View>
                    {list
                      .slice()
                      .reverse()
                      .map((p) => (
                        <View key={p.key} style={styles.hyroxSummaryRow}>
                          <Text style={[styles.hyroxSummaryName, { flex: 1.1 }]}>{p.label}</Text>
                          <Text style={[styles.hyroxSummaryTime, { color: '#F59E0B' }]}>{p.bikeKm.toFixed(1)}</Text>
                          <Text style={[styles.hyroxSummaryTime, { color: '#10B981' }]}>{p.runningKm.toFixed(1)}</Text>
                          <Text style={[styles.hyroxSummaryTime, { color: '#38BDF8' }]}>{p.swimmingKm.toFixed(1)}</Text>
                          <Text style={[styles.hyroxSummaryTime, { color: '#A78BFA' }]}>{p.rowingKm.toFixed(1)}</Text>
                        </View>
                      ))}
                  </View>
                </View>
              );
            })()}

            {/* GRÁFICO GLOBAL DE VOLUMEN DE SESIONES */}
            {completedList.length > 0 && (() => {
              const totalKcal = completedList.reduce((acc, w) => acc + (w.calories || 0), 0);
              const hrSessions = completedList.filter((w) => w.heartRate?.avgHr);
              const avgHrAll =
                hrSessions.length > 0
                  ? Math.round(hrSessions.reduce((acc, w) => acc + (w.heartRate?.avgHr || 0), 0) / hrSessions.length)
                  : null;
              const maxHrPeak = completedList.reduce(
                (mx, w) => Math.max(mx, w.heartRate?.maxHr || 0),
                0
              );
              const rpeSessions = completedList.filter((w) => w.postRpe);
              const avgRpeAll =
                rpeSessions.length > 0
                  ? Math.round(
                      (rpeSessions.reduce((acc, w) => acc + (w.postRpe || 0), 0) / rpeSessions.length) * 10
                    ) / 10
                  : null;
              const totalDistM = completedList.reduce(
                (acc, w) =>
                  acc +
                  w.blocks.reduce(
                    (ba, b) =>
                      ba +
                      b.sets.reduce((sa, s) => sa + (s.actualDistanceM ?? s.targetDistanceM ?? 0), 0),
                    0
                  ),
                0
              );

              return (
                <View style={styles.sectionCard}>
                  <View style={styles.sectionTitleRow}>
                    <Flame size={18} color="#F59E0B" />
                    <Text style={styles.sectionTitle}>DATOS DE TUS ENTRENAMIENTOS HECHOS</Text>
                  </View>

                  <View style={styles.hyroxTotalsBox}>
                    <View style={styles.hyroxTotalCol}>
                      <Text style={styles.hyroxTotalLabel}>CALORÍAS</Text>
                      <Text style={[styles.hyroxTotalVal, { color: '#F59E0B' }]}>
                        {totalKcal > 0 ? `${totalKcal} kcal` : '—'}
                      </Text>
                    </View>
                    <View style={styles.hyroxTotalCol}>
                      <Text style={styles.hyroxTotalLabel}>FC MEDIA / PICO</Text>
                      <Text style={[styles.hyroxTotalVal, { color: '#EF4444' }]}>
                        {avgHrAll ? `${avgHrAll}` : '—'}
                        {maxHrPeak > 0 ? ` / ${maxHrPeak}` : ''}
                      </Text>
                    </View>
                    <View style={styles.hyroxTotalCol}>
                      <Text style={styles.hyroxTotalLabel}>RPE / DIST.</Text>
                      <Text style={[styles.hyroxTotalVal, { color: '#38BDF8' }]}>
                        {avgRpeAll !== null ? `${avgRpeAll}/10` : '—'}
                        {totalDistM > 0 ? ` • ${(totalDistM / 1000).toFixed(1)}k` : ''}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.analyticsSubhead}>ÚLTIMOS ENTRENAMIENTOS REGISTRADOS:</Text>
                  <View style={{ gap: 6 }}>
                    {completedList.slice(0, 6).map((w) => {
                      const metrics: string[] = [];
                      if (w.calories) metrics.push(`${w.calories} kcal`);
                      if (w.heartRate?.avgHr) metrics.push(`FC ${w.heartRate.avgHr}${w.heartRate.maxHr ? `/${w.heartRate.maxHr}` : ''}`);
                      if (w.postRpe) metrics.push(`RPE ${w.postRpe}/10`);
                      return (
                        <View key={w.id} style={styles.analyticsPeriodRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.analyticsPeriodLabel} numberOfLines={1}>
                              {w.title}
                            </Text>
                            <Text style={styles.analyticsPeriodMods} numberOfLines={1}>
                              {w.scheduledDate}
                              {metrics.length > 0 ? ` • ${metrics.join(' • ')}` : ''}
                            </Text>
                          </View>
                          <Text style={styles.analyticsPeriodVal}>
                            {formatDurationMin(w.durationMin, true)}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              );
            })()}

            {/* KILÓMETROS REALIZADOS EN BICI, CORRER, NATACIÓN Y REMO (MENSUAL Y ANUAL) */}
            {(() => {
              const { monthly, yearly } = buildDisciplineKmSummaries(completedList, statEntries, 6);
              const list = kmPeriodMode === 'monthly' ? monthly : yearly;
              const current = list[list.length - 1];
              const previous = list[list.length - 2] || {
                key: '',
                label: '',
                bikeKm: 0,
                runningKm: 0,
                swimmingKm: 0,
                rowingKm: 0,
                totalKm: 0,
              };

              const fmtKm = (val: number) => `${val % 1 === 0 ? val : val.toFixed(2).replace(/0$/, '')} km`;
              const fmtDelta = (cur: number, prev: number) => {
                const diff = Math.round((cur - prev) * 100) / 100;
                if (diff === 0) return '=';
                return `${diff > 0 ? '+' : ''}${diff.toFixed(1)} km`;
              };

              const chartPoints: ChartDataPoint[] = list.map((p) => {
                const val =
                  kmChartDiscipline === 'bike'
                    ? p.bikeKm
                    : kmChartDiscipline === 'running'
                    ? p.runningKm
                    : kmChartDiscipline === 'swimming'
                    ? p.swimmingKm
                    : kmChartDiscipline === 'rowing'
                    ? p.rowingKm
                    : p.totalKm;
                return {
                  label: p.label,
                  value: val,
                  displayValue: `${val.toFixed(1)}`,
                };
              });

              const discCards = [
                { key: 'bike' as const, label: '🚴 Bici', cur: current.bikeKm, prev: previous.bikeKm, color: '#F59E0B' },
                { key: 'running' as const, label: '🏃 Correr', cur: current.runningKm, prev: previous.runningKm, color: '#10B981' },
                { key: 'swimming' as const, label: '🏊 Natación', cur: current.swimmingKm, prev: previous.swimmingKm, color: '#38BDF8' },
                { key: 'rowing' as const, label: '🚣 Remo', cur: current.rowingKm, prev: previous.rowingKm, color: '#A78BFA' },
              ];

              return (
                <View style={styles.sectionCard}>
                  <View style={styles.sectionTitleRow}>
                    <TrendingUp size={18} color="#38BDF8" />
                    <Text style={styles.sectionTitle}>KILÓMETROS MENSUALES Y ANUALES</Text>
                  </View>

                  <View style={styles.hyroxModeToggleRow}>
                    <TouchableOpacity
                      style={[styles.hyroxModeBtn, kmPeriodMode === 'monthly' && styles.hyroxModeBtnActive]}
                      onPress={() => setKmPeriodMode('monthly')}
                    >
                      <Text style={[styles.hyroxModeBtnText, kmPeriodMode === 'monthly' && styles.hyroxModeBtnTextActive]}>
                        🗓️ Mensual (6 meses)
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.hyroxModeBtn, kmPeriodMode === 'yearly' && styles.hyroxModeBtnActive]}
                      onPress={() => setKmPeriodMode('yearly')}
                    >
                      <Text style={[styles.hyroxModeBtnText, kmPeriodMode === 'yearly' && styles.hyroxModeBtnTextActive]}>
                        📆 Anual (Por años)
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* 4 tarjetas por disciplina */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                    {discCards.map((dc) => {
                      const diff = dc.cur - dc.prev;
                      return (
                        <View
                          key={dc.key}
                          style={{
                            width: '48%',
                            flexGrow: 1,
                            backgroundColor: '#0F172A',
                            borderRadius: 11,
                            padding: 10,
                            borderWidth: 1,
                            borderColor: '#334155',
                          }}
                        >
                          <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#94A3B8' }}>
                            {dc.label} ({current.label})
                          </Text>
                          <Text style={{ fontSize: 18, fontWeight: '900', color: dc.color, marginVertical: 2 }}>
                            {fmtKm(dc.cur)}
                          </Text>
                          <Text style={{ fontSize: 10.5, fontWeight: '700', color: diff >= 0 ? '#10B981' : '#F97316' }}>
                            vs {previous.label || 'ant.'}: {fmtDelta(dc.cur, dc.prev)}
                          </Text>
                        </View>
                      );
                    })}
                  </View>

                  {/* Selector de disciplina para gráfico comparativo */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                    {[
                      { key: 'total' as const, label: 'Total km' },
                      { key: 'bike' as const, label: '🚴 Bici' },
                      { key: 'running' as const, label: '🏃 Correr' },
                      { key: 'swimming' as const, label: '🏊 Natación' },
                      { key: 'rowing' as const, label: '🚣 Remo' },
                    ].map((opt) => (
                      <TouchableOpacity
                        key={opt.key}
                        style={[styles.presetChip, kmChartDiscipline === opt.key && styles.presetChipActive]}
                        onPress={() => setKmChartDiscipline(opt.key)}
                      >
                        <Text
                          style={[
                            styles.presetChipText,
                            kmChartDiscipline === opt.key && styles.presetChipTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  <ProgressChart
                    title={
                      kmPeriodMode === 'monthly'
                        ? `Kilómetros por mes (${kmChartDiscipline === 'total' ? 'Todas' : discCards.find((d) => d.key === kmChartDiscipline)?.label})`
                        : `Kilómetros por año (${kmChartDiscipline === 'total' ? 'Todas' : discCards.find((d) => d.key === kmChartDiscipline)?.label})`
                    }
                    subtitle="Comparativa de volumen en kilómetros"
                    data={chartPoints}
                    higherIsBetter={true}
                    accentColor="#38BDF8"
                  />

                  {/* Tabla comparativa */}
                  <View style={{ marginTop: 10, gap: 5 }}>
                    <View style={styles.hyroxSummaryHeader}>
                      <Text style={[styles.hyroxColHead, { flex: 1.1 }]}>PERIODO</Text>
                      <Text style={[styles.hyroxColHead, { flex: 0.7, textAlign: 'right' }]}>🚴</Text>
                      <Text style={[styles.hyroxColHead, { flex: 0.7, textAlign: 'right' }]}>🏃</Text>
                      <Text style={[styles.hyroxColHead, { flex: 0.7, textAlign: 'right' }]}>🏊</Text>
                      <Text style={[styles.hyroxColHead, { flex: 0.7, textAlign: 'right' }]}>🚣</Text>
                    </View>
                    {list
                      .slice()
                      .reverse()
                      .map((p) => (
                        <View key={p.key} style={styles.hyroxSummaryRow}>
                          <Text style={[styles.hyroxSummaryName, { flex: 1.1 }]}>{p.label}</Text>
                          <Text style={[styles.hyroxSummaryTime, { color: '#F59E0B' }]}>{p.bikeKm.toFixed(1)}</Text>
                          <Text style={[styles.hyroxSummaryTime, { color: '#10B981' }]}>{p.runningKm.toFixed(1)}</Text>
                          <Text style={[styles.hyroxSummaryTime, { color: '#38BDF8' }]}>{p.swimmingKm.toFixed(1)}</Text>
                          <Text style={[styles.hyroxSummaryTime, { color: '#A78BFA' }]}>{p.rowingKm.toFixed(1)}</Text>
                        </View>
                      ))}
                  </View>
                </View>
              );
            })()}

            {/* GRÁFICO GLOBAL DE VOLUMEN DE SESIONES */}
            {completedList.length > 0 && (
              <View style={styles.sectionCard}>
                <View style={styles.sectionTitleRow}>
                  <TrendingUp size={18} color="#38BDF8" />
                  <Text style={styles.sectionTitle}>PROGRESIÓN DE VOLUMEN (SESIONES)</Text>
                </View>
                <ProgressChart
                  title="Duración por Entrenamiento"
                  subtitle="Minutos completados en tus últimas sesiones"
                  data={completedList
                    .slice()
                    .reverse()
                    .slice(-6)
                    .map((w) => ({
                      label: formatShortDate(w.scheduledDate),
                      value: w.durationMin || 0,
                      displayValue: formatDurationMin(w.durationMin || 0, true),
                    }))}
                  higherIsBetter={true}
                  accentColor="#38BDF8"
                />
              </View>
            )}

            {/* EVOLUCIÓN DE POTENCIA ABSOLUTA (W) */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionTitleRow}>
                <Zap size={18} color="#10B981" />
                <Text style={styles.sectionTitle}>POTENCIA ABSOLUTA (TESTS FTP)</Text>
              </View>
              <View style={styles.powerGrid}>
                <View style={styles.powerItem}>
                  <Text style={styles.powerLabel}>FTP BICI (20 min)</Text>
                  <Text style={styles.powerWatts}>{profile.bikeFtpWatts} W</Text>
                  <Text style={[styles.powerZ2, { color: '#38BDF8', fontWeight: '800', marginBottom: 2 }]}>
                    ~{wattsToBikeKmh(profile.bikeFtpWatts)} km/h
                  </Text>
                  <Text style={styles.powerZ2}>
                    Z2: {Math.round(profile.bikeFtpWatts * 0.65)} W ({wattsToBikeKmh(Math.round(profile.bikeFtpWatts * 0.65))} km/h)
                  </Text>
                </View>
                <View style={styles.powerItem}>
                  <Text style={styles.powerLabel}>RITMO REMO (5 min / 2k)</Text>
                  <Text style={[styles.powerWatts, { color: '#F59E0B' }]}>
                    {formatPace500m(wattsToRow500mSec(profile.rowFtpWatts))}
                  </Text>
                  <Text style={[styles.powerZ2, { color: '#10B981', fontWeight: '800', marginBottom: 2 }]}>
                    {profile.rowFtpWatts} W medios
                  </Text>
                  <Text style={styles.powerZ2}>
                    Z2: {formatPace500m(wattsToRow500mSec(Math.round(profile.rowFtpWatts * 0.68)))} ({Math.round(profile.rowFtpWatts * 0.68)} W)
                  </Text>
                </View>
              </View>
            </View>

            {/* FC MÁXIMA POR EDAD Y ZONAS DE FRECUENCIA CARDÍACA (Z1-Z5) */}
            {(() => {
              const parsedAge = parseInt(ageInput, 10);
              const hasValidAge = !isNaN(parsedAge) && parsedAge >= 12 && parsedAge <= 100;
              const parsedRest = parseInt(restingHrInput, 10);
              const restHr = !isNaN(parsedRest) && parsedRest >= 30 && parsedRest <= 120 ? parsedRest : profile.restingHr || 58;

              const computedMaxHr = hasValidAge
                ? hrFormula === 'tanaka'
                  ? Math.round(208 - 0.7 * parsedAge)
                  : 220 - parsedAge
                : profile.maxHr || 185;

              const hrReserve = Math.max(40, computedMaxHr - restHr);
              const calcBpm = (pct: number) =>
                hrZoneMethod === 'karvonen'
                  ? Math.round(restHr + hrReserve * pct)
                  : Math.round(computedMaxHr * pct);

              const zones = [
                { zone: 'Z1', name: 'Recuperación', range: '50–60%', min: calcBpm(0.5), max: calcBpm(0.6), color: '#94A3B8', widthPct: '25%' },
                { zone: 'Z2', name: 'Aeróbico Base', range: '60–70%', min: calcBpm(0.6), max: calcBpm(0.7), color: '#38BDF8', widthPct: '45%' },
                { zone: 'Z3', name: 'Tempo / Ritmo', range: '70–80%', min: calcBpm(0.7), max: calcBpm(0.8), color: '#10B981', widthPct: '65%' },
                { zone: 'Z4', name: 'Umbral', range: '80–90%', min: calcBpm(0.8), max: calcBpm(0.9), color: '#F59E0B', widthPct: '82%' },
                { zone: 'Z5', name: 'VO2 Máx', range: '90–100%', min: calcBpm(0.9), max: computedMaxHr, color: '#EF4444', widthPct: '100%' },
              ];

              const handleSaveHrProfile = async () => {
                const updates: Partial<typeof profile> = {
                  restingHr: restHr,
                  maxHr: computedMaxHr,
                };
                if (hasValidAge) updates.age = parsedAge;
                await updateProfile(updates);
                showAlert(
                  '✅ Zonas de FC Guardadas',
                  `FC Máx: ${computedMaxHr} bpm • FC Reposo: ${restHr} bpm${hasValidAge ? ` • Edad: ${parsedAge} años` : ''}. Sincronizado con tu perfil y el entrenador IA.`
                );
              };

              return (
                <View style={styles.sectionCard}>
                  <View style={styles.sectionTitleRow}>
                    <Heart size={18} color="#EF4444" />
                    <Text style={styles.sectionTitle}>FC MÁXIMA (POR EDAD) Y ZONAS DE FC</Text>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>EDAD (AÑOS)</Text>
                      <TextInput
                        style={styles.numInput}
                        value={ageInput}
                        onChangeText={(t) => setAgeInput(t.replace(/[^0-9]/g, ''))}
                        keyboardType="numeric"
                        placeholder="Ej: 35"
                        placeholderTextColor="#64748B"
                        maxLength={3}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>FC REPOSO (BPM)</Text>
                      <TextInput
                        style={styles.numInput}
                        value={restingHrInput}
                        onChangeText={(t) => setRestingHrInput(t.replace(/[^0-9]/g, ''))}
                        keyboardType="numeric"
                        placeholder="Ej: 56"
                        placeholderTextColor="#64748B"
                        maxLength={3}
                      />
                    </View>
                  </View>

                  {/* Selector de fórmula de FC Máxima */}
                  <View style={styles.hyroxModeToggleRow}>
                    <TouchableOpacity
                      style={[styles.hrPillBtn, hrFormula === 'tanaka' && styles.hrPillBtnActive]}
                      onPress={() => setHrFormula('tanaka')}
                    >
                      <Text style={[styles.hrPillText, hrFormula === 'tanaka' && styles.hrPillTextActive]}>
                        Tanaka: 208 − 0.7 × edad
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.hrPillBtn, hrFormula === 'fox' && styles.hrPillBtnActive]}
                      onPress={() => setHrFormula('fox')}
                    >
                      <Text style={[styles.hrPillText, hrFormula === 'fox' && styles.hrPillTextActive]}>
                        Clásica: 220 − edad
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Resultado de la fórmula */}
                  <View style={styles.hrResultBox}>
                    <View>
                      <Text style={styles.hrResultLabel}>FC MÁXIMA {hasValidAge ? 'ESTIMADA' : 'DE TU PERFIL'}</Text>
                      <Text style={styles.hrFormulaText}>
                        {hasValidAge
                          ? hrFormula === 'tanaka'
                            ? `208 − (0.7 × ${parsedAge}) = ${computedMaxHr} bpm`
                            : `220 − ${parsedAge} = ${computedMaxHr} bpm`
                          : 'Introduce tu edad arriba para calcularla'}
                      </Text>
                    </View>
                    <Text style={styles.hrResultValue}>{computedMaxHr} bpm</Text>
                  </View>

                  {/* Método de cálculo de zonas */}
                  <View style={[styles.hyroxModeToggleRow, { marginTop: 4, marginBottom: 10 }]}>
                    <TouchableOpacity
                      style={[styles.hrPillBtn, hrZoneMethod === 'karvonen' && styles.hrPillBtnActiveBlue]}
                      onPress={() => setHrZoneMethod('karvonen')}
                    >
                      <Text style={[styles.hrPillText, hrZoneMethod === 'karvonen' && styles.hrPillTextActiveBlue]}>
                        Karvonen (FC Reposo)
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.hrPillBtn, hrZoneMethod === 'percent' && styles.hrPillBtnActiveBlue]}
                      onPress={() => setHrZoneMethod('percent')}
                    >
                      <Text style={[styles.hrPillText, hrZoneMethod === 'percent' && styles.hrPillTextActiveBlue]}>
                        % de FC Máxima
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Lista Z1 - Z5 */}
                  <View style={{ gap: 7, marginBottom: 12 }}>
                    {zones.map((z) => (
                      <View key={z.zone} style={styles.hrZoneRow}>
                        <View style={[styles.hrZoneBadge, { backgroundColor: z.color }]}>
                          <Text style={styles.hrZoneBadgeText}>{z.zone}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                            <Text style={styles.hrZoneName}>
                              {z.name} <Text style={styles.hrZonePct}>({z.range})</Text>
                            </Text>
                            <Text style={[styles.hrZoneBpm, { color: z.color }]}>
                              {z.min} – {z.max} bpm
                            </Text>
                          </View>
                          <View style={styles.hrBarTrack}>
                            <View style={[styles.hrBarFill, { backgroundColor: z.color, width: z.widthPct as any }]} />
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>

                  <Text style={styles.hrFootnote}>
                    {hrZoneMethod === 'karvonen'
                      ? `Fórmula Karvonen: FC Reposo (${restHr}) + % × (${computedMaxHr} − ${restHr})`
                      : `Fórmula directa: % × FC Máxima (${computedMaxHr} bpm)`}
                  </Text>

                  <TouchableOpacity style={[styles.addStatButton, { marginTop: 10 }]} onPress={handleSaveHrProfile}>
                    <Heart size={16} color="#0F172A" />
                    <Text style={styles.addStatButtonText}>GUARDAR EDAD Y FC EN MI PERFIL</Text>
                  </TouchableOpacity>
                </View>
              );
            })()}

            {/* ENTRENOS MARCADOS CON ESTRELLA PARA RÉCORDS Y ESTADÍSTICAS */}
            {(() => {
              const starredWorkouts = completedList.filter((w) => w.isStarred);
              if (starredWorkouts.length === 0) return null;

              // Agrupar por título para mostrar rendimiento (veces hecho, último y mejor)
              const byTitle: Record<string, Workout[]> = {};
              for (const w of starredWorkouts) {
                if (!byTitle[w.title]) byTitle[w.title] = [];
                byTitle[w.title].push(w);
              }
              const groups = Object.values(byTitle);

              const handleRepeatFavorite = async (w: Workout) => {
                const repeated: Workout = {
                  ...w,
                  id: 'fav_rep_' + Date.now(),
                  status: 'in_progress',
                  isStarred: true,
                  scheduledDate: new Date().toISOString().split('T')[0],
                  completedAt: undefined,
                  blocks: w.blocks.map((b, bIdx) => ({
                    ...b,
                    id: `frb_${Date.now()}_${bIdx}`,
                    sets: b.sets.map((s, sIdx) => ({
                      ...s,
                      id: `frs_${Date.now()}_${bIdx}_${sIdx}`,
                      completed: false,
                    })),
                  })),
                };
                await setActiveWorkout(repeated);
                if (onStartWorkout) onStartWorkout(repeated);
              };

              return (
                <View style={styles.sectionCard}>
                  <View style={styles.sectionTitleRow}>
                    <Award size={18} color="#F59E0B" />
                    <Text style={styles.sectionTitle}>
                      ⭐ ENTRENOS FAVORITOS (REPETIR Y COMPARAR)
                    </Text>
                  </View>
                  <View style={{ gap: 8 }}>
                    {groups.slice(0, 8).map((attempts) => {
                      const latest = attempts[0];
                      const allSec = attempts
                        .map((a) => a.actualDurationSec || (a.durationMin ? a.durationMin * 60 : 0))
                        .filter((v) => v > 0);
                      const bestSec = allSec.length > 0 ? Math.min(...allSec) : 0;
                      const latestSec = latest.actualDurationSec || (latest.durationMin ? latest.durationMin * 60 : 0);
                      const prevSec = allSec.length >= 2 ? allSec[1] : 0;
                      const diffSec = prevSec > 0 && latestSec > 0 ? latestSec - prevSec : 0;

                      return (
                        <View key={latest.id} style={styles.analyticsPeriodRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.analyticsPeriodLabel} numberOfLines={1}>
                              ⭐ {latest.title}
                            </Text>
                            <Text style={styles.analyticsPeriodMods}>
                              {attempts.length} {attempts.length === 1 ? 'vez' : 'veces'} • Último: {formatDurationMin(latest.durationMin, true)}
                              {bestSec > 0 && attempts.length > 1 ? ` • Mejor: ${formatTime(bestSec)}` : ''}
                              {diffSec !== 0 ? ` (${diffSec < 0 ? '-' : '+'}${formatTime(Math.abs(diffSec))})` : ''}
                            </Text>
                          </View>
                          <TouchableOpacity
                            style={{
                              backgroundColor: '#10B981',
                              paddingHorizontal: 10,
                              paddingVertical: 7,
                              borderRadius: 8,
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                            }}
                            onPress={() => handleRepeatFavorite(latest)}
                          >
                            <Play size={12} color="#0F172A" fill="#0F172A" />
                            <Text style={{ color: '#0F172A', fontSize: 11, fontWeight: '900' }}>
                              HACER DE NUEVO
                            </Text>
                          </TouchableOpacity>
                        </View>
                      );
                    })}
                  </View>
                </View>
              );
            })()}

            {/* RÉCORDS PERSONALES (PR) AUTOMÁTICOS */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionTitleRow}>
                <Award size={18} color="#F59E0B" />
                <Text style={styles.sectionTitle}>RÉCORDS PERSONALES (PRs)</Text>
              </View>

              <View style={styles.recordsList}>
                {records.map((r) => (
                  <View key={r.id} style={styles.recordRow}>
                    <View style={styles.recordLeft}>
                      <Text style={styles.recordExercise}>{r.exerciseName}</Text>
                      <Text style={styles.recordDate}>
                        {r.date} • {r.workoutTitle || 'Sesión grabada'}
                      </Text>
                    </View>
                    <View style={styles.recordRight}>
                      <Text style={styles.recordValue}>
                        {r.recordValue} {r.unit}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </>
        ) : (
          renderCategoryContent(activeTab)
        )}
      </ScrollView>

      {/* MODAL DE VISTA PREVIA DE FOTO PARA INSTAGRAM */}
      <Modal visible={igModalVisible} transparent animationType="fade">
        <View style={styles.igModalOverlay}>
          <View style={styles.igModalCard}>
            <View style={styles.igModalHeader}>
              <Text style={styles.igModalTitle}>📸 RESUMEN PARA INSTAGRAM</Text>
              <TouchableOpacity onPress={() => setIgModalVisible(false)} style={{ padding: 4 }}>
                <X size={20} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <View style={[styles.hyroxModeToggleRow, { marginBottom: 10 }]}>
              <TouchableOpacity
                style={[styles.hyroxModeBtn, igFormat === 'story' && styles.hyroxModeBtnActive]}
                onPress={() => {
                  const weeks = buildWeeklySummaries(completedList, 2);
                  const curW = weeks[weeks.length - 1];
                  const prvW = weeks[weeks.length - 2];
                  const thisWeekWorkouts = completedList.filter((w) => {
                    const parts = (w.scheduledDate || '').split('-').map((n) => parseInt(n, 10));
                    if (parts.length !== 3 || parts.some((n) => isNaN(n))) return false;
                    const d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
                    const mon = getMondayOfWeek(d);
                    const key = `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-${String(mon.getDate()).padStart(2, '0')}`;
                    return key === curW.key;
                  });
                  setIgFormat('story');
                  setIgImageUrl(
                    generateWeeklyInstagramPng({
                      athleteName: profile.name,
                      weekSummary: curW,
                      prevWeekSummary: prvW,
                      weekWorkouts: thisWeekWorkouts,
                      format: 'story',
                    })
                  );
                }}
              >
                <Text style={[styles.hyroxModeBtnText, igFormat === 'story' && styles.hyroxModeBtnTextActive]}>
                  Story (9:16)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.hyroxModeBtn, igFormat === 'post' && styles.hyroxModeBtnActive]}
                onPress={() => {
                  const weeks = buildWeeklySummaries(completedList, 2);
                  const curW = weeks[weeks.length - 1];
                  const prvW = weeks[weeks.length - 2];
                  const thisWeekWorkouts = completedList.filter((w) => {
                    const parts = (w.scheduledDate || '').split('-').map((n) => parseInt(n, 10));
                    if (parts.length !== 3 || parts.some((n) => isNaN(n))) return false;
                    const d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
                    const mon = getMondayOfWeek(d);
                    const key = `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-${String(mon.getDate()).padStart(2, '0')}`;
                    return key === curW.key;
                  });
                  setIgFormat('post');
                  setIgImageUrl(
                    generateWeeklyInstagramPng({
                      athleteName: profile.name,
                      weekSummary: curW,
                      prevWeekSummary: prvW,
                      weekWorkouts: thisWeekWorkouts,
                      format: 'post',
                    })
                  );
                }}
              >
                <Text style={[styles.hyroxModeBtnText, igFormat === 'post' && styles.hyroxModeBtnTextActive]}>
                  Post (4:5)
                </Text>
              </TouchableOpacity>
            </View>

            {igImageUrl && (
              <View style={styles.igPreviewBox}>
                <Image
                  source={{ uri: igImageUrl }}
                  style={{
                    width: '100%',
                    height: igFormat === 'story' ? 360 : 300,
                    resizeMode: 'contain',
                    borderRadius: 12,
                  }}
                />
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.addStatButton, { flex: 1.4, backgroundColor: '#F59E0B' }]}
                onPress={async () => {
                  if (!igImageUrl) return;
                  try {
                    const res = await shareOrDownloadPng(igImageUrl, `hyroxlab-semana-${igFormat}.png`);
                    if (res === 'downloaded') {
                      showAlert('✅ Imagen descargada', 'Ya puedes subirla directamente a tus Stories o Post de Instagram.');
                    }
                  } catch {
                    showAlert('Listo', 'Usa "Descargar PNG" o mantén pulsada la imagen para guardarla en Fotos.');
                  }
                }}
              >
                <Share2 size={16} color="#0F172A" />
                <Text style={styles.addStatButtonText}>SUBIR / GUARDAR</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.addStatButton, { flex: 1, backgroundColor: '#38BDF8' }]}
                onPress={() => {
                  if (!igImageUrl || typeof document === 'undefined') return;
                  const a = document.createElement('a');
                  a.href = igImageUrl;
                  a.download = `hyroxlab-semana-${igFormat}.png`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                }}
              >
                <Download size={16} color="#0F172A" />
                <Text style={styles.addStatButtonText}>PNG</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  header: {
    padding: 16,
    paddingTop: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#F8FAFC',
  },
  headerSubtitle: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 2,
  },
  tabsWrapper: {
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
    backgroundColor: '#0F172A',
  },
  tabsScroll: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#334155',
    gap: 6,
  },
  tabPillActive: {
    backgroundColor: '#F59E0B',
    borderColor: '#F59E0B',
  },
  tabEmoji: {
    fontSize: 14,
  },
  tabPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#94A3B8',
  },
  tabPillTextActive: {
    color: '#0F172A',
    fontWeight: '900',
  },
  scrollContent: {
    padding: 16,
    gap: 16,
    paddingBottom: 40,
  },
  categoryContainer: {
    gap: 16,
  },
  formTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#F59E0B',
    marginBottom: 10,
    letterSpacing: 0.4,
  },
  presetsLabel: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '700',
    marginBottom: 6,
  },
  presetsScroll: {
    marginBottom: 12,
  },
  presetChip: {
    backgroundColor: '#0F172A',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    marginRight: 8,
  },
  presetChipActive: {
    borderColor: '#F59E0B',
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
  },
  presetChipText: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '700',
  },
  presetChipTextActive: {
    color: '#F59E0B',
  },
  inputRowFull: {
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94A3B8',
    marginBottom: 5,
  },
  textInput: {
    backgroundColor: '#0F172A',
    color: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    fontSize: 14,
    fontWeight: '600',
  },
  numericFieldsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  fieldBox: {
    flex: 1,
    minWidth: 90,
  },
  fieldBoxWide: {
    flex: 1.4,
    minWidth: 135,
  },
  numInput: {
    backgroundColor: '#0F172A',
    color: '#F59E0B',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    fontSize: 15,
    fontWeight: '900',
    textAlign: 'center',
  },
  timeInputsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timeNumInput: {
    flex: 1,
    backgroundColor: '#0F172A',
    color: '#38BDF8',
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    fontSize: 15,
    fontWeight: '900',
    textAlign: 'center',
  },
  timeColon: {
    color: '#94A3B8',
    fontSize: 16,
    fontWeight: '900',
  },
  addStatButton: {
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 12,
    gap: 8,
    marginTop: 4,
  },
  addStatButtonText: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '900',
  },
  emptyCatText: {
    color: '#64748B',
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 20,
  },
  entryCard: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  entryMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  entryTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#F8FAFC',
  },
  entryDate: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  entryNotes: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 4,
    fontStyle: 'italic',
  },
  entryMetricsCol: {
    alignItems: 'flex-end',
    gap: 3,
  },
  entryHighlight: {
    fontSize: 15,
    fontWeight: '900',
    color: '#F59E0B',
  },
  timeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  entryTime: {
    fontSize: 14,
    fontWeight: '900',
    color: '#38BDF8',
  },
  entrySubMetric: {
    fontSize: 12,
    fontWeight: '700',
    color: '#10B981',
  },
  entryPace: {
    fontSize: 11,
    fontWeight: '700',
    color: '#CBD5E1',
  },
  entry1RM: {
    fontSize: 11,
    fontWeight: '800',
    color: '#10B981',
  },
  deleteBtn: {
    padding: 8,
  },
  hyroxCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
  },
  hyroxTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  hyroxCardBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: '#F59E0B',
    letterSpacing: 0.5,
  },
  hyroxTimeText: {
    fontSize: 34,
    fontWeight: '900',
    color: '#F8FAFC',
    marginTop: 2,
  },
  hyroxPaceBox: {
    backgroundColor: '#0F172A',
    padding: 10,
    borderRadius: 10,
    alignItems: 'flex-end',
  },
  hyroxPaceLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
  },
  hyroxPaceValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#38BDF8',
    marginTop: 2,
  },
  hyroxFootnote: {
    fontSize: 11,
    color: '#64748B',
    fontStyle: 'italic',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: '900',
    color: '#F8FAFC',
    marginTop: 6,
  },
  kpiLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748B',
    marginTop: 2,
    textAlign: 'center',
  },
  sectionCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#F8FAFC',
    letterSpacing: 0.5,
  },
  powerGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  powerItem: {
    flex: 1,
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 12,
  },
  powerLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
  },
  powerWatts: {
    fontSize: 24,
    fontWeight: '900',
    color: '#10B981',
    marginVertical: 4,
  },
  powerZ2: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  recordsList: {
    gap: 10,
  },
  recordRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    padding: 12,
    borderRadius: 10,
  },
  recordLeft: {
    flex: 1,
  },
  recordExercise: {
    fontSize: 14,
    fontWeight: '800',
    color: '#F8FAFC',
  },
  recordDate: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  recordRight: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  recordValue: {
    fontSize: 14,
    fontWeight: '900',
    color: '#F59E0B',
  },
  hyroxModeToggleRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  hyroxModeBtn: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#1E293B',
    borderWidth: 1.5,
    borderColor: '#334155',
    alignItems: 'center',
  },
  hyroxModeBtnActive: {
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
    borderColor: '#F59E0B',
  },
  hyroxModeBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
    textAlign: 'center',
  },
  hyroxModeBtnTextActive: {
    color: '#F59E0B',
    fontWeight: '900',
  },
  hyroxSplitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0F172A',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 6,
    borderLeftWidth: 3,
    borderLeftColor: '#10B981',
  },
  hyroxSplitRowRun: {
    borderLeftColor: '#38BDF8',
    backgroundColor: '#131E32',
  },
  hyroxSplitRowRox: {
    borderLeftColor: '#64748B',
    marginTop: 6,
  },
  hyroxSplitLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#F1F5F9',
    marginRight: 8,
  },
  hyroxSplitTimeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  hyroxSplitInput: {
    width: 48,
    backgroundColor: '#1E293B',
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '800',
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: 8,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  hyroxAltInput: {
    marginTop: 6,
    backgroundColor: '#1E293B',
    color: '#CBD5E1',
    fontSize: 12,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#293548',
  },
  hyroxTotalsBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  hyroxTotalCol: {
    flex: 1,
    alignItems: 'center',
  },
  hyroxTotalLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    marginBottom: 3,
  },
  hyroxTotalVal: {
    fontSize: 16,
    fontWeight: '900',
  },
  hyroxSummaryHeader: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
    marginBottom: 6,
  },
  hyroxColHead: {
    fontSize: 10,
    fontWeight: '900',
    color: '#64748B',
  },
  hyroxSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#0F172A',
    marginBottom: 5,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  hyroxSummaryRowTotal: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  hyroxSummaryRowSelected: {
    borderColor: '#38BDF8',
  },
  hyroxSummaryName: {
    flex: 1.7,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#E2E8F0',
    paddingRight: 6,
  },
  hyroxSummaryTime: {
    flex: 0.7,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#CBD5E1',
    textAlign: 'right',
  },
  hyroxSummaryDiff: {
    flex: 0.7,
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'right',
  },
  hrPillBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 9,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  hrPillBtnActive: {
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderColor: '#EF4444',
  },
  hrPillBtnActiveBlue: {
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
    borderColor: '#38BDF8',
  },
  hrPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
    textAlign: 'center',
  },
  hrPillTextActive: {
    color: '#FCA5A5',
    fontWeight: '900',
  },
  hrPillTextActiveBlue: {
    color: '#7DD3FC',
    fontWeight: '900',
  },
  hrResultBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  hrResultLabel: {
    fontSize: 10,
    fontWeight: '900',
    color: '#94A3B8',
    marginBottom: 2,
  },
  hrFormulaText: {
    fontSize: 12,
    color: '#CBD5E1',
    fontWeight: '600',
  },
  hrResultValue: {
    fontSize: 22,
    fontWeight: '900',
    color: '#EF4444',
  },
  hrZoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    borderRadius: 10,
    padding: 9,
    gap: 10,
  },
  hrZoneBadge: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hrZoneBadgeText: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '900',
  },
  hrZoneName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#F1F5F9',
  },
  hrZonePct: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  hrZoneBpm: {
    fontSize: 13,
    fontWeight: '900',
  },
  hrBarTrack: {
    height: 5,
    borderRadius: 4,
    backgroundColor: '#1E293B',
    overflow: 'hidden',
  },
  hrBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  hrFootnote: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
  },
  analyticsSummaryBox: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 12,
    borderLeftWidth: 3,
    borderLeftColor: '#10B981',
    marginBottom: 4,
    gap: 4,
  },
  analyticsSummaryTitle: {
    fontSize: 11,
    fontWeight: '900',
    color: '#10B981',
    marginBottom: 2,
  },
  analyticsSummaryLine: {
    fontSize: 12.5,
    color: '#E2E8F0',
    lineHeight: 18,
  },
  analyticsSubhead: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#94A3B8',
    marginBottom: 7,
  },
  analyticsModRow: {
    backgroundColor: '#0F172A',
    borderRadius: 9,
    padding: 8,
  },
  analyticsModName: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#F1F5F9',
  },
  analyticsModMeta: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#38BDF8',
  },
  analyticsPeriodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0F172A',
    borderRadius: 9,
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 8,
  },
  analyticsPeriodLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#F8FAFC',
  },
  analyticsPeriodMods: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 1,
  },
  analyticsPeriodVal: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#10B981',
  },
  analyticsPeriodRpe: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#F59E0B',
  },
  igGenerateBtn: {
    marginTop: 10,
    backgroundColor: '#F59E0B',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  igGenerateBtnText: {
    color: '#0F172A',
    fontSize: 12.5,
    fontWeight: '900',
  },
  igModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.86)',
    justifyContent: 'center',
    padding: 16,
  },
  igModalCard: {
    backgroundColor: '#1E293B',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
  },
  igModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  igModalTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#F8FAFC',
  },
  igPreviewBox: {
    backgroundColor: '#0B1220',
    borderRadius: 14,
    padding: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
});
