/**
 * Formatea una duración en minutos.
 * Si es igual o superior a 60 minutos, la convierte a horas y minutos (ej: "1 h 15 min" o "1h 15m").
 */
export function formatDurationMin(minutes?: number, compact = false): string {
  if (!minutes || minutes <= 0) return compact ? '0m' : '0 min';
  const rounded = Math.round(minutes);
  if (rounded < 60) {
    return compact ? `${rounded}m` : `${rounded} min`;
  }
  const hrs = Math.floor(rounded / 60);
  const rem = rounded % 60;
  if (rem === 0) {
    return compact ? `${hrs}h` : `${hrs} h`;
  }
  return compact ? `${hrs}h ${rem}m` : `${hrs} h ${rem} min`;
}
