import { Platform } from 'react-native';
import { PeriodSummary } from './trainingAnalytics';
import { Workout } from '../types/training';
import { formatDurationMin } from './formatters';

export type IgFormat = 'story' | 'post';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function generateWeeklyInstagramPng(params: {
  athleteName: string;
  weekSummary: PeriodSummary;
  prevWeekSummary: PeriodSummary;
  weekWorkouts: Workout[];
  format: IgFormat;
}): string | null {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return null;
  }

  const { athleteName, weekSummary, prevWeekSummary, weekWorkouts, format } = params;
  const width = 1080;
  const height = format === 'story' ? 1920 : 1350;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Fondo degradado oscuro deportivo
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#0B1220');
  bg.addColorStop(0.55, '#0F172A');
  bg.addColorStop(1, '#111827');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Destellos sutiles
  const glow1 = ctx.createRadialGradient(900, 220, 40, 900, 220, 520);
  glow1.addColorStop(0, 'rgba(245, 158, 11, 0.22)');
  glow1.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, width, height);

  const glow2 = ctx.createRadialGradient(180, height - 260, 40, 180, height - 260, 540);
  glow2.addColorStop(0, 'rgba(16, 185, 129, 0.18)');
  glow2.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, width, height);

  const pad = 76;
  let y = format === 'story' ? 140 : 88;

  // Pill superior
  roundRect(ctx, pad, y, 390, 52, 26);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.18)';
  ctx.fill();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#F59E0B';
  ctx.font = '900 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('⚡ HYROXLAB • RESUMEN SEMANAL', pad + 24, y + 34);

  y += 108;

  // Nombre del atleta y semana
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '900 66px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(athleteName.toUpperCase(), pad, y);

  y += 50;
  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 30px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`Semana del ${weekSummary.key} (${weekSummary.label})`, pad, y);

  y += 54;

  // Tarjeta principal de KPIs (3 columnas)
  const cardW = width - pad * 2;
  const kpiH = 200;
  roundRect(ctx, pad, y, cardW, kpiH, 28);
  ctx.fillStyle = '#1E293B';
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.stroke();

  const minDiff = weekSummary.totalMin - prevWeekSummary.totalMin;
  const colW = cardW / 3;

  const kpis = [
    { label: 'SESIONES', val: `${weekSummary.sessions}`, color: '#38BDF8' },
    { label: 'TIEMPO', val: formatDurationMin(weekSummary.totalMin, true), color: '#F59E0B' },
    {
      label: weekSummary.totalCalories > 0 ? 'CALORÍAS' : 'VS SEM. ANT.',
      val:
        weekSummary.totalCalories > 0
          ? `${weekSummary.totalCalories}`
          : `${minDiff >= 0 ? '+' : '-'}${formatDurationMin(Math.abs(minDiff), true)}`,
      color: '#10B981',
    },
  ];

  kpis.forEach((k, idx) => {
    const cx = pad + colW * idx + colW / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '800 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(k.label, cx, y + 66);

    ctx.fillStyle = k.color;
    ctx.font = '900 64px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(k.val, cx, y + 146);
  });
  ctx.textAlign = 'left';

  y += kpiH + 44;

  // Bloque de disciplinas entrenadas
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '900 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('QUÉ HE ENTRENADO ESTA SEMANA', pad, y);
  y += 28;

  const modsToShow = weekSummary.modalities.slice(0, 4);
  if (modsToShow.length === 0) {
    roundRect(ctx, pad, y, cardW, 100, 20);
    ctx.fillStyle = '#1E293B';
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('Sin sesiones registradas todavía esta semana', pad + 28, y + 58);
    y += 126;
  } else {
    const modBoxH = modsToShow.length * 76 + 32;
    roundRect(ctx, pad, y, cardW, modBoxH, 24);
    ctx.fillStyle = '#1E293B';
    ctx.fill();

    modsToShow.forEach((m, i) => {
      const rowY = y + 36 + i * 76;
      const pct =
        weekSummary.totalMin > 0
          ? Math.max(8, Math.round((m.minutes / weekSummary.totalMin) * 100))
          : 25;

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '800 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(`${m.emoji} ${m.label}`, pad + 28, rowY + 14);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#38BDF8';
      ctx.font = '800 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(`${m.count} ses. • ${formatDurationMin(m.minutes, true)}`, pad + cardW - 28, rowY + 14);
      ctx.textAlign = 'left';

      // Barra de progreso
      roundRect(ctx, pad + 28, rowY + 28, cardW - 56, 14, 7);
      ctx.fillStyle = '#0F172A';
      ctx.fill();

      roundRect(ctx, pad + 28, rowY + 28, ((cardW - 56) * pct) / 100, 14, 7);
      ctx.fillStyle = i === 0 ? '#F59E0B' : i === 1 ? '#10B981' : '#38BDF8';
      ctx.fill();
    });

    y += modBoxH + 40;
  }

  // Lista de sesiones recientes de la semana
  const maxWorkouts = format === 'story' ? 6 : 3;
  const shownWorkouts = weekWorkouts.slice(0, maxWorkouts);
  if (shownWorkouts.length > 0) {
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '900 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('SESIONES COMPLETADAS', pad, y);
    y += 24;

    shownWorkouts.forEach((w) => {
      roundRect(ctx, pad, y, cardW, 74, 18);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.88)';
      ctx.fill();

      ctx.fillStyle = '#F1F5F9';
      ctx.font = '700 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      const titleTrunc = w.title.length > 34 ? w.title.slice(0, 33) + '…' : w.title;
      ctx.fillText(`✓ ${titleTrunc}`, pad + 24, y + 46);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#10B981';
      ctx.font = '900 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(formatDurationMin(w.durationMin), pad + cardW - 24, y + 46);
      ctx.textAlign = 'left';

      y += 88;
    });
  }

  // Pie de página
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = '800 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('HYROXLAB • PROGRESO SEMANAL', width / 2, height - 64);
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}

export async function shareOrDownloadPng(dataUrl: string, fileName: string): Promise<'shared' | 'downloaded'> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const file = new File([blob], fileName, { type: 'image/png' });

  const nav: any = typeof navigator !== 'undefined' ? navigator : null;
  if (nav && typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
    await nav.share({
      files: [file],
      title: 'Mi Resumen Semanal HyroxLab',
      text: 'Mi semana de entrenamiento en HyroxLab',
    });
    return 'shared';
  }

  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return 'downloaded';
}
