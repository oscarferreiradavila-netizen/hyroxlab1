import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
} from 'react-native';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Play,
  Trash2,
  CheckCircle2,
  Clock,
  Sparkles,
  Pencil,
  X,
} from 'lucide-react-native';
import { useTrainingStore } from '../store/useTrainingStore';
import { TrainingModality, Workout, WorkoutSet } from '../types/training';
import { generateCombinedWorkout } from '../services/workoutGenerator';
import { showAlert } from '../utils/alert';
import { formatDurationMin } from '../utils/formatters';

interface CalendarScreenProps {
  onStartWorkout: (workout: Workout) => void;
}

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const MODALITIES: { key: TrainingModality; label: string; emoji: string }[] = [
  { key: 'hyrox_adapted', label: 'Hyrox', emoji: '⚡' },
  { key: 'strength', label: 'Pesas', emoji: '💪' },
  { key: 'rowing', label: 'Remo', emoji: '🚣' },
  { key: 'bike_erg', label: 'Bici', emoji: '🚴' },
  { key: 'crossfit_no_impact', label: 'CrossFit', emoji: '🏋️' },
  { key: 'swimming', label: 'Nadar', emoji: '🏊' },
  { key: 'running', label: 'Carrera', emoji: '🏃' },
  { key: 'other_sport', label: 'Deporte', emoji: '🏄' },
];

