import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
} from 'react-native';
import { Sparkles, Send, Play, Dumbbell, Zap, CheckCircle2, Clock, ShieldAlert, Camera, X } from 'lucide-react-native';
import { useTrainingStore } from '../store/useTrainingStore';
import { askGeminiCoach, testGeminiConnection } from '../services/geminiCoach';
import { showAlert } from '../utils/alert';
import {
  generateCombinedWorkout,
  generateInitialAssessmentWorkout,
  generateMonthlyImprovementTestWorkout,
  generateHyroxHalfSimTestWorkout,
  generateHyroxPftTestWorkout,
  generateRow2000mTestWorkout,
  generateBikeFtp20TestWorkout,
  generateSwimCssTestWorkout,
} from '../services/workoutGenerator';
import { Workout, TrainingModality } from '../types/training';
import { WorkoutWhiteboard } from '../components/WorkoutWhiteboard';
import { normalizeWorkout } from '../utils/workoutNormalizer';

const MODALITY_OPTIONS: { key: TrainingModality; label: string; emoji: string }[] = [
  { key: 'bike_erg', label: 'Bici', emoji: '🚴' },
  { key: 'rowing', label: 'Remo', emoji: '🚣' },
  { key: 'crossfit_no_impact', label: 'CrossFit', emoji: '🏋️' },
  { key: 'hyrox_adapted', label: 'Hyrox', emoji: '⚡' },
  { key: 'swimming', label: 'Nadar', emoji: '🏊' },
  { key: 'running', label: 'Carrera', emoji: '🏃' },
  { key: 'strength', label: 'Pesas', emoji: '💪' },
];

interface TodayScreenProps {
  onStartWorkout: (workout: Workout) => void;
}

