import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Sparkles, Dumbbell, CalendarDays, History, BarChart2, Settings, RotateCcw, X } from 'lucide-react-native';
import { useTrainingStore } from './src/store/useTrainingStore';
import { TodayScreen } from './src/screens/TodayScreen';
import { WorkoutScreen } from './src/screens/WorkoutScreen';
import { CalendarScreen } from './src/screens/CalendarScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { StatsScreen } from './src/screens/StatsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { UserSelectionScreen } from './src/screens/UserSelectionScreen';
import { HealthCheckScreen } from './src/screens/HealthCheckScreen';
import { Workout } from './src/types/training';

type Tab = 'today' | 'workout' | 'calendar' | 'history' | 'stats' | 'settings';

export default function App() {
  const [currentTab, setCurrentTab] = useState<Tab>('today');
  const { isLoaded, loadState, activeUserId, profile, lastDeletedItem, undoLastDelete, dismissLastDeleted } = useTrainingStore();

  useEffect(() => {
    loadState();
  }, []);

  const handleStartWorkout = (workout: Workout) => {
    setCurrentTab('workout');
  };

  if (!isLoaded) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#F59E0B" />
        <Text style={styles.loadingText}>Cargando HyroxLab...</Text>
      </View>
    );
  }

  if (!activeUserId) {
    return <UserSelectionScreen />;
  }

  if (!profile.healthCheckCompleted) {
    return <HealthCheckScreen />;
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" backgroundColor="#0F172A" />

      {/* CUERPO PRINCIPAL SEGÚN PESTAÑA */}
      <View style={styles.content}>
        {currentTab === 'today' && <TodayScreen onStartWorkout={handleStartWorkout} />}
        {currentTab === 'workout' && <WorkoutScreen onBackToToday={() => setCurrentTab('today')} />}
        {currentTab === 'calendar' && <CalendarScreen onStartWorkout={handleStartWorkout} />}
        {currentTab === 'history' && <HistoryScreen onRepeatWorkout={handleStartWorkout} />}
        {currentTab === 'stats' && <StatsScreen onStartWorkout={handleStartWorkout} />}
        {currentTab === 'settings' && <SettingsScreen />}
      </View>

      {/* BARRA FLOTANTE PARA DESHACER BORRADO */}
      {lastDeletedItem && (
        <View style={styles.undoBanner}>
          <Text style={styles.undoBannerText} numberOfLines={1}>
            Borrado: {lastDeletedItem.label}
          </Text>
          <TouchableOpacity style={styles.undoButton} onPress={undoLastDelete}>
            <RotateCcw size={14} color="#0F172A" />
            <Text style={styles.undoButtonText}>VOLVER ATRÁS</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.undoCloseBtn} onPress={dismissLastDeleted}>
            <X size={16} color="#94A3B8" />
          </TouchableOpacity>
        </View>
      )}

      {/* BARRA DE NAVEGACIÓN INFERIOR (ESTILO GYM) */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabItem, currentTab === 'today' && styles.tabItemActive]}
          onPress={() => setCurrentTab('today')}
        >
          <Sparkles size={20} color={currentTab === 'today' ? '#F59E0B' : '#64748B'} />
          <Text style={[styles.tabLabel, currentTab === 'today' && styles.tabLabelActive]}>
            Hoy
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, currentTab === 'workout' && styles.tabItemActive]}
          onPress={() => setCurrentTab('workout')}
        >
          <Dumbbell size={20} color={currentTab === 'workout' ? '#F59E0B' : '#64748B'} />
          <Text style={[styles.tabLabel, currentTab === 'workout' && styles.tabLabelActive]}>
            Entrenar
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, currentTab === 'calendar' && styles.tabItemActive]}
          onPress={() => setCurrentTab('calendar')}
        >
          <CalendarDays size={20} color={currentTab === 'calendar' ? '#F59E0B' : '#64748B'} />
          <Text style={[styles.tabLabel, currentTab === 'calendar' && styles.tabLabelActive]}>
            Agenda
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, currentTab === 'history' && styles.tabItemActive]}
          onPress={() => setCurrentTab('history')}
        >
          <History size={20} color={currentTab === 'history' ? '#F59E0B' : '#64748B'} />
          <Text style={[styles.tabLabel, currentTab === 'history' && styles.tabLabelActive]}>
            Historial
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, currentTab === 'stats' && styles.tabItemActive]}
          onPress={() => setCurrentTab('stats')}
        >
          <BarChart2 size={20} color={currentTab === 'stats' ? '#F59E0B' : '#64748B'} />
          <Text style={[styles.tabLabel, currentTab === 'stats' && styles.tabLabelActive]} numberOfLines={1}>
            Stats
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, currentTab === 'settings' && styles.tabItemActive]}
          onPress={() => setCurrentTab('settings')}
        >
          <Settings size={20} color={currentTab === 'settings' ? '#F59E0B' : '#64748B'} />
          <Text style={[styles.tabLabel, currentTab === 'settings' && styles.tabLabelActive]}>
            Ajustes
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#0F172A',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '700',
  },
  content: {
    flex: 1,
    minHeight: 0,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#0F172A',
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    paddingVertical: 8,
    paddingBottom: 12,
    justifyContent: 'space-around',
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 2,
    flex: 1,
  },
  tabItemActive: {
    // Activo
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    marginTop: 4,
    textAlign: 'center',
  },
  tabLabelActive: {
    color: '#F59E0B',
  },
  undoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderTopWidth: 1.5,
    borderTopColor: '#F59E0B',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  undoBannerText: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
  },
  undoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F59E0B',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  undoButtonText: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '900',
  },
  undoCloseBtn: {
    padding: 4,
  },
});
