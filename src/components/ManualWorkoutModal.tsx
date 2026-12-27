import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TextInput,
  TouchableOpacity,
} from 'react-native';
import { X, Plus, CheckCircle2 } from 'lucide-react-native';
import { useTrainingStore } from '../store/useTrainingStore';
import { TrainingModality, Workout, WorkoutSet } from '../types/training';
import { estimateBikeMetersFromWatts, wattsToBikeKmh } from '../utils/ergMath';
import { analyzePostWorkoutImpressions } from '../services/geminiCoach';
import { showAlert } from '../utils/alert';

interface ManualWorkoutModalProps {
  visible: boolean;
  onClose: () => void;
  workoutToEdit?: Workout | null;
}

const MODALITIES: { key: TrainingModality; label: string }[] = [
  { key: 'strength', label: 'Pesas' },
  { key: 'crossfit_no_impact', label: 'CrossFit' },
  { key: 'rowing', label: 'Remo' },
  { key: 'bike_erg', label: 'Bici' },
  { key: 'swimming', label: 'Nadar' },
  { key: 'running', label: 'Carrera' },
  { key: 'hyrox_adapted', label: 'Hyrox' },
  { key: 'other_sport', label: '🏄 Otros Deportes' },
];

const DEFAULT_SPORTS = ['Surf', 'Windsurf', 'Kitesurf', 'Pádel', 'Escalada', 'Senderismo'];

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().split('T')[0];
}

