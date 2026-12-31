import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import Svg, { Rect, Circle, Line, Path, G } from 'react-native-svg';

export type ExerciseGroup =
  | 'Todos'
  | 'Hyrox'
  | 'Halterofilia / KTB'
  | 'Pierna'
  | 'Pecho'
  | 'Espalda'
  | 'Hombro'
  | 'Brazos'
  | 'Core'
  | 'Máquinas'
  | 'Cardio / Erg';

export interface VisualExerciseItem {
  id: string;
  name: string;
  shortName: string;
  group: Exclude<ExerciseGroup, 'Todos'>;
  subGroup?: 'Máquinas' | 'Cardio / Erg';
  iconType:
    | 'squat'
    | 'deadlift'
    | 'bench'
    | 'pushup'
    | 'burpee'
    | 'ohp'
    | 'pulldown'
    | 'cable_row'
    | 'single_arm_row'
    | 'leg_press'
    | 'leg_ext'
    | 'leg_curl'
    | 'pec_deck'
    | 'hip_thrust'
    | 'pullup'
    | 'bicep_curl'
    | 'tricep_cable'
    | 'barbell_row'
    | 'lateral_raise'
    | 'shrugs'
    | 'plank'
    | 'crunch'
    | 'leg_raises'
    | 'russian_twist'
    | 'bicycle_crunch'
    | 'mountain_climbers'
    | 'ab_wheel'
    | 'hanging_obliques'
    | 't2b'
    | 'ktb_swing'
    | 'snatch'
    | 'clean_jerk'
    | 'thruster'
    | 'sled'
    | 'farmers_carry'
    | 'wall_balls'
    | 'lunges'
    | 'row_erg'
    | 'bike_erg'
    | 'skierg'
    | 'running';
}

