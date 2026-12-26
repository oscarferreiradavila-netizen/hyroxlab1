import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Calendar, Clock, Flame, Heart, Zap, Plus, Pencil, Trash2, Star, Play } from 'lucide-react-native';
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
              <View key={workout.id} style={styles.workoutCard}>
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
                  <Text style={styles.notesText}>"{workout.athleteNotes}"</Text>
                )}

                {workout.coachFeedback && (
                  <View
                    style={{
                      backgroundColor: '#0F172A',
                      borderLeftWidth: 3,
                      borderLeftColor: '#10B981',
                      padding: 10,
                      borderRadius: 8,
                      marginBottom: 8,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#10B981', marginBottom: 2 }}>
                      💬 FEEDBACK DEL COACH:
                    </Text>
                    <Text style={{ fontSize: 12, color: '#CBD5E1', lineHeight: 17 }}>
                      {workout.coachFeedback}
                    </Text>
                  </View>
                )}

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
              </View>
            );
          })
        )}
      </ScrollView>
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
});
