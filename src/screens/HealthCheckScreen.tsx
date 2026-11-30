import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  SafeAreaView,
} from 'react-native';
import { ShieldAlert, Check } from 'lucide-react-native';
import { useTrainingStore } from '../store/useTrainingStore';

export const LIMITATION_OPTIONS = [
  'Sin impacto articular (No correr / No saltos)',
  'Rodilla',
  'Hombro',
  'Lumbar / Espalda',
  'Tobillo',
  'Muñeca / Codo',
];

interface HealthCheckScreenProps {
  onDone?: () => void;
}

export const HealthCheckScreen: React.FC<HealthCheckScreenProps> = ({ onDone }) => {
  const { profile, updateProfile } = useTrainingStore();
  const [selected, setSelected] = useState<string[]>(
    profile.limitations && profile.limitations.length > 0
      ? profile.limitations
      : profile.noImpactEnforced
      ? ['Sin impacto articular (No correr / No saltos)']
      : []
  );
  const [customNote, setCustomNote] = useState(profile.customLimitationNote || '');

  const toggleLimitation = (item: string) => {
    if (selected.includes(item)) {
      setSelected(selected.filter((x) => x !== item));
    } else {
      setSelected([...selected, item]);
    }
  };

  const handleSave = async () => {
    const hasNoImpact = selected.includes('Sin impacto articular (No correr / No saltos)') ||
      selected.includes('Rodilla') ||
      selected.includes('Tobillo');

    await updateProfile({
      limitations: selected,
      customLimitationNote: customNote.trim(),
      noImpactEnforced: hasNoImpact,
      healthCheckCompleted: true,
    });
    onDone?.();
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerBox}>
          <View style={styles.iconCircle}>
            <ShieldAlert size={30} color="#0F172A" />
          </View>
          <Text style={styles.title}>ESTADO DE SALUD ({profile.name.toUpperCase()})</Text>
          <Text style={styles.subtitle}>
            Antes de empezar, cuéntale a tu Entrenador si tienes alguna limitación física o molestia. Podrás cambiarlo cuando quieras en Ajustes.
          </Text>
        </View>

        <View style={styles.optionsList}>
          {LIMITATION_OPTIONS.map((opt) => {
            const active = selected.includes(opt);
            return (
              <TouchableOpacity
                key={opt}
                style={[styles.optionCard, active && styles.optionCardActive]}
                onPress={() => toggleLimitation(opt)}
              >
                <Text style={[styles.optionText, active && styles.optionTextActive]}>{opt}</Text>
                <View style={[styles.checkCircle, active && styles.checkCircleActive]}>
                  {active && <Check size={16} color="#0F172A" strokeWidth={3} />}
                </View>
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            style={[styles.optionCard, selected.length === 0 && styles.optionCardNoneActive]}
            onPress={() => setSelected([])}
          >
            <Text style={[styles.optionText, selected.length === 0 && { color: '#10B981' }]}>
              Ninguna limitación (Entreno 100% libre)
            </Text>
            <View
              style={[
                styles.checkCircle,
                selected.length === 0 && { backgroundColor: '#10B981', borderColor: '#10B981' },
              ]}
            >
              {selected.length === 0 && <Check size={16} color="#0F172A" strokeWidth={3} />}
            </View>
          </TouchableOpacity>
        </View>

        <View style={styles.noteBox}>
          <Text style={styles.noteLabel}>OTRA LIMITACIÓN O DETALLE MÉDICO (OPCIONAL):</Text>
          <TextInput
            style={styles.noteInput}
            value={customNote}
            onChangeText={setCustomNote}
            placeholder="Ej: Menisco operado, evitar peso por encima de la cabeza..."
            placeholderTextColor="#64748B"
            multiline
          />
        </View>

        <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
          <Text style={styles.saveBtnText}>GUARDAR Y CONTINUAR</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  content: {
    padding: 20,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: 40,
  },
  headerBox: {
    alignItems: 'center',
    marginBottom: 24,
    marginTop: 10,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: '#F8FAFC',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  optionsList: {
    gap: 10,
    marginBottom: 18,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1E293B',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#334155',
  },
  optionCardActive: {
    borderColor: '#F59E0B',
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
  },
  optionCardNoneActive: {
    borderColor: '#10B981',
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
  },
  optionText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#E2E8F0',
    flex: 1,
    paddingRight: 10,
  },
  optionTextActive: {
    color: '#F59E0B',
    fontWeight: '800',
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#475569',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleActive: {
    backgroundColor: '#F59E0B',
    borderColor: '#F59E0B',
  },
  noteBox: {
    marginBottom: 20,
  },
  noteLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94A3B8',
    marginBottom: 6,
  },
  noteInput: {
    backgroundColor: '#1E293B',
    color: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#334155',
    minHeight: 72,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  saveBtn: {
    backgroundColor: '#10B981',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '900',
  },
});
