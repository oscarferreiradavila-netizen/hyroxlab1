import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal } from 'react-native';
import { Calendar, Clock, Flame, Heart, Zap, Plus, Pencil, Trash2, Star, Play, X, ChevronRight } from 'lucide-react-native';
import { useTrainingStore } from '../store/useTrainingStore';
import { ManualWorkoutModal } from '../components/ManualWorkoutModal';
import { Workout } from '../types/training';
import { showAlert } from '../utils/alert';
import { formatDurationMin } from '../utils/formatters';

interface HistoryScreenProps {
  onRepeatWorkout?: (workout: Workout) => void;
}

export const HistoryScreen: React.FC<HistoryScreenProps> = ({ onRepeatWorkout }) => {
  const { workouts, deleteWorkout, toggleWorkoutStar, setActiveWorkout } = useTrainingStore();

  const handleRepeat = async (workout: Workout) => {
    const repeated: Workout = {
      ...workout,
      id: 'rep_' + Date.now(),
      status: 'in_progress',
      isStarred: true,
      scheduledDate: new Date().toISOString().split('T')[0],
      completedAt: undefined,
      blocks: workout.blocks.map((b, bIdx) => ({
        ...b,
        id: `rb_${Date.now()}_${bIdx}`,
        sets: b.sets.map((s, sIdx) => ({
          ...s,
          id: `rs_${Date.now()}_${bIdx}_${sIdx}`,
          completed: false,
        })),
      })),
    };
    await setActiveWorkout(repeated);
    if (onRepeatWorkout) onRepeatWorkout(repeated);
  };
  const [showManualModal, setShowManualModal] = useState(false);
  const [editingWorkout, setEditingWorkout] = useState<Workout | null>(null);
  const [selectedWorkout, setSelectedWorkout] = useState<Workout | null>(null);
  const completedList = workouts.filter((w) => w.status === 'completed');

  const handleConfirmDelete = (workout: Workout) => {
    showAlert(
      'Eliminar entrenamiento',
      `¿Seguro que quieres borrar "${workout.title}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => deleteWorkout(workout.id),
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>HISTORIAL DE SESIONES</Text>
          <Text style={styles.headerSubtitle}>
            {completedList.length} entrenamientos registrados
          </Text>
        </View>
        <TouchableOpacity
          style={{
            backgroundColor: '#10B981',
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: 10,
            gap: 5,
          }}
          onPress={() => {
            setEditingWorkout(null);
            setShowManualModal(true);
          }}
        >
          <Plus size={16} color="#0F172A" />
          <Text style={{ color: '#0F172A', fontWeight: '900', fontSize: 12 }}>
            Añadir Manual
          </Text>
        </TouchableOpacity>
      </View>

      <ManualWorkoutModal
        visible={showManualModal}
        workoutToEdit={editingWorkout}
        onClose={() => {
          setShowManualModal(false);
          setEditingWorkout(null);
        }}
      />

      <ScrollView contentContainerStyle={styles.scrollList}>
        {completedList.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>Aún no has completado entrenamientos.</Text>
          </View>
        ) : (
          completedList.map((workout) => {
            const dateStr = workout.completedAt
              ? new Date(workout.completedAt).toLocaleDateString('es-ES', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })
              : workout.scheduledDate;

            // Extraer métricas resumen de los sets
            let totalWatts = 0;
            let countWatts = 0;
            for (const b of workout.blocks) {
              for (const s of b.sets) {
                if (s.actualWattsAvg) {
                  totalWatts += s.actualWattsAvg;
                  countWatts++;
                }
              }
            }
            const avgWatts = countWatts > 0 ? Math.round(totalWatts / countWatts) : null;

            return (
              <TouchableOpacity
                key={workout.id}
                style={styles.workoutCard}
                activeOpacity={0.85}
                onPress={() => setSelectedWorkout(workout)}
              >
                <View style={styles.cardTopRow}>
                  <Text style={styles.cardTitle}>{workout.title}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <TouchableOpacity
                      onPress={() => toggleWorkoutStar(workout.id)}
                      style={{ padding: 4 }}
                    >
                      <Star
                        size={18}
                        color={workout.isStarred ? '#F59E0B' : '#64748B'}
                        fill={workout.isStarred ? '#F59E0B' : 'transparent'}
                      />
                    </TouchableOpacity>
                    {workout.postRpe && (
                      <View style={styles.rpeBadge}>
                        <Text style={styles.rpeBadgeText}>RPE {workout.postRpe}</Text>
                      </View>
                    )}
                    <TouchableOpacity
                      onPress={() => handleRepeat(workout)}
                      style={{
                        backgroundColor: 'rgba(16, 185, 129, 0.16)',
                        paddingHorizontal: 7,
                        paddingVertical: 4,
                        borderRadius: 6,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 3,
                      }}
                    >
                      <Play size={11} color="#10B981" fill="#10B981" />
                      <Text style={{ color: '#10B981', fontSize: 10, fontWeight: '900' }}>Repetir</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        setEditingWorkout(workout);
                        setShowManualModal(true);
                      }}
                      style={{ padding: 4 }}
                    >
                      <Pencil size={16} color="#38BDF8" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleConfirmDelete(workout)}
                      style={{ padding: 4 }}
                    >
                      <Trash2 size={16} color="#EF4444" />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.metaRow}>
                  <View style={styles.metaItem}>
                    <Calendar size={13} color="#94A3B8" />
                    <Text style={styles.metaText}>{dateStr}</Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Clock size={13} color="#94A3B8" />
                    <Text style={styles.metaText}>{formatDurationMin(workout.durationMin)}</Text>
                  </View>
                  {avgWatts && (
                    <View style={styles.metaItem}>
                      <Zap size={13} color="#10B981" />
                      <Text style={styles.metaTextWatts}>{avgWatts} W avg</Text>
                    </View>
                  )}
                  {workout.heartRate?.avgHr && (
                    <View style={styles.metaItem}>
                      <Heart size={13} color="#EF4444" />
                      <Text style={styles.metaTextHr}>
                        {workout.heartRate.avgHr}
                        {workout.heartRate.maxHr ? ` / ${workout.heartRate.maxHr}` : ''} bpm
                      </Text>
                    </View>
                  )}
                  {workout.calories && (
                    <View style={styles.metaItem}>
                      <Flame size={13} color="#F59E0B" />
                      <Text style={[styles.metaText, { color: '#F59E0B' }]}>{workout.calories} kcal</Text>
                    </View>
                  )}
                </View>

                {workout.athleteNotes && (
                  <Text style={styles.notesText} numberOfLines={2}>"{workout.athleteNotes}"</Text>
                )}

                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: workout.coachFeedback ? '#10B981' : '#64748B' }}>
                    {workout.coachFeedback ? '💬 Toca para ver comentario del Coach y ejercicios' : 'Toca para ver ejercicios'}
                  </Text>
                  <ChevronRight size={15} color="#64748B" />
                </View>

                {/* Zonas de FC si existen */}
                {workout.heartRate?.timeInZ1Sec !== undefined && (
                  <View style={styles.zonesBarContainer}>
                    <Text style={styles.zonesLabel}>Distribución Zonas FC (Z1 - Z5):</Text>
                    <View style={styles.zonesBar}>
                      <View style={[styles.zoneSegment, { flex: 2, backgroundColor: '#38BDF8' }]} />
                      <View style={[styles.zoneSegment, { flex: 4, backgroundColor: '#10B981' }]} />
                      <View style={[styles.zoneSegment, { flex: 4, backgroundColor: '#F59E0B' }]} />
                      <View style={[styles.zoneSegment, { flex: 2, backgroundColor: '#EF4444' }]} />
                      <View style={[styles.zoneSegment, { flex: 1, backgroundColor: '#A855F7' }]} />
                    </View>
                  </View>
                )}
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {/* MODAL DETALLE DEL ENTRENAMIENTO (AL PULSAR) */}
      <Modal visible={selectedWorkout !== null} transparent animationType="fade">
        <View style={styles.detailOverlay}>
          <View style={styles.detailCard}>
            <View style={styles.detailHeader}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.detailTitle}>{selectedWorkout?.title}</Text>
                <Text style={styles.detailSub}>
                  {selectedWorkout?.scheduledDate} • {formatDurationMin(selectedWorkout?.durationMin)}
                  {selectedWorkout?.postRpe ? ` • RPE ${selectedWorkout.postRpe}/10` : ''}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedWorkout(null)} style={{ padding: 4 }}>
                <X size={20} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420 }}>
              {selectedWorkout?.athleteNotes && (
                <View style={styles.detailSection}>
                  <Text style={styles.detailLabel}>📝 TUS SENSACIONES / NOTAS</Text>
                  <Text style={styles.detailText}>"{selectedWorkout.athleteNotes}"</Text>
                </View>
              )}

              {selectedWorkout?.coachFeedback && (
                <View style={[styles.detailSection, { borderLeftWidth: 3, borderLeftColor: '#10B981' }]}>
                  <Text style={[styles.detailLabel, { color: '#10B981' }]}>💬 COMENTARIO DEL COACH</Text>
                  <Text style={styles.detailText}>{selectedWorkout.coachFeedback}</Text>
                </View>
              )}

              {selectedWorkout?.blocks?.map((blk, bIdx) => (
                <View key={blk.id || bIdx} style={styles.detailSection}>
                  <Text style={styles.detailLabel}>{blk.title.toUpperCase()}</Text>
                  {blk.sets.map((s, sIdx) => {
                    const w = s.actualWeightKg ?? s.targetWeightKg;
                    const r = s.actualReps ?? s.targetReps;
                    const d = s.actualDistanceM ?? s.targetDistanceM;
                    const dur = s.actualDurationSec ?? s.targetDurationSec;
                    const wat = s.actualWattsAvg ?? s.targetWatts;
                    const durTxt = dur ? `${Math.floor(dur / 60)}:${(dur % 60).toString().padStart(2, '0')}` : '';
                    return (
                      <Text key={s.id || sIdx} style={styles.detailSetLine}>
                        • {s.exerciseName}
                        {w ? ` — ${w} kg` : ''}
                        {r ? ` × ${r} reps` : ''}
                        {d ? ` • ${d} m` : ''}
                        {durTxt ? ` • ${durTxt}` : ''}
                        {wat ? ` • ${wat} W` : ''}
                      </Text>
                    );
                  })}
                </View>
              ))}
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.detailActionBtn, { backgroundColor: '#10B981', flex: 1.3 }]}
                onPress={() => {
                  if (!selectedWorkout) return;
                  const w = selectedWorkout;
                  setSelectedWorkout(null);
                  handleRepeat(w);
                }}
              >
                <Play size={14} color="#0F172A" fill="#0F172A" />
                <Text style={styles.detailActionText}>HACER DE NUEVO</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.detailActionBtn, { backgroundColor: '#38BDF8', flex: 1 }]}
                onPress={() => {
                  if (!selectedWorkout) return;
                  const w = selectedWorkout;
                  setSelectedWorkout(null);
                  setEditingWorkout(w);
                  setShowManualModal(true);
                }}
              >
                <Pencil size={14} color="#0F172A" />
                <Text style={styles.detailActionText}>EDITAR</Text>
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
  scrollList: {
    padding: 16,
    gap: 12,
  },
  emptyBox: {
    padding: 30,
    alignItems: 'center',
  },
  emptyText: {
    color: '#64748B',
    fontSize: 14,
  },
  workoutCard: {
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#F8FAFC',
    flex: 1,
  },
  rpeBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  rpeBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#F59E0B',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    alignItems: 'center',
    marginBottom: 8,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 12,
    color: '#94A3B8',
  },
  metaTextWatts: {
    fontSize: 12,
    fontWeight: '800',
    color: '#10B981',
  },
  metaTextHr: {
    fontSize: 12,
    fontWeight: '700',
    color: '#EF4444',
  },
  notesText: {
    fontSize: 12,
    color: '#CBD5E1',
    fontStyle: 'italic',
    backgroundColor: '#0F172A',
    padding: 8,
    borderRadius: 8,
    marginTop: 4,
  },
  zonesBarContainer: {
    marginTop: 10,
  },
  zonesLabel: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '700',
    marginBottom: 4,
  },
  zonesBar: {
    flexDirection: 'row',
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
  },
  zoneSegment: {
    height: '100%',
  },
  detailOverlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.85)',
    justifyContent: 'center',
    padding: 16,
  },
  detailCard: {
    backgroundColor: '#1E293B',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#334155',
  },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
    paddingBottom: 10,
  },
  detailTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#F8FAFC',
  },
  detailSub: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 2,
    fontWeight: '700',
  },
  detailSection: {
    backgroundColor: '#0F172A',
    borderRadius: 10,
    padding: 11,
    marginBottom: 10,
  },
  detailLabel: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#F59E0B',
    marginBottom: 5,
  },
  detailText: {
    fontSize: 13,
    color: '#E2E8F0',
    lineHeight: 19,
  },
  detailSetLine: {
    fontSize: 13,
    color: '#CBD5E1',
    marginBottom: 4,
    lineHeight: 18,
  },
  detailActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
  },
  detailActionText: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '900',
  },
});