const HYROX_PRESET_STATIONS: { name: string; dist?: number }[] = [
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
  { name: 'Wall Balls 100' },
];

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export const CalendarScreen: React.FC<CalendarScreenProps> = ({ onStartWorkout }) => {
  const { profile, workouts, statEntries, addWorkout, updateWorkout, deleteWorkout, setActiveWorkout } = useTrainingStore();

  const now = new Date();
  const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());

  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayIso);

  // Modal para añadir o editar entreno en el día elegido
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [editingWorkout, setEditingWorkout] = useState<Workout | null>(null);
  const [planDate, setPlanDate] = useState(todayIso);
  const [planTitle, setPlanTitle] = useState('');
  const [planModality, setPlanModality] = useState<TrainingModality>('hyrox_adapted');
  const [planDuration, setPlanDuration] = useState('45');
  const [planNotes, setPlanNotes] = useState('');
  const [planExercises, setPlanExercises] = useState<WorkoutSet[]>([]);
  const [newExName, setNewExName] = useState('');
  const [newExKg, setNewExKg] = useState('');
  const [newExReps, setNewExReps] = useState('');
  const [newExDistM, setNewExDistM] = useState('');

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleGoToday = () => {
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(todayIso);
  };

  // Construir cuadrícula del mes (Lunes a Domingo)
  const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7; // 0=Lunes ... 6=Domingo
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  const workoutsByDate: Record<string, Workout[]> = {};
  for (const w of workouts) {
    if (!w.scheduledDate) continue;
    if (!workoutsByDate[w.scheduledDate]) workoutsByDate[w.scheduledDate] = [];
    workoutsByDate[w.scheduledDate].push(w);
  }

  const selectedDayWorkouts = workoutsByDate[selectedDate] || [];

  const handleOpenPlanModal = () => {
    setEditingWorkout(null);
    setPlanDate(selectedDate);
    setPlanTitle('');
    setPlanModality('hyrox_adapted');
    setPlanDuration('45');
    setPlanNotes('');
    setPlanExercises([]);
    setNewExName('');
    setNewExKg('');
    setNewExReps('');
    setNewExDistM('');
    setShowPlanModal(true);
  };

  const handleOpenEditModal = (w: Workout) => {
    setEditingWorkout(w);
    setPlanDate(w.scheduledDate || selectedDate);
    setPlanTitle(w.title);
    setPlanModality(w.modality);
    setPlanDuration(String(w.durationMin || 45));
    setPlanNotes(w.athleteNotes || '');
    setPlanExercises(w.blocks.flatMap((b) => b.sets));
    setNewExName('');
    setNewExKg('');
    setNewExReps('');
    setNewExDistM('');
    setShowPlanModal(true);
  };

  const handleAddExerciseToPlan = () => {
    if (!newExName.trim()) return;
    const w = newExKg ? parseFloat(newExKg.replace(',', '.')) : undefined;
    const r = newExReps ? parseInt(newExReps, 10) : undefined;
    const d = newExDistM ? parseInt(newExDistM, 10) : undefined;
    setPlanExercises((prev) => [
      ...prev,
      {
        id: 'ps_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        exerciseName: newExName.trim(),
        targetWeightKg: w,
        actualWeightKg: w,
        targetReps: r,
        actualReps: r,
        targetDistanceM: d,
        actualDistanceM: d,
        completed: false,
      },
    ]);
    setNewExName('');
    setNewExKg('');
    setNewExReps('');
    setNewExDistM('');
  };

  const handleLoadFullHyroxStations = () => {
    const base = Date.now();
    const sets: WorkoutSet[] = HYROX_PRESET_STATIONS.map((st, idx) => ({
      id: `ps_hyx_${base}_${idx}`,
      exerciseName: st.name,
      targetDistanceM: st.dist,
      actualDistanceM: st.dist,
      completed: false,
    }));
    setPlanExercises(sets);
    if (!planTitle.trim()) setPlanTitle('Hyrox Completo');
  };

  const handleQuickAddStation = (name: string, dist?: number) => {
    setPlanExercises((prev) => [
      ...prev,
      {
        id: 'ps_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        exerciseName: name,
        targetDistanceM: dist,
        actualDistanceM: dist,
        completed: false,
      },
    ]);
  };

  const handleSavePlannedWorkout = async () => {
    const mins = parseInt(planDuration, 10) || 45;
    const modInfo = MODALITIES.find((m) => m.key === planModality);
    const titleToUse = planTitle.trim() || `${modInfo?.label || 'Entreno'} Planificado`;
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(planDate.trim()) ? planDate.trim() : selectedDate;

    // Si escribió un ejercicio en la casilla pero olvidó pulsar "+", lo añadimos automáticamente
    const collectedExercises: WorkoutSet[] = [...planExercises];
    if (newExName.trim()) {
      const w = newExKg ? parseFloat(newExKg.replace(',', '.')) : undefined;
      const r = newExReps ? parseInt(newExReps, 10) : undefined;
      const d = newExDistM ? parseInt(newExDistM, 10) : undefined;
      collectedExercises.push({
        id: 'ps_' + Date.now() + '_auto',
        exerciseName: newExName.trim(),
        targetWeightKg: w,
        actualWeightKg: w,
        targetReps: r,
        actualReps: r,
        targetDistanceM: d,
        actualDistanceM: d,
        completed: false,
      });
    }

    // Si no añadió ejercicios sueltos pero escribió varias estaciones en Notas (separadas por salto de línea, + o coma),
    // las dividimos en estaciones independientes para poder medir el tiempo de cada una con "Siguiente Estación"
    let setsToSave: WorkoutSet[] = collectedExercises;
    if (setsToSave.length === 0 && planNotes.trim()) {
      const parts = planNotes
        .split(/[\n,+]+/)
        .map((p) => p.trim())
        .filter((p) => p.length > 0);
      if (parts.length >= 2) {
        setsToSave = parts.map((part, idx) => ({
          id: `s_note_${Date.now()}_${idx}`,
          exerciseName: part,
          completed: false,
        }));
      }
    }

    if (setsToSave.length === 0) {
      setsToSave = [
        {
          id: 's_plan_' + Date.now(),
          exerciseName: titleToUse,
          targetDurationSec: mins * 60,
          completed: false,
        },
      ];
    }

    if (editingWorkout) {
      const updated: Workout = {
        ...editingWorkout,
        title: titleToUse,
        modality: planModality,
        scheduledDate: validDate,
        durationMin: mins,
        athleteNotes: planNotes.trim() || undefined,
        blocks: [
          {
            id: editingWorkout.blocks[0]?.id || 'b_plan_' + Date.now(),
            blockType: editingWorkout.blocks[0]?.blockType || 'main',
            title: titleToUse,
            instructions: planNotes.trim() || editingWorkout.blocks[0]?.instructions,
            sets: setsToSave,
          },
        ],
      };
      await updateWorkout(updated);
      setSelectedDate(validDate);
      setShowPlanModal(false);
      showAlert('✏️ Actualizado', `"${titleToUse}" guardado en ${validDate}.`);
      return;
    }

    const planned: Workout = {
      id: 'plan_' + Date.now(),
      title: titleToUse,
      modality: planModality,
      status: 'planned',
      scheduledDate: validDate,
      durationMin: mins,
      athleteNotes: planNotes.trim() || undefined,
      blocks: [
        {
          id: 'b_plan_' + Date.now(),
          blockType: 'main',
          title: titleToUse,
          instructions: planNotes.trim() || 'Sesión planificada en tu agenda.',
          sets: setsToSave,
        },
      ],
    };

    await addWorkout(planned);
    setSelectedDate(validDate);
    setShowPlanModal(false);
    showAlert('📅 Agendado', `"${titleToUse}" guardado para el ${validDate}.`);
  };

  const handleAutoGenerateForDay = async () => {
    const mins = parseInt(planDuration, 10) || 45;
    const generated = generateCombinedWorkout(
      [planModality],
      mins,
      'normal',
      profile,
      workouts,
      statEntries
    );
    const planned: Workout = {
      ...generated,
      id: 'plan_auto_' + Date.now(),
      status: 'planned',
      scheduledDate: selectedDate,
    };
    await addWorkout(planned);
    setShowPlanModal(false);
    showAlert('⚡ Sesión Generada y Agendada', `"${planned.title}" añadida al ${selectedDate}.`);
  };

  const handleStartPlanned = async (w: Workout) => {
    const activeCopy: Workout = {
      ...w,
      status: 'in_progress',
    };
    await setActiveWorkout(activeCopy);
    onStartWorkout(activeCopy);
  };

  const handleDeletePlanned = (w: Workout) => {
    showAlert('Eliminar de la agenda', `¿Quieres quitar "${w.title}" del ${w.scheduledDate}?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => deleteWorkout(w.id) },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>AGENDA DE ENTRENAMIENTO</Text>
          <Text style={styles.headerSubtitle}>Planifica tus sesiones y consulta lo completado</Text>
        </View>
        <TouchableOpacity style={styles.todayChip} onPress={handleGoToday}>
          <Text style={styles.todayChipText}>HOY</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* NAVEGACIÓN DEL MES */}
        <View style={styles.calendarCard}>
          <View style={styles.monthNavRow}>
            <TouchableOpacity style={styles.navIconBtn} onPress={handlePrevMonth}>
              <ChevronLeft size={20} color="#F8FAFC" />
            </TouchableOpacity>
            <Text style={styles.monthTitle}>
              {MONTHS_ES[viewMonth]} {viewYear}
            </Text>
            <TouchableOpacity style={styles.navIconBtn} onPress={handleNextMonth}>
              <ChevronRight size={20} color="#F8FAFC" />
            </TouchableOpacity>
          </View>

          {/* CABECERA DÍAS DE LA SEMANA */}
          <View style={styles.weekHeaderRow}>
            {WEEKDAYS.map((wd) => (
              <Text key={wd} style={styles.weekdayLabel}>
                {wd}
              </Text>
            ))}
          </View>

          {/* CUADRÍCULA DE DÍAS */}
          <View style={styles.daysGrid}>
            {cells.map((dayNum, idx) => {
              if (dayNum === null) {
                return <View key={`empty_${idx}`} style={styles.dayCellEmpty} />;
              }
              const iso = toIsoDate(viewYear, viewMonth, dayNum);
              const dayWorkouts = workoutsByDate[iso] || [];
              const hasPlanned = dayWorkouts.some((w) => w.status === 'planned' || w.status === 'in_progress');
              const hasCompleted = dayWorkouts.some((w) => w.status === 'completed');
              const isSelected = iso === selectedDate;
              const isToday = iso === todayIso;

              return (
                <TouchableOpacity
                  key={iso}
                  style={[
                    styles.dayCell,
                    isToday && styles.dayCellToday,
                    isSelected && styles.dayCellSelected,
                  ]}
                  onPress={() => setSelectedDate(iso)}
                >
                  <Text
                    style={[
                      styles.dayNumber,
                      isToday && styles.dayNumberToday,
                      isSelected && styles.dayNumberSelected,
                    ]}
                  >
                    {dayNum}
                  </Text>
                  <View style={styles.dotsRow}>
                    {hasPlanned && <View style={[styles.dot, { backgroundColor: '#F59E0B' }]} />}
                    {hasCompleted && <View style={[styles.dot, { backgroundColor: '#10B981' }]} />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* LEYENDA */}
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: '#F59E0B' }]} />
              <Text style={styles.legendText}>Por hacer (Agendado)</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: '#10B981' }]} />
              <Text style={styles.legendText}>Completado</Text>
            </View>
          </View>
        </View>

        {/* AGENDA DEL DÍA SELECCIONADO */}
        <View style={styles.dayAgendaCard}>
          <View style={styles.dayAgendaHeader}>
            <View>
              <Text style={styles.dayAgendaKicker}>DÍA SELECCIONADO</Text>
              <Text style={styles.dayAgendaTitle}>{selectedDate}</Text>
            </View>
            <TouchableOpacity style={styles.addPlanBtn} onPress={handleOpenPlanModal}>
              <Plus size={16} color="#0F172A" />
              <Text style={styles.addPlanBtnText}>AÑADIR ENTRENO</Text>
            </TouchableOpacity>
          </View>

          {selectedDayWorkouts.length === 0 ? (
            <View style={styles.emptyDayBox}>
              <Text style={styles.emptyDayText}>
                No tienes nada apuntado para este día. Pulsa «AÑADIR ENTRENO» para agendar tu próxima sesión.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {selectedDayWorkouts.map((w) => {
                const modMeta = MODALITIES.find((m) => m.key === w.modality);
                const isDone = w.status === 'completed';
                return (
                  <View
                    key={w.id}
                    style={[styles.agendaItemCard, isDone && styles.agendaItemCompleted]}
                  >
                    <View style={styles.agendaItemTop}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                          <Text
                            style={[
                              styles.statusBadge,
                              isDone ? styles.statusBadgeDone : styles.statusBadgePlanned,
                            ]}
                          >
                            {isDone ? '✓ COMPLETADO' : '⏳ POR HACER'}
                          </Text>
                          <Text style={styles.modTag}>
                            {modMeta?.emoji} {modMeta?.label || w.modality}
                          </Text>
                        </View>
                        <Text style={styles.agendaItemTitle}>{w.title}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <Clock size={12} color="#94A3B8" />
                            <Text style={styles.agendaMeta}>{formatDurationMin(w.durationMin)}</Text>
                          </View>
                          {w.postRpe !== undefined && (
                            <Text style={[styles.agendaMeta, { color: '#F59E0B' }]}>
                              RPE {w.postRpe}/10
                            </Text>
                          )}
                        </View>
                        {w.athleteNotes && (
                          <Text style={styles.agendaNotes}>{w.athleteNotes}</Text>
                        )}
                      </View>
                    </View>

                    <View style={styles.agendaActionsRow}>
                      {!isDone && (
                        <TouchableOpacity
                          style={styles.startPlannedBtn}
                          onPress={() => handleStartPlanned(w)}
                        >
                          <Play size={14} color="#0F172A" fill="#0F172A" />
                          <Text style={styles.startPlannedText}>EMPEZAR AHORA</Text>
                        </TouchableOpacity>
                      )}
                      {isDone && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 }}>
                          <CheckCircle2 size={15} color="#10B981" />
                          <Text style={{ color: '#10B981', fontSize: 12, fontWeight: '800' }}>
                            Sesión registrada
                          </Text>
                        </View>
                      )}
                      <TouchableOpacity
                        style={styles.deletePlannedBtn}
                        onPress={() => handleOpenEditModal(w)}
                      >
                        <Pencil size={15} color="#38BDF8" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.deletePlannedBtn}
                        onPress={() => handleDeletePlanned(w)}
                      >
                        <Trash2 size={15} color="#EF4444" />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* MODAL PARA PLANIFICAR O EDITAR ENTRENO */}
      <Modal visible={showPlanModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {editingWorkout ? `✏️ EDITAR ENTRENO` : `📅 AGENDAR PARA ${selectedDate}`}
                </Text>
                <TouchableOpacity onPress={() => setShowPlanModal(false)}>
                  <X size={20} color="#94A3B8" />
                </TouchableOpacity>
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>FECHA (AAAA-MM-DD):</Text>
                  <TextInput
                    style={styles.textInput}
                    value={planDate}
                    onChangeText={setPlanDate}
                    placeholder="2026-12-18"
                    placeholderTextColor="#64748B"
                  />
                </View>
                <View style={{ flex: 0.7 }}>
                  <Text style={styles.inputLabel}>MINUTOS:</Text>
                  <TextInput
                    style={styles.textInput}
                    value={planDuration}
                    onChangeText={(t) => setPlanDuration(t.replace(/[^0-9]/g, ''))}
                    keyboardType="numeric"
                    placeholder="45"
                    placeholderTextColor="#64748B"
                    maxLength={3}
                  />
                </View>
              </View>

              <Text style={styles.inputLabel}>TÍTULO DEL ENTRENO:</Text>
              <TextInput
                style={styles.textInput}
                value={planTitle}
                onChangeText={setPlanTitle}
                placeholder="Ej: Hyrox Base, Fuerza Pierna, Remo..."
                placeholderTextColor="#64748B"
              />

              <Text style={styles.inputLabel}>DISCIPLINA:</Text>
              <View style={styles.modGrid}>
                {MODALITIES.map((m) => {
                  const active = planModality === m.key;
                  return (
                    <TouchableOpacity
                      key={m.key}
                      style={[styles.modChip, active && styles.modChipActive]}
                      onPress={() => setPlanModality(m.key)}
                    >
                      <Text style={[styles.modChipText, active && styles.modChipTextActive]}>
                        {m.emoji} {m.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* AÑADIR O QUITAR EJERCICIOS / ESTACIONES DEL ENTRENO */}
              <Text style={styles.inputLabel}>
                ESTACIONES / EJERCICIOS ({planExercises.length}) — CADA UNO TENDRÁ SU TIEMPO:
              </Text>
              {planModality === 'hyrox_adapted' && (
                <View style={{ marginBottom: 8 }}>
                  <TouchableOpacity
                    style={{
                      backgroundColor: 'rgba(245, 158, 11, 0.18)',
                      borderWidth: 1,
                      borderColor: '#F59E0B',
                      borderRadius: 9,
                      paddingVertical: 8,
                      paddingHorizontal: 10,
                      alignItems: 'center',
                      marginBottom: 6,
                    }}
                    onPress={handleLoadFullHyroxStations}
                  >
                    <Text style={{ color: '#F59E0B', fontSize: 12, fontWeight: '900' }}>
                      ⚡ CARGAR 16 ESTACIONES HYROX (8 KM + 8 EST.)
                    </Text>
                  </TouchableOpacity>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {[
                      { label: '+1 Km Carrera', name: `Carrera Km ${planExercises.filter((e) => e.exerciseName.toLowerCase().includes('carrera')).length + 1}`, dist: 1000 },
                      { label: '+SkiErg', name: 'SkiErg 1.000m', dist: 1000 },
                      { label: '+Sled Push', name: 'Sled Push 50m', dist: 50 },
                      { label: '+Sled Pull', name: 'Sled Pull 50m', dist: 50 },
                      { label: '+Burpees', name: 'Burpee Broad Jump 80m', dist: 80 },
                      { label: '+Remo 1k', name: 'Remo 1.000m', dist: 1000 },
                      { label: '+Farmers', name: 'Farmers Carry 200m', dist: 200 },
                      { label: '+Lunges', name: 'Sandbag Lunges 100m', dist: 100 },
                      { label: '+Wall Balls', name: 'Wall Balls 100' },
                    ].map((chip) => (
                      <TouchableOpacity
                        key={chip.label}
                        style={[styles.modChip, { marginRight: 6 }]}
                        onPress={() => handleQuickAddStation(chip.name, chip.dist)}
                      >
                        <Text style={styles.modChipText}>{chip.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}
              {planExercises.map((ex, idx) => (
                <View
                  key={ex.id || idx}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#0F172A',
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 8,
                    marginBottom: 5,
                  }}
                >
                  <Text style={{ color: '#E2E8F0', fontSize: 12.5, flex: 1 }}>
                    • {ex.exerciseName}
                    {ex.targetWeightKg ? ` — ${ex.targetWeightKg}kg` : ''}
                    {ex.targetReps ? ` × ${ex.targetReps}` : ''}
                    {ex.targetDistanceM ? ` • ${ex.targetDistanceM}m` : ''}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setPlanExercises((prev) => prev.filter((_, i) => i !== idx))}
                    style={{ padding: 4 }}
                  >
                    <Trash2 size={14} color="#EF4444" />
                  </TouchableOpacity>
                </View>
              ))}

              <View style={{ backgroundColor: '#0F172A', padding: 10, borderRadius: 10, marginBottom: 10, gap: 6 }}>
                <TextInput
                  style={[styles.textInput, { marginBottom: 0, backgroundColor: '#1E293B' }]}
                  value={newExName}
                  onChangeText={setNewExName}
                  placeholder="Añadir ejercicio (ej: Remo 1000m, Sentadilla...)"
                  placeholderTextColor="#64748B"
                />
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TextInput
                    style={[styles.textInput, { flex: 1, marginBottom: 0, backgroundColor: '#1E293B' }]}
                    value={newExKg}
                    onChangeText={setNewExKg}
                    keyboardType="numeric"
                    placeholder="Kg"
                    placeholderTextColor="#64748B"
                  />
                  <TextInput
                    style={[styles.textInput, { flex: 1, marginBottom: 0, backgroundColor: '#1E293B' }]}
                    value={newExReps}
                    onChangeText={setNewExReps}
                    keyboardType="numeric"
                    placeholder="Reps"
                    placeholderTextColor="#64748B"
                  />
                  <TextInput
                    style={[styles.textInput, { flex: 1, marginBottom: 0, backgroundColor: '#1E293B' }]}
                    value={newExDistM}
                    onChangeText={setNewExDistM}
                    keyboardType="numeric"
                    placeholder="Metros"
                    placeholderTextColor="#64748B"
                  />
                  <TouchableOpacity
                    style={{
                      backgroundColor: '#38BDF8',
                      borderRadius: 8,
                      paddingHorizontal: 12,
                      justifyContent: 'center',
                      alignItems: 'center',
                    }}
                    onPress={handleAddExerciseToPlan}
                  >
                    <Plus size={18} color="#0F172A" />
                  </TouchableOpacity>
                </View>
              </View>

              <Text style={styles.inputLabel}>NOTAS (OPCIONAL):</Text>
              <TextInput
                style={[styles.textInput, { minHeight: 56, textAlignVertical: 'top' }]}
                value={planNotes}
                onChangeText={setPlanNotes}
                multiline
                placeholder="Ej: 4 rondas, ritmo controlado..."
                placeholderTextColor="#64748B"
              />

              <TouchableOpacity style={styles.saveBtn} onPress={handleSavePlannedWorkout}>
                <Plus size={17} color="#0F172A" />
                <Text style={styles.saveBtnText}>
                  {editingWorkout ? 'GUARDAR CAMBIOS' : 'GUARDAR EN MI AGENDA'}
                </Text>
              </TouchableOpacity>

              {!editingWorkout && (
                <TouchableOpacity style={styles.autoBtn} onPress={handleAutoGenerateForDay}>
                  <Sparkles size={16} color="#38BDF8" />
                  <Text style={styles.autoBtnText}>O GENERAR SESIÓN COMPLETA AUTOMÁTICA</Text>
                </TouchableOpacity>
              )}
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
    backgroundColor: '#0F172A',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    paddingTop: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: '#F8FAFC',
  },
  headerSubtitle: {
    fontSize: 12.5,
    color: '#94A3B8',
    marginTop: 2,
  },
  todayChip: {
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  todayChipText: {
    color: '#F59E0B',
    fontSize: 12,
    fontWeight: '900',
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 32,
  },
  calendarCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 14,
  },
  monthNavRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  navIconBtn: {
    backgroundColor: '#0F172A',
    padding: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
  },
  monthTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#F8FAFC',
  },
  weekHeaderRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekdayLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellEmpty: {
    width: '14.285%',
    height: 44,
  },
  dayCell: {
    width: '14.285%',
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  dayCellToday: {
    borderColor: '#38BDF8',
  },
  dayCellSelected: {
    backgroundColor: '#F59E0B',
    borderColor: '#F59E0B',
  },
  dayNumber: {
    fontSize: 14,
    fontWeight: '700',
    color: '#E2E8F0',
  },
  dayNumberToday: {
    color: '#38BDF8',
    fontWeight: '900',
  },
  dayNumberSelected: {
    color: '#0F172A',
    fontWeight: '900',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 3,
    marginTop: 2,
    height: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 18,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#334155',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendText: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '700',
  },
  dayAgendaCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  dayAgendaHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  dayAgendaKicker: {
    fontSize: 10,
    fontWeight: '900',
    color: '#64748B',
  },
  dayAgendaTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#F8FAFC',
  },
  addPlanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F59E0B',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  addPlanBtnText: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '900',
  },
  emptyDayBox: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 16,
  },
  emptyDayText: {
    color: '#94A3B8',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  agendaItemCard: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 12,
    borderLeftWidth: 3,
    borderLeftColor: '#F59E0B',
  },
  agendaItemCompleted: {
    borderLeftColor: '#10B981',
  },
  agendaItemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statusBadge: {
    fontSize: 10,
    fontWeight: '900',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  statusBadgePlanned: {
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
    color: '#F59E0B',
  },
  statusBadgeDone: {
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
    color: '#10B981',
  },
  modTag: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '700',
  },
  agendaItemTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#F8FAFC',
  },
  agendaMeta: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '700',
  },
  agendaNotes: {
    fontSize: 12,
    color: '#CBD5E1',
    marginTop: 5,
    lineHeight: 17,
  },
  agendaActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    gap: 8,
  },
  startPlannedBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#10B981',
    paddingVertical: 9,
    borderRadius: 9,
  },
  startPlannedText: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '900',
  },
  deletePlannedBtn: {
    backgroundColor: '#1E293B',
    padding: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#334155',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.84)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    backgroundColor: '#1E293B',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#F8FAFC',
  },
  inputLabel: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#94A3B8',
    marginBottom: 5,
  },
  textInput: {
    backgroundColor: '#0F172A',
    color: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#334155',
    fontSize: 14,
    marginBottom: 10,
  },
  modGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  modChip: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  modChipActive: {
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    borderColor: '#F59E0B',
  },
  modChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
  },
  modChipTextActive: {
    color: '#F59E0B',
    fontWeight: '900',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F59E0B',
    paddingVertical: 12,
    borderRadius: 11,
    marginTop: 4,
  },
  saveBtnText: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '900',
  },
  autoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#38BDF8',
    paddingVertical: 11,
    borderRadius: 11,
    marginTop: 8,
  },
  autoBtnText: {
    color: '#38BDF8',
    fontSize: 12,
    fontWeight: '800',
  },
});