export const ManualWorkoutModal: React.FC<ManualWorkoutModalProps> = ({
  visible,
  onClose,
  workoutToEdit,
}) => {
  const { profile, updateProfile, logManualWorkout, updateWorkout } = useTrainingStore();

  const [dateStr, setDateStr] = useState(daysAgoIso(0));
  const [modality, setModality] = useState<TrainingModality>('other_sport');
  const [title, setTitle] = useState('');
  const [durationMin, setDurationMin] = useState('45');
  const [distanceM, setDistanceM] = useState('');
  const [watts, setWatts] = useState('');
  const [bikeSpeedKmh, setBikeSpeedKmh] = useState('');
  const [calories, setCalories] = useState('');
  const [avgHr, setAvgHr] = useState('');
  const [maxHr, setMaxHr] = useState('');
  const [rpe, setRpe] = useState(7);
  const [notes, setNotes] = useState('');
  const [includeInStats, setIncludeInStats] = useState(false);
  const [newSport, setNewSport] = useState('');

  // Ejercicios opcionales (pesas / crossfit)
  const [exName, setExName] = useState('');
  const [exKg, setExKg] = useState('');
  const [exReps, setExReps] = useState('');
  const [setsList, setSetsList] = useState<WorkoutSet[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (visible && workoutToEdit) {
      setDateStr(workoutToEdit.scheduledDate || daysAgoIso(0));
      setModality(workoutToEdit.modality || 'other_sport');
      setTitle(workoutToEdit.title || '');
      setDurationMin((workoutToEdit.durationMin || 45).toString());
      const firstSet = workoutToEdit.blocks?.[0]?.sets?.[0];
      setDistanceM(firstSet?.actualDistanceM ? firstSet.actualDistanceM.toString() : '');
      setWatts(firstSet?.actualWattsAvg ? firstSet.actualWattsAvg.toString() : '');
      setCalories(workoutToEdit.calories ? workoutToEdit.calories.toString() : '');
      setAvgHr(workoutToEdit.heartRate?.avgHr ? workoutToEdit.heartRate.avgHr.toString() : '');
      setMaxHr(workoutToEdit.heartRate?.maxHr ? workoutToEdit.heartRate.maxHr.toString() : '');
      setRpe(workoutToEdit.postRpe || 7);
      setNotes(workoutToEdit.athleteNotes || '');
      setIncludeInStats(Boolean(workoutToEdit.isStarred || workoutToEdit.isAssessment || workoutToEdit.isMonthlyTest));
      const allSets = workoutToEdit.blocks.flatMap((b) => b.sets);
      setSetsList(allSets);
    } else if (visible && !workoutToEdit) {
      setDateStr(daysAgoIso(0));
      setModality('other_sport');
      setTitle('');
      setDurationMin('45');
      setDistanceM('');
      setWatts('');
      setBikeSpeedKmh('');
      setCalories('');
      setAvgHr('');
      setMaxHr('');
      setRpe(7);
      setNotes('');
      setIncludeInStats(false);
      setSetsList([]);
    }
  }, [visible, workoutToEdit]);

  const handleAddExercise = () => {
    if (!exName.trim()) return;
    const w = exKg ? parseFloat(exKg.replace(',', '.')) : undefined;
    const r = exReps ? parseInt(exReps, 10) : undefined;
    setSetsList([
      ...setsList,
      {
        id: 'ms_' + Date.now() + '_' + setsList.length,
        exerciseName: exName.trim(),
        actualWeightKg: w,
        targetWeightKg: w,
        actualReps: r,
        targetReps: r,
        completed: true,
      },
    ]);
    setExName('');
    setExKg('');
    setExReps('');
  };

  const handleSave = async () => {
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim()) ? dateStr.trim() : daysAgoIso(0);
    const mins = parseInt(durationMin, 10) || 45;
    const avgW = watts ? parseInt(watts, 10) : undefined;
    const spdKmh = bikeSpeedKmh ? parseFloat(bikeSpeedKmh.replace(',', '.')) : undefined;
    let dist = distanceM ? parseInt(distanceM, 10) : undefined;
    if (!dist && modality === 'bike_erg') {
      if (spdKmh && spdKmh > 0) {
        dist = Math.round(spdKmh * (mins / 60) * 1000);
      } else if (avgW && avgW > 0) {
        dist = estimateBikeMetersFromWatts(avgW, mins * 60) || undefined;
      }
    }
    const cals = calories ? parseInt(calories, 10) : undefined;
    const hrAvg = avgHr ? parseInt(avgHr, 10) : undefined;
    const hrMax = maxHr ? parseInt(maxHr, 10) : undefined;

    const finalTitle =
      title.trim() ||
      MODALITIES.find((m) => m.key === modality)?.label ||
      'Entrenamiento Manual';

    const mainSets: WorkoutSet[] =
      setsList.length > 0
        ? setsList
        : [
            {
              id: 'ms_main_' + Date.now(),
              exerciseName: finalTitle,
              actualDurationSec: mins * 60,
              actualDistanceM: dist,
              actualWattsAvg: avgW,
              completed: true,
            },
          ];

    setIsSaving(true);
    const workout: Workout = {
      ...(workoutToEdit || {}),
      id: workoutToEdit ? workoutToEdit.id : 'manual_' + Date.now(),
      title: finalTitle,
      modality,
      status: 'completed',
      isStarred: includeInStats,
      scheduledDate: cleanDate,
      completedAt: `${cleanDate}T12:00:00Z`,
      durationMin: mins,
      actualDurationSec: mins * 60,
      postRpe: rpe,
      athleteNotes: notes.trim() || undefined,
      calories: cals,
      heartRate: hrAvg || hrMax ? { avgHr: hrAvg, maxHr: hrMax } : undefined,
      blocks: [
        {
          id: workoutToEdit?.blocks?.[0]?.id || 'b_manual_1',
          blockType: 'main',
          title: 'Sesión Manual / Datos Strava',
          sets: mainSets,
        },
      ],
    };

    if (workoutToEdit) {
      await updateWorkout(workout);
      setIsSaving(false);
      showAlert('✅ Cambios Guardados', `"${finalTitle}" (${cleanDate}) actualizado correctamente.`);
      onClose();
      return;
    }

    const coachReply = await analyzePostWorkoutImpressions(workout, profile);
    workout.coachFeedback = coachReply;

    await logManualWorkout(workout);
    setIsSaving(false);

    // Resetear campos
    setTitle('');
    setDistanceM('');
    setWatts('');
    setCalories('');
    setAvgHr('');
    setMaxHr('');
    setNotes('');
    setSetsList([]);

    showAlert('✅ Entrenamiento Guardado', `${finalTitle} (${cleanDate}) añadido a tu Historial y Estadísticas.\n\n💬 ${coachReply}`);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.topBar}>
            <Text style={styles.sheetTitle}>REGISTRO MANUAL / DATOS STRAVA</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <X size={20} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.scroll}>
            {/* FECHA */}
            <Text style={styles.label}>FECHA DEL ENTRENAMIENTO:</Text>
            <View style={styles.dateQuickRow}>
              {[
                { label: 'Hoy', val: daysAgoIso(0) },
                { label: 'Ayer', val: daysAgoIso(1) },
                { label: 'Hace 2 días', val: daysAgoIso(2) },
              ].map((d) => (
                <TouchableOpacity
                  key={d.label}
                  style={[styles.chip, dateStr === d.val && styles.chipActive]}
                  onPress={() => setDateStr(d.val)}
                >
                  <Text style={[styles.chipText, dateStr === d.val && styles.chipTextActive]}>
                    {d.label}
                  </Text>
                </TouchableOpacity>
              ))}
              <TextInput
                style={[styles.input, { flex: 1, minWidth: 115, paddingVertical: 6 }]}
                value={dateStr}
                onChangeText={setDateStr}
                placeholder="AAAA-MM-DD"
                placeholderTextColor="#64748B"
              />
            </View>

            {/* DISCIPLINA */}
            <Text style={styles.label}>DISCIPLINA:</Text>
            <View style={styles.wrapRow}>
              {MODALITIES.map((m) => (
                <TouchableOpacity
                  key={m.key}
                  style={[styles.chip, modality === m.key && styles.chipActive]}
                  onPress={() => setModality(m.key)}
                >
                  <Text style={[styles.chipText, modality === m.key && styles.chipTextActive]}>
                    {m.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* PRESETS Y CREAR DEPORTE SI ES OTRO DEPORTE */}
            {modality === 'other_sport' && (
              <View style={styles.subBox}>
                <Text style={styles.label}>DEPORTE (TOCA O CREA UNO):</Text>
                <View style={styles.wrapRow}>
                  {Array.from(new Set([...DEFAULT_SPORTS, ...(profile.customSports || [])])).map((sp) => (
                    <TouchableOpacity
                      key={sp}
                      style={[styles.chip, title === sp && styles.chipCyanActive]}
                      onPress={() => setTitle(sp)}
                    >
                      <Text style={[styles.chipText, title === sp && styles.chipTextActive]}>
                        {sp}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={newSport}
                    onChangeText={setNewSport}
                    placeholder="Crear deporte nuevo..."
                    placeholderTextColor="#64748B"
                  />
                  <TouchableOpacity
                    style={styles.smallAddBtn}
                    onPress={async () => {
                      const t = newSport.trim();
                      if (!t) return;
                      const curr = profile.customSports || [];
                      if (!curr.includes(t)) await updateProfile({ customSports: [...curr, t] });
                      setTitle(t);
                      setNewSport('');
                    }}
                  >
                    <Text style={styles.smallAddText}>+ Crear</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* TÍTULO */}
            <Text style={styles.label}>NOMBRE DE LA SESIÓN:</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="Ej: Surf Zarautz, Remo 5k, Clase CrossFit..."
              placeholderTextColor="#64748B"
            />

            {/* DATOS DE STRAVA / RELOJ */}
            <Text style={[styles.label, { marginTop: 12, color: '#38BDF8' }]}>
              DATOS DEL ENTRENO / STRAVA (TIEMPO, DISTANCIA, FC, KCAL):
            </Text>
            <View style={styles.gridRow}>
              <View style={styles.gridItem}>
                <Text style={styles.miniLabel}>DURACIÓN (MIN)</Text>
                <TextInput
                  style={styles.numInput}
                  value={durationMin}
                  onChangeText={setDurationMin}
                  keyboardType="numeric"
                  placeholder="45"
                  placeholderTextColor="#64748B"
                />
              </View>
              <View style={styles.gridItem}>
                <Text style={styles.miniLabel}>DISTANCIA (M)</Text>
                <TextInput
                  style={styles.numInput}
                  value={distanceM}
                  onChangeText={setDistanceM}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor="#64748B"
                />
              </View>
              <View style={styles.gridItem}>
                <Text style={styles.miniLabel}>VATIOS (W)</Text>
                <TextInput
                  style={styles.numInput}
                  value={watts}
                  onChangeText={setWatts}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor="#64748B"
                />
              </View>
            </View>

            {modality === 'bike_erg' && (
              <View style={{ marginBottom: 10 }}>
                <Text style={styles.miniLabel}>O VELOCIDAD MEDIA EN BICI (KM/H) — CALCULA LOS KM SOLA:</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <TextInput
                    style={[styles.numInput, { flex: 1 }]}
                    value={bikeSpeedKmh}
                    onChangeText={setBikeSpeedKmh}
                    keyboardType="numeric"
                    placeholder="Ej: 32.5"
                    placeholderTextColor="#64748B"
                  />
                  <Text style={{ color: '#38BDF8', fontSize: 12, fontWeight: '800', flex: 1.4 }}>
                    {(() => {
                      const mins = parseInt(durationMin, 10) || 0;
                      const spd = parseFloat(bikeSpeedKmh.replace(',', '.'));
                      const wts = parseInt(watts, 10);
                      if (spd > 0 && mins > 0) {
                        return `≈ ${((spd * mins) / 60).toFixed(1)} km`;
                      }
                      if (wts > 0 && mins > 0) {
                        const kmh = wattsToBikeKmh(wts);
                        const km = kmh ? ((kmh * mins) / 60).toFixed(1) : null;
                        return km ? `≈ ${km} km (${kmh} km/h)` : '';
                      }
                      return 'Pon km/h o vatios + min';
                    })()}
                  </Text>
                </View>
              </View>
            )}

            <View style={styles.gridRow}>
              <View style={styles.gridItem}>
                <Text style={styles.miniLabel}>CALORÍAS (KCAL)</Text>
                <TextInput
                  style={styles.numInput}
                  value={calories}
                  onChangeText={setCalories}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor="#64748B"
                />
              </View>
              <View style={styles.gridItem}>
                <Text style={styles.miniLabel}>FC MEDIA (BPM)</Text>
                <TextInput
                  style={styles.numInput}
                  value={avgHr}
                  onChangeText={setAvgHr}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor="#64748B"
                />
              </View>
              <View style={styles.gridItem}>
                <Text style={styles.miniLabel}>FC PICO (BPM)</Text>
                <TextInput
                  style={styles.numInput}
                  value={maxHr}
                  onChangeText={setMaxHr}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor="#64748B"
                />
              </View>
            </View>

            {/* EJERCICIOS OPCIONALES */}
            <View style={styles.subBox}>
              <Text style={styles.label}>EJERCICIOS / PESOS (OPCIONAL):</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>
                <TextInput
                  style={[styles.input, { flex: 2 }]}
                  value={exName}
                  onChangeText={setExName}
                  placeholder="Ej: Sentadilla, Remo..."
                  placeholderTextColor="#64748B"
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={exKg}
                  onChangeText={setExKg}
                  keyboardType="numeric"
                  placeholder="Kg"
                  placeholderTextColor="#64748B"
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={exReps}
                  onChangeText={setExReps}
                  keyboardType="numeric"
                  placeholder="Reps"
                  placeholderTextColor="#64748B"
                />
              </View>
              <TouchableOpacity style={styles.addExBtn} onPress={handleAddExercise}>
                <Plus size={14} color="#0F172A" />
                <Text style={styles.smallAddText}>Añadir ejercicio</Text>
              </TouchableOpacity>
              {setsList.map((s) => (
                <Text key={s.id} style={styles.addedExLine}>
                  • {s.exerciseName}
                  {s.actualWeightKg ? ` (${s.actualWeightKg} kg)` : ''}
                  {s.actualReps ? ` × ${s.actualReps}` : ''}
                </Text>
              ))}
            </View>

            {/* RPE */}
            <Text style={styles.label}>ESFUERZO (RPE 6-10):</Text>
            <View style={[styles.wrapRow, { marginBottom: 12 }]}>
              {[6, 7, 8, 9, 10].map((n) => (
                <TouchableOpacity
                  key={n}
                  style={[styles.rpeBtn, rpe === n && styles.chipActive]}
                  onPress={() => setRpe(n)}
                >
                  <Text style={[styles.chipText, rpe === n && styles.chipTextActive]}>{n}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* NOTAS */}
            <Text style={styles.label}>SENSACIONES / NOTAS:</Text>
            <TextInput
              style={[styles.input, { minHeight: 60, textAlignVertical: 'top', marginBottom: 16 }]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Ej: Olas buenas 1.5m, buenas sensaciones..."
              placeholderTextColor="#64748B"
              multiline
            />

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

            <TouchableOpacity
              style={[styles.saveBtn, isSaving && { opacity: 0.7 }]}
              onPress={handleSave}
              disabled={isSaving}
            >
              <CheckCircle2 size={18} color="#0F172A" />
              <Text style={styles.saveBtnText}>
                {isSaving ? 'GUARDANDO...' : 'GUARDAR EN HISTORIAL Y ESTADÍSTICAS'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '92%',
    borderTopWidth: 1.5,
    borderColor: '#334155',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  sheetTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#F59E0B',
  },
  closeBtn: {
    padding: 4,
  },
  scroll: {
    padding: 16,
    paddingBottom: 36,
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94A3B8',
    marginBottom: 6,
    marginTop: 6,
  },
  dateQuickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
    marginBottom: 8,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 6,
  },
  chip: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  chipActive: {
    backgroundColor: '#F59E0B',
    borderColor: '#F59E0B',
  },
  chipCyanActive: {
    backgroundColor: '#38BDF8',
    borderColor: '#38BDF8',
  },
  chipText: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '700',
  },
  chipTextActive: {
    color: '#0F172A',
    fontWeight: '900',
  },
  input: {
    backgroundColor: '#1E293B',
    color: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#334155',
    fontSize: 13,
  },
  subBox: {
    backgroundColor: '#111827',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1E293B',
    marginVertical: 8,
  },
  smallAddBtn: {
    backgroundColor: '#10B981',
    paddingHorizontal: 12,
    borderRadius: 8,
    justifyContent: 'center',
  },
  addExBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#38BDF8',
    paddingVertical: 8,
    borderRadius: 8,
    gap: 4,
  },
  smallAddText: {
    color: '#0F172A',
    fontWeight: '900',
    fontSize: 12,
  },
  addedExLine: {
    color: '#CBD5E1',
    fontSize: 12,
    marginTop: 4,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  gridItem: {
    flex: 1,
  },
  miniLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    marginBottom: 4,
  },
  numInput: {
    backgroundColor: '#1E293B',
    color: '#F59E0B',
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#334155',
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
  },
  rpeBtn: {
    flex: 1,
    backgroundColor: '#1E293B',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  saveBtn: {
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  saveBtnText: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '900',
  },
});