export const GYM_VISUAL_EXERCISES: VisualExerciseItem[] = [
  { id: 'ex_squat', name: 'Sentadilla (Back Squat)', shortName: 'Sentadilla', group: 'Pierna', iconType: 'squat' },
  { id: 'ex_deadlift', name: 'Peso Muerto (Deadlift)', shortName: 'Peso Muerto', group: 'Pierna', iconType: 'deadlift' },
  { id: 'ex_leg_press', name: 'Prensa de Piernas', shortName: 'Prensa', group: 'Pierna', subGroup: 'Máquinas', iconType: 'leg_press' },
  { id: 'ex_leg_ext', name: 'Extensión de Cuádriceps (Máquina)', shortName: 'Ext. Cuádriceps', group: 'Pierna', subGroup: 'Máquinas', iconType: 'leg_ext' },
  { id: 'ex_leg_curl', name: 'Curl Femoral (Máquina)', shortName: 'Curl Femoral', group: 'Pierna', subGroup: 'Máquinas', iconType: 'leg_curl' },
  { id: 'ex_hip_thrust', name: 'Hip Thrust', shortName: 'Hip Thrust', group: 'Pierna', iconType: 'hip_thrust' },
  { id: 'ex_bench', name: 'Press Banca', shortName: 'Press Banca', group: 'Pecho', iconType: 'bench' },
  { id: 'ex_pushup', name: 'Flexiones (Push-Ups)', shortName: 'Flexiones', group: 'Pecho', iconType: 'pushup' },
  { id: 'ex_pec_deck', name: 'Contractora / Pec Deck (Máquina)', shortName: 'Pec Deck', group: 'Pecho', subGroup: 'Máquinas', iconType: 'pec_deck' },
  { id: 'ex_pulldown', name: 'Jalón al Pecho (Polea)', shortName: 'Jalón Polea', group: 'Espalda', subGroup: 'Máquinas', iconType: 'pulldown' },
  { id: 'ex_cable_row', name: 'Remo en Polea Baja (Gironda)', shortName: 'Remo Polea', group: 'Espalda', subGroup: 'Máquinas', iconType: 'cable_row' },
  { id: 'ex_single_arm_row', name: 'Remo en Polea a Una Mano', shortName: 'Remo 1 Mano', group: 'Espalda', subGroup: 'Máquinas', iconType: 'single_arm_row' },
  { id: 'ex_barbell_row', name: 'Remo con Barra', shortName: 'Remo Barra', group: 'Espalda', iconType: 'barbell_row' },
  { id: 'ex_pullup', name: 'Dominadas', shortName: 'Dominadas', group: 'Espalda', iconType: 'pullup' },
  { id: 'ex_ohp', name: 'Press Militar', shortName: 'Press Militar', group: 'Hombro', iconType: 'ohp' },
  { id: 'ex_lateral_raise', name: 'Aperturas de Hombro (Elevaciones Laterales)', shortName: 'Aperturas Hombro', group: 'Hombro', iconType: 'lateral_raise' },
  { id: 'ex_shrugs', name: 'Trapecio (Encogimientos)', shortName: 'Trapecio', group: 'Hombro', iconType: 'shrugs' },
  { id: 'ex_bicep', name: 'Curl de Bíceps (Mancuernas)', shortName: 'Curl Bíceps', group: 'Brazos', iconType: 'bicep_curl' },
  { id: 'ex_tricep', name: 'Tríceps en Polea', shortName: 'Tríceps Polea', group: 'Brazos', subGroup: 'Máquinas', iconType: 'tricep_cable' },
  { id: 'ex_plank', name: 'Plancha Abdominal (Plank)', shortName: 'Plancha', group: 'Core', iconType: 'plank' },
  { id: 'ex_crunch', name: 'Crunch Abdominal', shortName: 'Crunch', group: 'Core', iconType: 'crunch' },
  { id: 'ex_leg_raises', name: 'Elevación de Piernas (Core)', shortName: 'Elev. Piernas', group: 'Core', iconType: 'leg_raises' },
  { id: 'ex_russian_twist', name: 'Giros Rusos (Russian Twist)', shortName: 'Giros Rusos', group: 'Core', iconType: 'russian_twist' },
  { id: 'ex_bicycle', name: 'Abdominales Bicicleta', shortName: 'Bicicleta Abs', group: 'Core', iconType: 'bicycle_crunch' },
  { id: 'ex_climbers', name: 'Escaladores (Mountain Climbers)', shortName: 'Escaladores', group: 'Core', iconType: 'mountain_climbers' },
  { id: 'ex_ab_wheel', name: 'Rodillo Abdominal (Ab Wheel)', shortName: 'Rodillo', group: 'Core', iconType: 'ab_wheel' },
  { id: 'ex_hanging_obliques', name: 'Oblicuos Colgado en Barra', shortName: 'Oblicuos Colgado', group: 'Core', iconType: 'hanging_obliques' },
  { id: 'ex_t2b', name: 'Toes to Bar (T2B)', shortName: 'T2B', group: 'Core', iconType: 't2b' },
  { id: 'ex_ktb_swing', name: 'Kettlebell Swing (KTB)', shortName: 'KTB Swing', group: 'Halterofilia / KTB', iconType: 'ktb_swing' },
  { id: 'ex_ktb_clean', name: 'Kettlebell Clean & Press (KTB)', shortName: 'KTB Clean&Press', group: 'Halterofilia / KTB', iconType: 'ktb_swing' },
  { id: 'ex_snatch', name: 'Snatch (Arrancada)', shortName: 'Snatch', group: 'Halterofilia / KTB', iconType: 'snatch' },
  { id: 'ex_clean_jerk', name: 'Clean & Jerk (Cargada y Envión)', shortName: 'Clean & Jerk', group: 'Halterofilia / KTB', iconType: 'clean_jerk' },
  { id: 'ex_clean', name: 'Clean (Cargada)', shortName: 'Clean', group: 'Halterofilia / KTB', iconType: 'clean_jerk' },
  { id: 'ex_thruster', name: 'Thruster', shortName: 'Thruster', group: 'Halterofilia / KTB', iconType: 'thruster' },
  { id: 'ex_sled_push', name: 'Sled Push 50m', shortName: 'Sled Push', group: 'Hyrox', iconType: 'sled' },
  { id: 'ex_sled_pull', name: 'Sled Pull 50m', shortName: 'Sled Pull', group: 'Hyrox', iconType: 'sled' },
  { id: 'ex_farmers', name: 'Farmers Carry 200m', shortName: 'Farmers Carry', group: 'Hyrox', iconType: 'farmers_carry' },
  { id: 'ex_lunges', name: 'Sandbag Lunges 100m', shortName: 'Sandbag Lunges', group: 'Hyrox', iconType: 'lunges' },
  { id: 'ex_wall_balls', name: 'Wall Balls 100', shortName: 'Wall Balls', group: 'Hyrox', iconType: 'wall_balls' },
  { id: 'ex_burpee', name: 'Burpees', shortName: 'Burpees', group: 'Cardio / Erg', subGroup: 'Cardio / Erg', iconType: 'burpee' },
  { id: 'ex_running', name: 'Carrera (Correr)', shortName: 'Correr', group: 'Cardio / Erg', subGroup: 'Cardio / Erg', iconType: 'running' },
  { id: 'ex_row_erg_gym', name: 'Remo Gym (RowErg)', shortName: 'Remo Gym', group: 'Cardio / Erg', subGroup: 'Cardio / Erg', iconType: 'row_erg' },
  { id: 'ex_row_erg_casa', name: 'Remo Casa', shortName: 'Remo Casa', group: 'Cardio / Erg', subGroup: 'Cardio / Erg', iconType: 'row_erg' },
  { id: 'ex_bike_erg', name: 'BikeErg', shortName: 'BikeErg', group: 'Cardio / Erg', subGroup: 'Cardio / Erg', iconType: 'bike_erg' },
  { id: 'ex_skierg', name: 'SkiErg', shortName: 'SkiErg', group: 'Cardio / Erg', subGroup: 'Cardio / Erg', iconType: 'skierg' },
];