export const TodayScreen: React.FC<TodayScreenProps> = ({ onStartWorkout }) => {
  const { profile, workouts, statEntries, records, chatHistory, addChatMessage, setActiveWorkout, updateProfile, logManualWorkout } = useTrainingStore();
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedDuration, setSelectedDuration] = useState<number>(45);
  const [customDurationText, setCustomDurationText] = useState<string>('45');
  const [selectedModalities, setSelectedModalities] = useState<TrainingModality[]>(['hyrox_adapted']);
  const [proposedWorkout, setProposedWorkout] = useState<Workout | null>(null);
  const [coachNote, setCoachNote] = useState<string>('');
  const [variantCounter, setVariantCounter] = useState<number>(0);
  const [showQuickKeyInput, setShowQuickKeyInput] = useState(false);
  const [quickKeyText, setQuickKeyText] = useState(profile.geminiApiKey || '');
  const [isTestingKey, setIsTestingKey] = useState(false);
  const [isGeneratingAiBoard, setIsGeneratingAiBoard] = useState(false);
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const scrollViewRef = useRef<ScrollView>(null);

  const handleSaveQuickKey = async () => {
    const clean = quickKeyText.trim();
    setIsTestingKey(true);
    await updateProfile({ geminiApiKey: clean });
    const res = await testGeminiConnection(clean);
    setIsTestingKey(false);
    if (res.ok) {
      setShowQuickKeyInput(false);
      showAlert('✅ Entrenador IA Enlazado', res.message);
    } else {
      showAlert('❌ No se pudo enlazar', res.message);
    }
  };

  useEffect(() => {
    if (!proposedWorkout) {
      if (!profile.assessmentCompleted) {
        setProposedWorkout(generateInitialAssessmentWorkout(profile));
        setCoachNote(
          `¡Hola ${profile.name}! Antes de empezar las semanas progresivas, completa este Test Inicial para que calcule tu nivel real y tus vatios/pesos base.`
        );
      } else {
        setProposedWorkout(
          generateCombinedWorkout(selectedModalities, selectedDuration, 'normal', profile, workouts, statEntries)
        );
        setCoachNote(
          `Semana ${profile.progressionWeek || 1} (${(profile.fitnessLevel || 'intermedio').toUpperCase()}). Sesión sin impacto adaptada a tus marcas.`
        );
      }
    }
  }, [profile.name]);

  const durationQuickOptions = [20, 30, 45, 60, 90];

  const handleToggleModality = (mod: TrainingModality) => {
    const exists = selectedModalities.includes(mod);
    let next: TrainingModality[];
    if (exists) {
      if (selectedModalities.length === 1) return; // Mantener al menos 1 seleccionada
      next = selectedModalities.filter((m) => m !== mod);
    } else {
      next = [...selectedModalities, mod];
    }
    setSelectedModalities(next);
    const workout = generateCombinedWorkout(next, selectedDuration, 'normal', profile, workouts, statEntries);
    setProposedWorkout(workout);
    setCoachNote(`Entreno personalizado para ${next.length > 1 ? 'combinar disciplinas' : 'tu sesión'} en Semana ${profile.progressionWeek || 1}.`);
  };

  const generateWithAiIfConnected = async (
    mods: TrainingModality[],
    mins: number,
    isVariation = false
  ) => {
    // Primero ponemos una base rápida y si hay clave IA la mejoramos en vivo con la IA
    const localWorkout = generateCombinedWorkout(mods, mins, 'normal', profile, workouts, statEntries);
    setProposedWorkout(localWorkout);

    if (!profile.geminiApiKey || profile.geminiApiKey.trim() === '') {
      setCoachNote(
        isVariation
          ? `Nueva variación generada. Mantén la técnica limpia y cero impacto.`
          : `Semana ${profile.progressionWeek || 1} (${(profile.fitnessLevel || 'intermedio').toUpperCase()}). Sesión adaptada a tus marcas.`
      );
      return;
    }

    setIsGeneratingAiBoard(true);
    setCoachNote('🧠 Tu Entrenador IA está diseñando una sesión única para ti en la pizarra...');

    const modNames = mods
      .map((m) => MODALITY_OPTIONS.find((o) => o.key === m)?.label || m)
      .join(' + ');

    const prompt = isVariation
      ? `Créame un entrenamiento VARIADO y DISTINTO al anterior ("${proposedWorkout?.title || ''}") combinando: ${modNames} para exactamente ${mins} minutos. Incluye el bloque JSON completo al final para ponerlo en mi pizarra.`
      : `Créame un entrenamiento personalizado como mi entrenador personal combinando: ${modNames} para exactamente ${mins} minutos, teniendo en cuenta mi historial y marcas. Incluye el bloque JSON completo al final para ponerlo en mi pizarra.`;

    try {
      const response = await askGeminiCoach(prompt, profile, workouts, chatHistory, statEntries, records);
      if (response.workout) {
        setProposedWorkout(response.workout);
      }
      setCoachNote(response.text);
    } catch {
      setCoachNote(`Sesión de ${modNames} (${mins} min) preparada para hoy.`);
    } finally {
      setIsGeneratingAiBoard(false);
    }
  };

  const handleQuickDuration = (min: number) => {
    setSelectedDuration(min);
    setCustomDurationText(min.toString());
    generateWithAiIfConnected(selectedModalities, min, false);
  };

  const handleRegenerateWhiteboard = () => {
    const nextSeed = variantCounter + 1;
    setVariantCounter(nextSeed);
    generateWithAiIfConnected(selectedModalities, selectedDuration, true);
  };

  const handlePickImage = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      showAlert('Disponible en la Web App', 'Abre HyroxLab en Safari/Chrome para subir fotos desde la galería o cámara.');
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (ev: any) => {
      const file = ev?.target?.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        if (!dataUrl) return;
        const img = new window.Image();
        img.onload = () => {
          const maxW = 1024;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            setAttachedImage(canvas.toDataURL('image/jpeg', 0.72));
          } else {
            setAttachedImage(dataUrl);
          }
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    };
    input.click();
  };

  const handleSendMessage = async () => {
    if (!inputText.trim() && !attachedImage) return;

    const imageToSend = attachedImage;
    const userText = inputText.trim() || 'Lee esta foto y créame exactamente este entrenamiento.';
    setInputText('');
    setAttachedImage(null);

    // Agregar mensaje del usuario
    await addChatMessage({
      id: 'msg_' + Date.now(),
      sender: 'user',
      text: imageToSend ? `📷 [Foto adjunta] ${userText}` : userText,
      timestamp: new Date().toISOString(),
    });

    setIsLoading(true);
    setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);

    try {
      const response = await askGeminiCoach(
        userText,
        profile,
        workouts,
        chatHistory,
        statEntries,
        records,
        imageToSend || undefined
      );

      await addChatMessage({
        id: 'msg_' + Date.now(),
        sender: 'coach',
        text: response.text,
        timestamp: new Date().toISOString(),
        suggestedWorkout: response.workout,
      });

      if (response.workout) {
        setProposedWorkout(response.workout);
        setCoachNote(response.text);
      }
      setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 150);
    } catch (e: any) {
      console.warn('Error in coach communication:', e);
      await addChatMessage({
        id: 'msg_err_' + Date.now(),
        sender: 'coach',
        text: `Hubo un problema al conectar con la IA (${e?.message || 'error de red'}). Inténtalo de nuevo.`,
        timestamp: new Date().toISOString(),
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleAcceptWorkout = async (workout: Workout) => {
    const activeCopy = normalizeWorkout({
      ...workout,
      status: 'in_progress',
    });
    await setActiveWorkout(activeCopy);
    onStartWorkout(activeCopy);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Cabecera */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>HOLA, {profile.name.toUpperCase()}</Text>
            <Text style={styles.subGreeting}>
              {profile.assessmentCompleted
                ? `Nivel: ${(profile.fitnessLevel || 'intermedio').toUpperCase()} • Semana ${profile.progressionWeek || 1} de Progresión`
                : 'Tu Entrenador Personal (Evaluación Inicial)'}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.badgeZeroImpact}
            onPress={() => updateProfile({ healthCheckCompleted: false })}
          >
            <ShieldAlert size={14} color="#F59E0B" />
            <Text style={styles.badgeZeroImpactText}>
              {profile.limitations && profile.limitations.length > 0
                ? `${profile.limitations.length} LIMITACIÓN(ES) ✏️`
                : profile.noImpactEnforced
                ? 'NO IMPACTO ✏️'
                : 'SIN LIMITACIONES ✏️'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* AVISO AUTOMÁTICO PRIMERA SEMANA DEL MES: TESTS DE MEJORA + TEST HYROX */}
        {(() => {
          const now = new Date();
          const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
          const isFirstWeek = now.getDate() <= 7;
          const alreadyDone = profile.lastMonthlyTestCompletedMonth === currentMonthKey;
          const dismissed = profile.monthlyTestDismissedMonth === currentMonthKey;
          if (!isFirstWeek || alreadyDone || dismissed) return null;

          return (
            <View
              style={{
                backgroundColor: '#1E293B',
                borderRadius: 16,
                padding: 15,
                marginBottom: 18,
                borderWidth: 2,
                borderColor: '#F59E0B',
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: '900', color: '#F59E0B', marginBottom: 5 }}>
                🎯 PRIMERA SEMANA DEL MES — TESTS DE MEJORA
              </Text>
              <Text style={{ fontSize: 12.5, color: '#E2E8F0', lineHeight: 18, marginBottom: 12 }}>
                Es la primera semana del mes ({currentMonthKey}). Haz tus tests para comparar tu evolución mes a mes en Hyrox, carrera, ergómetros y fuerza:
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                <TouchableOpacity
                  style={{
                    flexBasis: '48%',
                    flexGrow: 1,
                    backgroundColor: '#F59E0B',
                    paddingVertical: 10,
                    paddingHorizontal: 6,
                    borderRadius: 10,
                    alignItems: 'center',
                  }}
                  onPress={() => handleAcceptWorkout(generateHyroxHalfSimTestWorkout(profile))}
                >
                  <Text style={{ color: '#0F172A', fontWeight: '900', fontSize: 11, textAlign: 'center' }}>
                    ⚡ HYROX HALF-SIM
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{
                    flexBasis: '48%',
                    flexGrow: 1,
                    backgroundColor: '#10B981',
                    paddingVertical: 10,
                    paddingHorizontal: 6,
                    borderRadius: 10,
                    alignItems: 'center',
                  }}
                  onPress={() => handleAcceptWorkout(generateHyroxPftTestWorkout(profile))}
                >
                  <Text style={{ color: '#0F172A', fontWeight: '900', fontSize: 11, textAlign: 'center' }}>
                    🏅 HYROX PFT
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{
                    flexBasis: '31%',
                    flexGrow: 1,
                    backgroundColor: '#38BDF8',
                    paddingVertical: 9,
                    paddingHorizontal: 6,
                    borderRadius: 10,
                    alignItems: 'center',
                  }}
                  onPress={() => handleAcceptWorkout(generateRow2000mTestWorkout(profile))}
                >
                  <Text style={{ color: '#0F172A', fontWeight: '900', fontSize: 10.5, textAlign: 'center' }}>
                    🚣 REMO 2.000m
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{
                    flexBasis: '31%',
                    flexGrow: 1,
                    backgroundColor: '#38BDF8',
                    paddingVertical: 9,
                    paddingHorizontal: 6,
                    borderRadius: 10,
                    alignItems: 'center',
                  }}
                  onPress={() => handleAcceptWorkout(generateBikeFtp20TestWorkout(profile))}
                >
                  <Text style={{ color: '#0F172A', fontWeight: '900', fontSize: 10.5, textAlign: 'center' }}>
                    🚴 BICI FTP 20'
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{
                    flexBasis: '31%',
                    flexGrow: 1,
                    backgroundColor: '#38BDF8',
                    paddingVertical: 9,
                    paddingHorizontal: 6,
                    borderRadius: 10,
                    alignItems: 'center',
                  }}
                  onPress={() => handleAcceptWorkout(generateSwimCssTestWorkout())}
                >
                  <Text style={{ color: '#0F172A', fontWeight: '900', fontSize: 10.5, textAlign: 'center' }}>
                    🏊 NATACIÓN CSS
                  </Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                style={{ alignItems: 'center', paddingVertical: 4 }}
                onPress={() => updateProfile({ monthlyTestDismissedMonth: currentMonthKey })}
              >
                <Text style={{ color: '#94A3B8', fontSize: 11.5, fontWeight: '700' }}>
                  Recordármelo el mes que viene
                </Text>
              </TouchableOpacity>
            </View>
          );
        })()}

        {/* ACCESO RÁPIDO A TESTS OFICIALES DE MEJORA (CUALQUIER DÍA) */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TouchableOpacity
              style={{
                backgroundColor: '#1E293B',
                borderWidth: 1,
                borderColor: '#F59E0B',
                paddingVertical: 8,
                paddingHorizontal: 11,
                borderRadius: 10,
              }}
              onPress={() => handleAcceptWorkout(generateHyroxHalfSimTestWorkout(profile))}
            >
              <Text style={{ color: '#F59E0B', fontWeight: '800', fontSize: 11.5 }}>
                ⚡ Half-Sim
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{
                backgroundColor: '#1E293B',
                borderWidth: 1,
                borderColor: '#10B981',
                paddingVertical: 8,
                paddingHorizontal: 11,
                borderRadius: 10,
              }}
              onPress={() => handleAcceptWorkout(generateHyroxPftTestWorkout(profile))}
            >
              <Text style={{ color: '#10B981', fontWeight: '800', fontSize: 11.5 }}>
                🏅 HYROX PFT
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{
                backgroundColor: '#1E293B',
                borderWidth: 1,
                borderColor: '#38BDF8',
                paddingVertical: 8,
                paddingHorizontal: 11,
                borderRadius: 10,
              }}
              onPress={() => handleAcceptWorkout(generateRow2000mTestWorkout(profile))}
            >
              <Text style={{ color: '#38BDF8', fontWeight: '800', fontSize: 11.5 }}>
                🚣 Remo 2.000m
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{
                backgroundColor: '#1E293B',
                borderWidth: 1,
                borderColor: '#38BDF8',
                paddingVertical: 8,
                paddingHorizontal: 11,
                borderRadius: 10,
              }}
              onPress={() => handleAcceptWorkout(generateBikeFtp20TestWorkout(profile))}
            >
              <Text style={{ color: '#38BDF8', fontWeight: '800', fontSize: 11.5 }}>
                🚴 Bici FTP 20'
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{
                backgroundColor: '#1E293B',
                borderWidth: 1,
                borderColor: '#38BDF8',
                paddingVertical: 8,
                paddingHorizontal: 11,
                borderRadius: 10,
              }}
              onPress={() => handleAcceptWorkout(generateSwimCssTestWorkout())}
            >
              <Text style={{ color: '#38BDF8', fontWeight: '800', fontSize: 11.5 }}>
                🏊 Natación CSS
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{
                backgroundColor: '#1E293B',
                borderWidth: 1,
                borderColor: '#94A3B8',
                paddingVertical: 8,
                paddingHorizontal: 11,
                borderRadius: 10,
              }}
              onPress={() => handleAcceptWorkout(generateMonthlyImprovementTestWorkout(profile))}
            >
              <Text style={{ color: '#CBD5E1', fontWeight: '800', fontSize: 11.5 }}>
                📊 Completo
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        {/* TEST DE NIVEL INICIAL DEL ENTRENADOR PERSONAL */}
        {!profile.assessmentCompleted && (
          <View
            style={{
              backgroundColor: '#1E293B',
              borderRadius: 16,
              padding: 16,
              marginBottom: 20,
              borderWidth: 1.5,
              borderColor: '#38BDF8',
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: '900', color: '#38BDF8', marginBottom: 6 }}>
              🎯 PASO 1: TEST INICIAL DE NIVEL (ENTRENADOR PERSONAL)
            </Text>
            <Text style={{ fontSize: 13, color: '#CBD5E1', lineHeight: 19, marginBottom: 12 }}>
              Antes de diseñarte entrenamientos progresivos, necesito medir tu nivel real en Bici, Remo y Fuerza sin impacto. Al completarlo, ajustaré tus vatios, pesos y semanas automáticamente.
            </Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={{
                  flex: 2,
                  backgroundColor: '#38BDF8',
                  paddingVertical: 12,
                  borderRadius: 10,
                  alignItems: 'center',
                }}
                onPress={() => {
                  const testWorkout = generateInitialAssessmentWorkout(profile);
                  handleAcceptWorkout(testWorkout);
                }}
              >
                <Text style={{ color: '#0F172A', fontWeight: '900', fontSize: 13 }}>
                  INICIAR TEST DE NIVEL
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{
                  flex: 1,
                  backgroundColor: '#0F172A',
                  paddingVertical: 12,
                  borderRadius: 10,
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: '#334155',
                }}
                onPress={() => updateProfile({ assessmentCompleted: true, fitnessLevel: 'intermedio', progressionWeek: 1 })}
              >
                <Text style={{ color: '#94A3B8', fontWeight: '700', fontSize: 12 }}>
                  Saltar Test
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Selector de Partes / Modalidades del Entrenamiento */}
        <View style={styles.quickDurationContainer}>
          <Text style={styles.sectionLabel}>¿QUÉ PARTES QUIERES HACER HOY? (ELIGE UNA O VARIAS)</Text>
          <View style={styles.modalitiesGrid}>
            {MODALITY_OPTIONS.map((opt) => {
              const isSelected = selectedModalities.includes(opt.key);
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.modalityChip, isSelected && styles.modalityChipActive]}
                  onPress={() => handleToggleModality(opt.key)}
                >
                  <Text style={styles.modalityEmoji}>{opt.emoji}</Text>
                  <Text style={[styles.modalityText, isSelected && styles.modalityTextActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Selector Rápido de Tiempo */}
        <View style={styles.quickDurationContainer}>
          <Text style={styles.sectionLabel}>¿CUÁNTO TIEMPO TIENES HOY?</Text>
          <View style={styles.durationButtonsRow}>
            {durationQuickOptions.map((min) => {
              const isSelected = selectedDuration === min;
              return (
                <TouchableOpacity
                  key={min}
                  style={[styles.durationButton, isSelected && styles.durationButtonActive]}
                  onPress={() => handleQuickDuration(min)}
                >
                  <Clock size={16} color={isSelected ? '#0F172A' : '#94A3B8'} />
                  <Text style={[styles.durationButtonText, isSelected && styles.durationButtonTextActive]}>
                    {min} min
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.customDurationRow}>
            <Text style={styles.customDurationLabel}>Tiempo exacto (min):</Text>
            <TextInput
              style={styles.customDurationInput}
              value={customDurationText}
              onChangeText={setCustomDurationText}
              keyboardType="numeric"
              placeholder="Ej: 50"
              placeholderTextColor="#64748B"
              maxLength={3}
            />
            <TouchableOpacity
              style={styles.customDurationApplyBtn}
              onPress={() => {
                const mins = parseInt(customDurationText, 10);
                if (mins > 0) {
                  handleQuickDuration(mins);
                }
              }}
            >
              <Text style={styles.customDurationApplyText}>Generar</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* PIZARRA DEL ENTRENADOR PERSONAL */}
        {proposedWorkout && (
          <WorkoutWhiteboard
            workout={proposedWorkout}
            athleteName={profile.name}
            coachNote={coachNote}
            isGenerating={isGeneratingAiBoard}
            onStartWorkout={handleAcceptWorkout}
            onRegenerate={handleRegenerateWhiteboard}
          />
        )}

        {/* Chat con el Entrenador IA */}
        <View style={styles.chatSection}>
          <View style={[styles.chatHeader, { justifyContent: 'space-between' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Sparkles size={18} color="#10B981" />
              <Text style={styles.chatHeaderTitle}>
                {profile.geminiApiKey ? '🟢 Entrenador IA Activo' : '🟡 Entrenador Local'}
              </Text>
            </View>
            <TouchableOpacity
              style={{
                backgroundColor: '#1E293B',
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: profile.geminiApiKey ? '#10B981' : '#F59E0B',
              }}
              onPress={() => {
                setQuickKeyText(profile.geminiApiKey || '');
                setShowQuickKeyInput((v) => !v);
              }}
            >
              <Text style={{ color: profile.geminiApiKey ? '#10B981' : '#F59E0B', fontSize: 11, fontWeight: '800' }}>
                {profile.geminiApiKey ? '🔑 Cambiar Clave' : '🔑 Enlazar IA'}
              </Text>
            </TouchableOpacity>
          </View>

          {showQuickKeyInput && (
            <View
              style={{
                backgroundColor: '#1E293B',
                padding: 12,
                borderRadius: 12,
                marginBottom: 12,
                borderWidth: 1,
                borderColor: '#38BDF8',
                gap: 8,
              }}
            >
              <Text style={{ color: '#E2E8F0', fontSize: 12, fontWeight: '700' }}>
                Pega tu clave de Groq (gsk_...) o Gemini (AIza...):
              </Text>
              <TextInput
                style={{
                  backgroundColor: '#0F172A',
                  color: '#F8FAFC',
                  padding: 10,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: '#334155',
                  fontSize: 13,
                }}
                value={quickKeyText}
                onChangeText={setQuickKeyText}
                placeholder="gsk_... o AIza..."
                placeholderTextColor="#64748B"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity
                style={{
                  backgroundColor: '#10B981',
                  paddingVertical: 10,
                  borderRadius: 8,
                  alignItems: 'center',
                }}
                onPress={handleSaveQuickKey}
                disabled={isTestingKey}
              >
                <Text style={{ color: '#0F172A', fontWeight: '900', fontSize: 13 }}>
                  {isTestingKey ? 'ENLAZANDO...' : 'ENLAZAR Y PROBAR IA'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.messagesList}>
            {chatHistory.slice(-4).map((msg) => {
              const isCoach = msg.sender === 'coach';
              return (
                <View
                  key={msg.id}
                  style={[styles.messageBubble, isCoach ? styles.coachBubble : styles.userBubble]}
                >
                  <Text style={[styles.messageSender, isCoach && styles.coachSender]}>
                    {isCoach ? 'ENTRENADOR' : 'TÚ'}
                  </Text>
                  <Text style={styles.messageText}>{msg.text}</Text>
                  {isCoach && msg.suggestedWorkout && (
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                      <TouchableOpacity
                        style={{
                          flex: 1,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 5,
                          backgroundColor: '#F59E0B',
                          paddingVertical: 8,
                          borderRadius: 8,
                        }}
                        onPress={() => handleAcceptWorkout(msg.suggestedWorkout!)}
                      >
                        <Play size={13} color="#0F172A" fill="#0F172A" />
                        <Text style={{ color: '#0F172A', fontSize: 11.5, fontWeight: '900' }}>
                          EMPEZAR AHORA
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{
                          flex: 1,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 5,
                          backgroundColor: '#10B981',
                          paddingVertical: 8,
                          borderRadius: 8,
                        }}
                        onPress={async () => {
                          const w = msg.suggestedWorkout!;
                          await logManualWorkout({
                            ...w,
                            id: 'log_ai_' + Date.now(),
                            status: 'completed',
                            actualDurationSec: w.actualDurationSec || (w.durationMin ? w.durationMin * 60 : undefined),
                            completedAt: new Date().toISOString(),
                          });
                          showAlert(
                            '📊 Guardado en Estadísticas',
                            `"${w.title}" (${w.scheduledDate}) se ha guardado en tu Historial y sus marcas ya cuentan en Estadísticas.`
                          );
                        }}
                      >
                        <CheckCircle2 size={13} color="#0F172A" />
                        <Text style={{ color: '#0F172A', fontSize: 11.5, fontWeight: '900' }}>
                          A ESTADÍSTICAS
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })}
            {isLoading && (
              <View style={[styles.messageBubble, styles.coachBubble, styles.loadingBubble]}>
                <ActivityIndicator size="small" color="#10B981" />
                <Text style={styles.loadingText}>Ajustando vatios y descansos...</Text>
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Vista previa de foto adjunta */}
      {attachedImage && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: '#1E293B',
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderTopWidth: 1,
            borderTopColor: '#334155',
            gap: 10,
          }}
        >
          <Image
            source={{ uri: attachedImage }}
            style={{ width: 46, height: 46, borderRadius: 8, borderWidth: 1, borderColor: '#F59E0B' }}
          />
          <Text style={{ flex: 1, color: '#E2E8F0', fontSize: 12.5, fontWeight: '700' }}>
            📷 Foto lista para crear el entrenamiento
          </Text>
          <TouchableOpacity onPress={() => setAttachedImage(null)} style={{ padding: 4 }}>
            <X size={18} color="#94A3B8" />
          </TouchableOpacity>
        </View>
      )}

      {/* Input de Chat */}
      <View style={styles.inputContainer}>
        <TouchableOpacity
          style={{
            backgroundColor: attachedImage ? '#F59E0B' : '#1E293B',
            width: 42,
            height: 42,
            borderRadius: 21,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1,
            borderColor: attachedImage ? '#F59E0B' : '#334155',
          }}
          onPress={handlePickImage}
        >
          <Camera size={19} color={attachedImage ? '#0F172A' : '#38BDF8'} />
        </TouchableOpacity>
        <TextInput
          style={styles.textInput}
          placeholder="Escribe o sube una foto 📷 del entreno..."
          placeholderTextColor="#64748B"
          value={inputText}
          onChangeText={setInputText}
          onSubmitEditing={handleSendMessage}
          returnKeyType="send"
        />
        <TouchableOpacity
          style={[styles.sendButton, !inputText.trim() && !attachedImage && styles.sendButtonDisabled]}
          onPress={handleSendMessage}
          disabled={(!inputText.trim() && !attachedImage) || isLoading}
        >
          <Send size={18} color="#0F172A" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
    marginTop: 8,
  },
  greeting: {
    fontSize: 22,
    fontWeight: '900',
    color: '#F8FAFC',
    letterSpacing: 0.5,
  },
  subGreeting: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 2,
  },
  badgeZeroImpact: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#F59E0B',
    gap: 4,
  },
  badgeZeroImpactText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#F59E0B',
  },
  quickDurationContainer: {
    marginBottom: 20,
  },
  modalitiesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  modalityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#334155',
    gap: 6,
    minWidth: '30%',
    flexGrow: 1,
    justifyContent: 'center',
  },
  modalityChipActive: {
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
    borderColor: '#F59E0B',
  },
  modalityEmoji: {
    fontSize: 16,
  },
  modalityText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#94A3B8',
  },
  modalityTextActive: {
    color: '#F59E0B',
    fontWeight: '900',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748B',
    marginBottom: 10,
    letterSpacing: 0.5,
  },
  durationButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  durationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E293B',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    gap: 6,
    flex: 1,
    marginHorizontal: 3,
    borderWidth: 1,
    borderColor: '#334155',
  },
  durationButtonActive: {
    backgroundColor: '#F59E0B',
    borderColor: '#F59E0B',
  },
  durationButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#94A3B8',
  },
  durationButtonTextActive: {
    color: '#0F172A',
  },
  customDurationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    backgroundColor: '#1E293B',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    gap: 10,
  },
  customDurationLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#94A3B8',
    flex: 1,
  },
  customDurationInput: {
    backgroundColor: '#0F172A',
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '800',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#475569',
    width: 72,
    textAlign: 'center',
  },
  customDurationApplyBtn: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
  },
  customDurationApplyText: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '900',
  },
  workoutProposalCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
  },
  proposalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
    paddingBottom: 10,
  },
  proposalHeaderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  proposalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#F8FAFC',
    flexShrink: 1,
  },
  proposalDuration: {
    fontSize: 13,
    fontWeight: '900',
    color: '#F59E0B',
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  proposalBlocksContainer: {
    gap: 12,
    marginBottom: 16,
  },
  blockRow: {
    backgroundColor: '#0F172A',
    padding: 12,
    borderRadius: 10,
  },
  blockTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#38BDF8',
    marginBottom: 4,
  },
  blockInstructions: {
    fontSize: 12,
    color: '#94A3B8',
    marginBottom: 8,
    fontStyle: 'italic',
  },
  setPreviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3,
  },
  setPreviewExercise: {
    fontSize: 13,
    color: '#E2E8F0',
    flex: 1,
  },
  setPreviewTargetBadge: {
    flexDirection: 'row',
    backgroundColor: '#1E293B',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  wattsHighlight: {
    fontSize: 12,
    fontWeight: '800',
    color: '#10B981',
  },
  weightHighlight: {
    fontSize: 12,
    fontWeight: '800',
    color: '#F59E0B',
  },
  distHighlight: {
    fontSize: 12,
    fontWeight: '700',
    color: '#38BDF8',
  },
  repsHighlight: {
    fontSize: 12,
    fontWeight: '700',
    color: '#CBD5E1',
  },
  moreSetsText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 4,
  },
  startWorkoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10B981',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  startWorkoutButtonText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: 0.5,
  },
  chatSection: {
    marginBottom: 10,
  },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  chatHeaderTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#10B981',
  },
  messagesList: {
    gap: 10,
  },
  messageBubble: {
    padding: 12,
    borderRadius: 12,
  },
  coachBubble: {
    backgroundColor: '#1E293B',
    borderLeftWidth: 3,
    borderLeftColor: '#10B981',
  },
  userBubble: {
    backgroundColor: '#334155',
    alignSelf: 'flex-end',
    maxWidth: '85%',
  },
  coachSender: {
    color: '#10B981',
  },
  messageSender: {
    fontSize: 10,
    fontWeight: '900',
    color: '#94A3B8',
    marginBottom: 4,
    letterSpacing: 0.5,
  },
  messageText: {
    fontSize: 13,
    color: '#F1F5F9',
    lineHeight: 18,
  },
  loadingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 12,
    color: '#94A3B8',
  },
  inputContainer: {
    flexDirection: 'row',
    padding: 12,
    backgroundColor: '#1E293B',
    borderTopWidth: 1,
    borderTopColor: '#334155',
    alignItems: 'center',
    gap: 10,
  },
  textInput: {
    flex: 1,
    backgroundColor: '#0F172A',
    color: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    fontSize: 14,
  },
  sendButton: {
    backgroundColor: '#10B981',
    padding: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#475569',
  },
});