const ExerciseIllustration: React.FC<{ type: VisualExerciseItem['iconType']; active: boolean }> = ({
  type,
  active,
}) => {
  const accent = active ? '#F59E0B' : '#38BDF8';
  const frame = '#64748B';
  const body = '#E2E8F0';

  return (
    <Svg width={56} height={48} viewBox="0 0 64 54">
      {type === 'squat' && (
        <G>
          {/* Rack */}
          <Line x1="10" y1="8" x2="10" y2="48" stroke={frame} strokeWidth="2.5" />
          <Line x1="54" y1="8" x2="54" y2="48" stroke={frame} strokeWidth="2.5" />
          <Line x1="6" y1="48" x2="58" y2="48" stroke={frame} strokeWidth="2" />
          {/* Barra con discos */}
          <Line x1="6" y1="16" x2="58" y2="16" stroke={accent} strokeWidth="3" />
          <Rect x="7" y="10" width="4" height="12" rx="1" fill={accent} />
          <Rect x="53" y="10" width="4" height="12" rx="1" fill={accent} />
          {/* Silueta */}
          <Circle cx="32" cy="14" r="4" fill={body} />
          <Path d="M32 18 L32 30 L24 40 L26 48 M32 30 L40 40 L38 48" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'deadlift' && (
        <G>
          <Line x1="8" y1="42" x2="56" y2="42" stroke={accent} strokeWidth="3" />
          <Circle cx="12" cy="42" r="7" stroke={accent} strokeWidth="3" fill="none" />
          <Circle cx="52" cy="42" r="7" stroke={accent} strokeWidth="3" fill="none" />
          <Circle cx="32" cy="14" r="4" fill={body} />
          <Path d="M32 18 L28 30 L24 46 M28 30 L38 38 L40 46 M30 22 L24 41 M30 22 L40 41" stroke={body} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'bench' && (
        <G>
          {/* Banco */}
          <Rect x="16" y="34" width="32" height="5" rx="2" fill={frame} />
          <Line x1="20" y1="39" x2="20" y2="48" stroke={frame} strokeWidth="2.5" />
          <Line x1="44" y1="39" x2="44" y2="48" stroke={frame} strokeWidth="2.5" />
          {/* Barra */}
          <Line x1="8" y1="16" x2="56" y2="16" stroke={accent} strokeWidth="3" />
          <Rect x="10" y="10" width="4" height="12" rx="1" fill={accent} />
          <Rect x="50" y="10" width="4" height="12" rx="1" fill={accent} />
          {/* Persona tumbada */}
          <Circle cx="22" cy="30" r="3.5" fill={body} />
          <Line x1="26" y1="32" x2="44" y2="32" stroke={body} strokeWidth="3" strokeLinecap="round" />
          <Line x1="30" y1="31" x2="28" y2="17" stroke={body} strokeWidth="2.5" strokeLinecap="round" />
          <Line x1="36" y1="31" x2="38" y2="17" stroke={body} strokeWidth="2.5" strokeLinecap="round" />
        </G>
      )}

      {type === 'leg_press' && (
        <G>
          {/* Estructura inclinada */}
          <Line x1="12" y1="44" x2="52" y2="44" stroke={frame} strokeWidth="2.5" />
          <Path d="M14 44 L22 30 L48 12" stroke={frame} strokeWidth="3" fill="none" />
          {/* Plataforma y discos */}
          <Line x1="44" y1="10" x2="54" y2="20" stroke={accent} strokeWidth="4" strokeLinecap="round" />
          <Circle cx="52" cy="22" r="5" fill={accent} />
          {/* Persona sentada */}
          <Circle cx="18" cy="24" r="3.5" fill={body} />
          <Path d="M19 28 L25 36 L47 16" stroke={body} strokeWidth="3" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'leg_ext' && (
        <G>
          {/* Asiento y respaldo */}
          <Line x1="16" y1="20" x2="18" y2="36" stroke={frame} strokeWidth="3" strokeLinecap="round" />
          <Line x1="18" y1="36" x2="34" y2="36" stroke={frame} strokeWidth="3" strokeLinecap="round" />
          <Line x1="26" y1="36" x2="26" y2="48" stroke={frame} strokeWidth="2.5" />
          {/* Torre de placas */}
          <Rect x="44" y="14" width="10" height="34" rx="2" stroke={frame} strokeWidth="2" fill="none" />
          <Rect x="46" y="24" width="6" height="10" fill={accent} />
          {/* Rodillo */}
          <Circle cx="40" cy="30" r="3.5" fill={accent} />
          {/* Pierna extendida */}
          <Circle cx="20" cy="14" r="3.5" fill={body} />
          <Path d="M20 18 L22 33 L39 30" stroke={body} strokeWidth="3" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'leg_curl' && (
        <G>
          <Line x1="14" y1="34" x2="40" y2="34" stroke={frame} strokeWidth="3.5" strokeLinecap="round" />
          <Line x1="20" y1="34" x2="20" y2="48" stroke={frame} strokeWidth="2.5" />
          <Rect x="46" y="14" width="10" height="34" rx="2" stroke={frame} strokeWidth="2" fill="none" />
          <Rect x="48" y="22" width="6" height="12" fill={accent} />
          <Circle cx="41" cy="24" r="3.5" fill={accent} />
          <Circle cx="18" cy="27" r="3.5" fill={body} />
          <Path d="M22 30 L34 30 L40 20" stroke={body} strokeWidth="3" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'hip_thrust' && (
        <G>
          <Rect x="10" y="30" width="14" height="18" rx="2" fill={frame} />
          <Circle cx="36" cy="26" r="5" fill={accent} />
          <Circle cx="20" cy="22" r="3.5" fill={body} />
          <Path d="M23 26 L36 27 L46 46" stroke={body} strokeWidth="3.2" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'pec_deck' && (
        <G>
          <Line x1="32" y1="10" x2="32" y2="48" stroke={frame} strokeWidth="3" />
          <Rect x="26" y="14" width="12" height="16" rx="2" stroke={frame} strokeWidth="2" fill="#1E293B" />
          <Path d="M14 18 L24 30 M50 18 L40 30" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          <Circle cx="32" cy="18" r="3.5" fill={body} />
          <Path d="M20 26 L32 24 L44 26" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'pulldown' && (
        <G>
          {/* Torre polea alta */}
          <Path d="M14 48 L14 8 L44 8" stroke={frame} strokeWidth="3" fill="none" />
          <Rect x="10" y="20" width="8" height="16" rx="1" fill={accent} />
          <Line x1="38" y1="8" x2="38" y2="20" stroke={accent} strokeWidth="2" />
          <Line x1="26" y1="20" x2="50" y2="20" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          {/* Asiento y persona */}
          <Line x1="32" y1="40" x2="44" y2="40" stroke={frame} strokeWidth="3" />
          <Circle cx="38" cy="27" r="3.5" fill={body} />
          <Line x1="38" y1="31" x2="38" y2="40" stroke={body} strokeWidth="3" />
        </G>
      )}

      {type === 'cable_row' && (
        <G>
          <Rect x="10" y="12" width="10" height="36" rx="2" stroke={frame} strokeWidth="2" fill="none" />
          <Rect x="12" y="24" width="6" height="12" fill={accent} />
          <Line x1="20" y1="34" x2="34" y2="32" stroke={accent} strokeWidth="2.2" />
          <Line x1="28" y1="42" x2="54" y2="42" stroke={frame} strokeWidth="3" />
          <Circle cx="44" cy="22" r="3.5" fill={body} />
          <Path d="M44 26 L44 39 L30 40 M44 29 L34 32" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'barbell_row' && (
        <G>
          <Line x1="12" y1="34" x2="52" y2="34" stroke={accent} strokeWidth="3" />
          <Circle cx="16" cy="34" r="5" fill={accent} />
          <Circle cx="48" cy="34" r="5" fill={accent} />
          <Circle cx="26" cy="15" r="4" fill={body} />
          <Path d="M28 19 L38 26 L36 46 M38 26 L44 46 M30 22 L32 34" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'pullup' && (
        <G>
          <Line x1="10" y1="10" x2="54" y2="10" stroke={accent} strokeWidth="3.5" strokeLinecap="round" />
          <Circle cx="32" cy="17" r="4" fill={body} />
          <Path d="M22 10 L26 22 L38 22 L42 10 M32 22 L32 36 L28 46 M32 36 L36 46" stroke={body} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'ohp' && (
        <G>
          <Line x1="10" y1="10" x2="54" y2="10" stroke={accent} strokeWidth="3" />
          <Rect x="12" y="5" width="4" height="10" rx="1" fill={accent} />
          <Rect x="48" y="5" width="4" height="10" rx="1" fill={accent} />
          <Circle cx="32" cy="20" r="4" fill={body} />
          <Path d="M32 24 L32 36 L26 48 M32 36 L38 48 M24 10 L26 26 L38 26 L40 10" stroke={body} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'bicep_curl' && (
        <G>
          {/* Mancuerna grande */}
          <Rect x="14" y="20" width="8" height="16" rx="2" fill={accent} />
          <Rect x="42" y="20" width="8" height="16" rx="2" fill={accent} />
          <Line x1="22" y1="28" x2="42" y2="28" stroke={body} strokeWidth="4" />
          <Rect x="10" y="23" width="4" height="10" rx="1" fill={frame} />
          <Rect x="50" y="23" width="4" height="10" rx="1" fill={frame} />
        </G>
      )}

      {type === 'tricep_cable' && (
        <G>
          <Path d="M16 48 L16 8 L40 8" stroke={frame} strokeWidth="3" fill="none" />
          <Rect x="12" y="20" width="8" height="14" fill={accent} />
          <Line x1="36" y1="8" x2="36" y2="26" stroke={accent} strokeWidth="2" />
          <Path d="M31 26 L36 22 L41 26" stroke={accent} strokeWidth="3" fill="none" strokeLinecap="round" />
          <Circle cx="46" cy="18" r="3.5" fill={body} />
          <Path d="M46 22 L46 46 M46 25 L36 26" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'row_erg' && (
        <G>
          <Line x1="10" y1="40" x2="54" y2="40" stroke={frame} strokeWidth="3" strokeLinecap="round" />
          <Circle cx="16" cy="30" r="8" stroke={accent} strokeWidth="3" fill="none" />
          <Rect x="32" y="35" width="8" height="4" rx="1" fill={accent} />
          <Circle cx="38" cy="18" r="3.5" fill={body} />
          <Path d="M38 22 L35 35 L22 36 M37 25 L25 29" stroke={body} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'bike_erg' && (
        <G>
          <Circle cx="20" cy="38" r="8" stroke={accent} strokeWidth="2.5" fill="none" />
          <Circle cx="46" cy="38" r="6" stroke={frame} strokeWidth="2.5" fill="none" />
          <Path d="M20 38 L34 38 L42 22 M34 38 L28 24 M24 24 L32 24 M39 20 L46 20" stroke={body} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'skierg' && (
        <G>
          <Line x1="20" y1="8" x2="20" y2="48" stroke={frame} strokeWidth="3" />
          <Line x1="12" y1="48" x2="32" y2="48" stroke={frame} strokeWidth="3" />
          <Line x1="20" y1="12" x2="34" y2="28" stroke={accent} strokeWidth="2" />
          <Circle cx="42" cy="15" r="3.5" fill={body} />
          <Path d="M42 19 L40 34 L36 47 M40 34 L46 47 M41 22 L33 28" stroke={body} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'running' && (
        <G>
          <Line x1="10" y1="47" x2="54" y2="47" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
          <Circle cx="36" cy="12" r="4" fill={body} />
          <Path d="M35 16 L31 28 L22 36 L16 44 M31 28 L41 34 L39 45 M34 20 L43 24 M33 20 L25 24" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <Line x1="12" y1="22" x2="20" y2="22" stroke={accent} strokeWidth="2" strokeLinecap="round" />
          <Line x1="10" y1="28" x2="18" y2="28" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        </G>
      )}

      {type === 'pushup' && (
        <G>
          <Line x1="8" y1="45" x2="56" y2="45" stroke={frame} strokeWidth="2.2" strokeLinecap="round" />
          <Circle cx="47" cy="24" r="3.5" fill={body} />
          <Path d="M12 43 L44 27 M41 29 L43 44 M37 31 L39 44" stroke={body} strokeWidth="3" fill="none" strokeLinecap="round" />
          <Path d="M30 16 L30 24 M27 21 L30 24 L33 21" stroke={accent} strokeWidth="2" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'burpee' && (
        <G>
          <Line x1="8" y1="47" x2="56" y2="47" stroke={frame} strokeWidth="2" strokeLinecap="round" />
          <Circle cx="32" cy="12" r="3.5" fill={body} />
          <Path d="M32 16 L32 30 L26 42 M32 30 L38 42 M32 20 L24 8 M32 20 L40 8" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <Path d="M16 24 L16 14 M13 17 L16 14 L19 17" stroke={accent} strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <Path d="M48 24 L48 14 M45 17 L48 14 L51 17" stroke={accent} strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'plank' && (
        <G>
          <Line x1="8" y1="45" x2="56" y2="45" stroke={frame} strokeWidth="2.2" strokeLinecap="round" />
          <Circle cx="48" cy="28" r="3.5" fill={body} />
          <Path d="M12 43 L44 31 M44 31 L42 43 L48 43" stroke={body} strokeWidth="3" fill="none" strokeLinecap="round" />
          <Line x1="20" y1="24" x2="38" y2="24" stroke={accent} strokeWidth="2.2" strokeDasharray="3,3" />
        </G>
      )}

      {type === 'crunch' && (
        <G>
          <Line x1="8" y1="45" x2="56" y2="45" stroke={frame} strokeWidth="2.2" strokeLinecap="round" />
          <Circle cx="20" cy="24" r="3.5" fill={body} />
          <Path d="M22 28 L31 41 L42 29 L50 43" stroke={body} strokeWidth="3" fill="none" strokeLinecap="round" />
          <Path d="M26 24 L31 19" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
        </G>
      )}

      {type === 'leg_raises' && (
        <G>
          <Line x1="8" y1="45" x2="56" y2="45" stroke={frame} strokeWidth="2.2" strokeLinecap="round" />
          <Circle cx="16" cy="39" r="3.5" fill={body} />
          <Path d="M20 42 L34 42 L44 16" stroke={body} strokeWidth="3" fill="none" strokeLinecap="round" />
          <Path d="M48 32 L48 18 M45 21 L48 18 L51 21" stroke={accent} strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'russian_twist' && (
        <G>
          <Line x1="8" y1="45" x2="56" y2="45" stroke={frame} strokeWidth="2.2" strokeLinecap="round" />
          <Circle cx="25" cy="18" r="3.5" fill={body} />
          <Path d="M26 22 L32 39 L44 30 L50 38" stroke={body} strokeWidth="3" fill="none" strokeLinecap="round" />
          <Circle cx="36" cy="26" r="4.5" fill={accent} />
          <Path d="M18 24 Q36 18 46 28" stroke={accent} strokeWidth="1.8" fill="none" strokeDasharray="2,2" />
        </G>
      )}

      {type === 'bicycle_crunch' && (
        <G>
          <Line x1="8" y1="45" x2="56" y2="45" stroke={frame} strokeWidth="2.2" strokeLinecap="round" />
          <Circle cx="18" cy="26" r="3.5" fill={body} />
          <Path d="M21 29 L31 41 L39 27 L47 33 M31 41 L52 38" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <Path d="M22 25 L36 25" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
        </G>
      )}

      {type === 'mountain_climbers' && (
        <G>
          <Line x1="8" y1="45" x2="56" y2="45" stroke={frame} strokeWidth="2.2" strokeLinecap="round" />
          <Circle cx="47" cy="21" r="3.5" fill={body} />
          <Path d="M12 43 L44 25 M41 27 L43 44 M28 34 L34 42 M18 39 L26 30" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <Line x1="25" y1="22" x2="35" y2="22" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
        </G>
      )}

      {type === 'ab_wheel' && (
        <G>
          <Line x1="8" y1="45" x2="56" y2="45" stroke={frame} strokeWidth="2.2" strokeLinecap="round" />
          <Circle cx="47" cy="40" r="5" stroke={accent} strokeWidth="2.8" fill="none" />
          <Circle cx="34" cy="23" r="3.5" fill={body} />
          <Path d="M13 43 L20 35 L33 27 L45 39" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'hanging_obliques' && (
        <G>
          <Line x1="12" y1="9" x2="52" y2="9" stroke={accent} strokeWidth="3.2" strokeLinecap="round" />
          <Circle cx="32" cy="17" r="3.5" fill={body} />
          <Path d="M25 9 L28 21 L36 21 L39 9 M32 21 L31 32 L43 29 L41 39 M31 32 L38 35" stroke={body} strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <Path d="M37 25 Q46 27 45 35" stroke={accent} strokeWidth="2" fill="none" strokeDasharray="2,2" />
        </G>
      )}

      {type === 't2b' && (
        <G>
          <Line x1="12" y1="9" x2="52" y2="9" stroke={accent} strokeWidth="3.2" strokeLinecap="round" />
          <Circle cx="24" cy="19" r="3.5" fill={body} />
          <Path d="M22 9 L26 22 M34 9 L29 22 M26 22 L28 36 L40 11" stroke={body} strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <Circle cx="40" cy="10" r="2.2" fill={accent} />
        </G>
      )}

      {type === 'single_arm_row' && (
        <G>
          <Rect x="10" y="10" width="10" height="38" rx="2" stroke={frame} strokeWidth="2" fill="none" />
          <Rect x="12" y="22" width="6" height="12" fill={accent} />
          <Line x1="20" y1="28" x2="36" y2="28" stroke={accent} strokeWidth="2.2" />
          <Circle cx="44" cy="15" r="3.5" fill={body} />
          <Path d="M44 19 L43 32 L38 46 M43 32 L49 46 M43 23 L35 28" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'lateral_raise' && (
        <G>
          <Circle cx="32" cy="14" r="3.8" fill={body} />
          <Path d="M32 18 L32 34 L27 47 M32 34 L37 47" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <Line x1="12" y1="21" x2="52" y2="21" stroke={body} strokeWidth="2.8" strokeLinecap="round" />
          <Rect x="9" y="18" width="5" height="6" rx="1" fill={accent} />
          <Rect x="50" y="18" width="5" height="6" rx="1" fill={accent} />
          <Path d="M16 14 Q14 18 14 21 M48 14 Q50 18 50 21" stroke={accent} strokeWidth="1.8" fill="none" />
        </G>
      )}

      {type === 'shrugs' && (
        <G>
          <Circle cx="32" cy="15" r="3.8" fill={body} />
          <Path d="M32 19 L32 34 L27 47 M32 34 L37 47 M24 22 L22 36 M40 22 L42 36" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <Rect x="19" y="36" width="6" height="4" rx="1" fill={accent} />
          <Rect x="39" y="36" width="6" height="4" rx="1" fill={accent} />
          <Path d="M22 17 L22 11 M20 13 L22 11 L24 13 M42 17 L42 11 M40 13 L42 11 L44 13" stroke={accent} strokeWidth="2" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'ktb_swing' && (
        <G>
          <Circle cx="26" cy="17" r="3.8" fill={body} />
          <Path d="M26 21 L24 34 L19 47 M24 34 L31 47 M26 24 L42 22" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <Path d="M43 18 A4 4 0 0 1 49 18" stroke={accent} strokeWidth="2" fill="none" />
          <Circle cx="46" cy="24" r="5" fill={accent} />
        </G>
      )}

      {type === 'snatch' && (
        <G>
          <Line x1="8" y1="9" x2="56" y2="9" stroke={accent} strokeWidth="3" />
          <Circle cx="10" cy="9" r="4" fill={accent} />
          <Circle cx="54" cy="9" r="4" fill={accent} />
          <Circle cx="32" cy="21" r="3.5" fill={body} />
          <Path d="M32 25 L32 37 L25 47 M32 37 L39 47 M18 9 L28 27 M46 9 L36 27" stroke={body} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'clean_jerk' && (
        <G>
          <Line x1="10" y1="21" x2="54" y2="21" stroke={accent} strokeWidth="3" />
          <Circle cx="12" cy="21" r="4.5" fill={accent} />
          <Circle cx="52" cy="21" r="4.5" fill={accent} />
          <Circle cx="32" cy="14" r="3.5" fill={body} />
          <Path d="M32 18 L32 34 L25 47 M32 34 L39 47 M26 21 L28 26 M38 21 L36 26" stroke={body} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'thruster' && (
        <G>
          <Line x1="12" y1="12" x2="52" y2="12" stroke={accent} strokeWidth="3" />
          <Circle cx="14" cy="12" r="4" fill={accent} />
          <Circle cx="50" cy="12" r="4" fill={accent} />
          <Circle cx="32" cy="19" r="3.5" fill={body} />
          <Path d="M32 23 L32 36 L26 47 M32 36 L38 47 M24 12 L27 25 M40 12 L37 25" stroke={body} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'sled' && (
        <G>
          <Line x1="8" y1="45" x2="56" y2="45" stroke={frame} strokeWidth="2" />
          <Path d="M34 45 L50 45 M38 45 L38 24 M48 45 L48 24" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          <Rect x="39" y="34" width="8" height="9" fill={accent} />
          <Circle cx="22" cy="21" r="3.5" fill={body} />
          <Path d="M22 25 L26 35 L16 45 M26 35 L29 45 M25 28 L38 28" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'farmers_carry' && (
        <G>
          <Circle cx="32" cy="13" r="3.8" fill={body} />
          <Path d="M32 17 L32 33 L27 47 M32 33 L37 47 M24 20 L21 34 M40 20 L43 34" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <Rect x="17" y="34" width="7" height="10" rx="2" fill={accent} />
          <Rect x="40" y="34" width="7" height="10" rx="2" fill={accent} />
        </G>
      )}

      {type === 'lunges' && (
        <G>
          <Circle cx="32" cy="13" r="3.8" fill={body} />
          <Rect x="22" y="18" width="20" height="6" rx="3" fill={accent} />
          <Path d="M32 24 L32 34 L43 37 L44 47 M32 34 L22 41 L18 47" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
        </G>
      )}

      {type === 'wall_balls' && (
        <G>
          <Line x1="50" y1="8" x2="50" y2="47" stroke={frame} strokeWidth="3" />
          <Circle cx="42" cy="13" r="5" fill={accent} />
          <Circle cx="24" cy="20" r="3.5" fill={body} />
          <Path d="M24 24 L23 36 L17 47 M23 36 L29 47 M25 27 L37 16" stroke={body} strokeWidth="2.8" fill="none" strokeLinecap="round" />
        </G>
      )}
    </Svg>
  );
};

interface ExerciseVisualPickerProps {
  selectedName: string;
  onSelect: (exerciseName: string) => void;
  includeErgs?: boolean;
}

export const ExerciseVisualPicker: React.FC<ExerciseVisualPickerProps> = ({
  selectedName,
  onSelect,
  includeErgs = true,
}) => {
  const [group, setGroup] = useState<ExerciseGroup>('Todos');

  const groups: ExerciseGroup[] = includeErgs
    ? ['Todos', 'Hyrox', 'Halterofilia / KTB', 'Core', 'Máquinas', 'Pierna', 'Pecho', 'Espalda', 'Hombro', 'Brazos', 'Cardio / Erg']
    : ['Todos', 'Halterofilia / KTB', 'Core', 'Máquinas', 'Pierna', 'Pecho', 'Espalda', 'Hombro', 'Brazos'];

  const items = GYM_VISUAL_EXERCISES.filter((item) => {
    if (!includeErgs && item.group === 'Cardio / Erg') return false;
    if (group === 'Todos') return true;
    if (group === 'Máquinas') return item.subGroup === 'Máquinas';
    if (group === 'Cardio / Erg') return item.group === 'Cardio / Erg';
    return item.group === group;
  });

  return (
    <View style={styles.wrapper}>
      <Text style={styles.helperTitle}>Toca una máquina o ejercicio (sin escribir):</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.groupScroll}>
        {groups.map((g) => {
          const active = group === g;
          return (
            <TouchableOpacity
              key={g}
              style={[styles.groupChip, active && styles.groupChipActive]}
              onPress={() => setGroup(g)}
            >
              <Text style={[styles.groupChipText, active && styles.groupChipTextActive]}>{g}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.grid}>
        {items.map((item) => {
          const isSelected = selectedName.trim().toLowerCase() === item.name.toLowerCase();
          return (
            <TouchableOpacity
              key={item.id}
              style={[styles.card, isSelected && styles.cardActive]}
              onPress={() => onSelect(item.name)}
            >
              <ExerciseIllustration type={item.iconType} active={isSelected} />
              <Text style={[styles.cardName, isSelected && styles.cardNameActive]} numberOfLines={2}>
                {item.shortName}
              </Text>
              <Text style={styles.cardGroup}>{item.subGroup || item.group}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 12,
  },
  helperTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94A3B8',
    marginBottom: 8,
  },
  groupScroll: {
    marginBottom: 10,
  },
  groupChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    marginRight: 6,
  },
  groupChipActive: {
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    borderColor: '#F59E0B',
  },
  groupChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
  },
  groupChipTextActive: {
    color: '#F59E0B',
    fontWeight: '900',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  card: {
    width: '31%',
    flexGrow: 1,
    backgroundColor: '#0F172A',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#334155',
  },
  cardActive: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderColor: '#F59E0B',
  },
  cardName: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#F1F5F9',
    textAlign: 'center',
    marginTop: 4,
  },
  cardNameActive: {
    color: '#F59E0B',
  },
  cardGroup: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
  },
});
