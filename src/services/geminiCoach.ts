import { Workout, UserProfile, ChatMessage, StatEntry, PersonalRecord } from '../types/training';
import { generatePrescribedWorkout, generateInitialAssessmentWorkout } from './workoutGenerator';
import { extractTextFromImageOcr } from '../utils/imageOcr';
import { normalizeWorkout } from '../utils/workoutNormalizer';

async function callGroqApi(
  apiKey: string,
  systemText: string,
  messages: { role: 'user' | 'assistant'; content: any }[],
  maxTokens = 1600,
  requireVision = false
): Promise<{ ok: boolean; model?: string; text?: string; error?: string }> {
  const cleanKey = apiKey.trim();
  try {
    // 1. Consultar dinámicamente qué modelos tiene activos esta cuenta en Groq
    let candidates: string[] = requireVision
      ? ['meta-llama/llama-4-scout-17b-16e-instruct', 'meta-llama/llama-4-maverick-17b-128e-instruct']
      : ['llama-3.1-8b-instant'];
    try {
      const modelsRes = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${cleanKey}` },
      });
      if (modelsRes.ok) {
        const modelsData = await modelsRes.json();
        const available: string[] = (modelsData.data || [])
          .map((m: any) => m.id as string)
          .filter(
            (id: string) =>
              id &&
              !id.includes('whisper') &&
              !id.includes('guard') &&
              !id.includes('tts') &&
              !id.includes('playai') &&
              !id.includes('safeguard') &&
              !id.includes('llama-3.2')
          );

        const sorted = requireVision
          ? [
              ...available.filter((id) => id.includes('llama-4-scout') || id.includes('llama-4-maverick')),
              ...available.filter((id) => id.includes('vision') || id.includes('multimodal') || id.includes('llama-4')),
            ]
          : [
              ...available.filter((id) => id.includes('llama-3.3') || id.includes('llama-4')),
              ...available.filter((id) => id.includes('llama-3.1-8b')),
              ...available.filter((id) => id.includes('qwen') || id.includes('gpt-oss')),
              ...available,
            ];
        const unique = Array.from(new Set(sorted));
        if (requireVision && unique.length === 0) {
          return { ok: false, error: 'NO_GROQ_VISION' };
        }
        if (unique.length > 0) candidates = unique.slice(0, 4);
      }
    } catch {
      // Si falla el listado, seguimos con el modelo por defecto
    }

    const errors: string[] = [];
    for (const modelToUse of candidates) {
      // Para modelos de visión, evitamos el rol 'system' separado por compatibilidad
      const finalMessages =
        requireVision && systemText
          ? [
              ...messages.slice(0, -1),
              {
                role: 'user' as const,
                content: Array.isArray(messages[messages.length - 1]?.content)
                  ? [
                      {
                        type: 'text',
                        text: `${systemText}\n\n${messages[messages.length - 1].content[0]?.text || ''}`,
                      },
                      ...messages[messages.length - 1].content.slice(1),
                    ]
                  : `${systemText}\n\n${messages[messages.length - 1]?.content || ''}`,
              },
            ]
          : [
              ...(systemText ? [{ role: 'system', content: systemText }] : []),
              ...messages,
            ];

      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cleanKey}`,
        },
        body: JSON.stringify({
          model: modelToUse,
          messages: finalMessages,
          temperature: 0.4,
          max_tokens: maxTokens,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text =
          data.choices?.[0]?.message?.content ||
          data.choices?.[0]?.message?.reasoning ||
          '';
        if (text.trim()) {
          return { ok: true, model: `groq (${modelToUse})`, text };
        }
        errors.push(`Vacío (${modelToUse})`);
      } else {
        const errBody = await res.text();
        errors.push(`HTTP ${res.status} (${modelToUse}): ${errBody.slice(0, 110)}`);
      }
    }
    return { ok: false, error: errors[0] || 'Sin respuesta de Groq' };
  } catch (e: any) {
    return { ok: false, error: `Error de red: ${e?.message || 'Sin conexión'}` };
  }
}

async function callGeminiApi(
  apiKey: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; model?: string; text?: string; error?: string }> {
  const cleanKey = apiKey.trim().replace(/^["']|["']$/g, '');
  const endpoints: { model: string; url: string }[] = [
    { model: 'gemini-2.5-flash', url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent' },
    { model: 'gemini-2.0-flash', url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent' },
  ];

  if (cleanKey.startsWith('AQ.')) {
    endpoints.push(
      { model: 'vertex-gemini-2.5-flash', url: `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(cleanKey)}` },
      { model: 'vertex-gemini-2.0-flash', url: `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(cleanKey)}` }
    );
  }

  let lastErr = '';
  for (const ep of endpoints) {
    try {
      const res = await fetch(ep.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': cleanKey,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        return { ok: true, model: ep.model, text };
      }
      const errBody = await res.text();
      lastErr = `HTTP ${res.status}: ${errBody.slice(0, 140)}`;
      if (res.status !== 404 && res.status !== 401) break;
    } catch (e: any) {
      lastErr = `Error de red: ${e?.message || 'Sin conexión'}`;
      break;
    }
  }
  return { ok: false, error: lastErr || 'Error desconocido' };
}

function cleanDisplayText(input: string): string {
  let text = input || '';
  // Quitar cualquier bloque de código cerrado o truncado (```json ... ``` o ``` ...)
  text = text.replace(/```(?:json)?[\s\S]*?```/gi, '');
  text = text.replace(/```(?:json)?[\s\S]*$/gi, '');
  // Quitar objetos JSON sueltos que empiecen con { "title" o { "blocks" (cerrados o truncados)
  const rawJsonIdx = text.search(/\{\s*"(?:title|modality|blocks)"\s*:/i);
  if (rawJsonIdx !== -1) {
    text = text.slice(0, rawJsonIdx);
  }
  // Quitar menciones técnicas tipo "Aquí tienes el bloque JSON:" al final
  text = text.replace(/(?:aquí tienes|adjunto|te dejo)[^\n]*json[^\n]*:?\s*$/gi, '');
  // Limpiar formato Markdown para que se lea en letra normal y nítida
  text = text
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text;
}

function extractBalancedJsonObject(raw: string): string | null {
  const start = raw.search(/\{\s*"(?:title|modality|blocks|id|workout|durationMin|scheduledDate)"\s*:/i);
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < raw.length; i++) {
    const ch = raw[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === '\\') {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return raw.slice(start, i + 1);
      }
    }
  }
  return null;
}

function tryParseJsonLenient(candidate: string): any | null {
  try {
    return JSON.parse(candidate);
  } catch {
    // Limpiar comentarios de línea y comas sobrantes típicas de respuestas LLM
    const cleaned = candidate
      .replace(/\/\/[^\n]*/g, '')
      .replace(/,\s*([}\]])/g, '$1')
      .trim();
    try {
      return JSON.parse(cleaned);
    } catch {
      return null;
    }
  }
}

function parseAiCoachResponse(rawContent: string, idPrefix: string): { text: string; workout?: Workout } {
  const candidates: string[] = [];
  const fencedRegex = /```(?:json)?\s*([\s\S]*?)\s*```/gi;
  let match: RegExpExecArray | null;
  while ((match = fencedRegex.exec(rawContent)) !== null) {
    if (match[1]?.trim()) candidates.push(match[1].trim());
  }
  const balanced = extractBalancedJsonObject(rawContent);
  if (balanced) candidates.push(balanced);

  let parsedWorkout: Workout | undefined = undefined;

  for (const candidateJson of candidates) {
    const parsed = tryParseJsonLenient(candidateJson);
    const rawJson = parsed?.workout && typeof parsed.workout === 'object' ? parsed.workout : parsed;
    if (rawJson && Array.isArray(rawJson.blocks) && rawJson.blocks.length > 0) {
      const cleanedBlocks = rawJson.blocks.map((blk: any, bIdx: number) => ({
        ...blk,
        id: blk?.id || `b_${bIdx + 1}`,
        instructions: blk?.instructions ? cleanDisplayText(String(blk.instructions)) : undefined,
      }));
      parsedWorkout = normalizeWorkout({
        ...rawJson,
        id: `${idPrefix}_${Date.now()}`,
        status: 'planned',
        generatedByAi: true,
        blocks: cleanedBlocks,
      });
      break;
    }
  }

  const cleanText = cleanDisplayText(rawContent);
  return {
    text: cleanText || 'Aquí tienes tu sesión preparada para hoy.',
    workout: parsedWorkout,
  };
}

export async function askGeminiCoach(
  userMessage: string,
  profile: UserProfile,
  recentWorkouts: Workout[],
  chatHistory: ChatMessage[],
  statEntries: StatEntry[] = [],
  records: PersonalRecord[] = [],
  imageDataUrl?: string
): Promise<{ text: string; workout?: Workout }> {
  // Si no hay API key guardada, usamos el motor algorítmico inteligente con memoria local
  if (!profile.geminiApiKey || profile.geminiApiKey.trim() === '') {
    if (imageDataUrl) {
      return {
        text: 'Para leer fotos y crear automáticamente el entrenamiento de la imagen necesito que enlaces tu clave gratuita de Groq (o Gemini) arriba en "🔑 Enlazar IA".',
      };
    }
    return generateLocalFallbackResponse(userMessage, profile, recentWorkouts, statEntries);
  }

  const apiKey = profile.geminiApiKey.trim();

  // Memoria de entrenamientos recientes (qué ha hecho y cómo se ha sentido)
  const historySummary = recentWorkouts
    .filter((w) => w.status === 'completed')
    .slice(0, 8)
    .map((w) => ({
      title: w.title,
      modality: w.modality,
      date: w.scheduledDate,
      rpe: w.postRpe,
      durationMin: w.durationMin,
      notes: w.athleteNotes,
    }));

  // Memoria de marcas personales y progresos por disciplina
  const recentStats = statEntries.slice(0, 12).map((s) => ({
    cat: s.category,
    name: s.name,
    kg: s.weightKg,
    reps: s.reps,
    distM: s.distanceM,
    sec: s.durationSec,
    watts: s.watts,
    date: s.date,
  }));

  const systemInstruction = `
Eres el Entrenador Personal de Élite de "HyroxLab" con MEMORIA COMPLETA del atleta. Tu misión es guiar al atleta, analizar lo que lleva haciendo, enseñarle cómo mejorar su técnica/ritmo/cargas y prescribir entrenamientos VARIADOS y PROGRESIVOS (nunca repitas el mismo entreno seguido).

[PERFIL Y MEMORIA DEL ATLETA]
- Nombre: ${profile.name}
- Objetivo principal del atleta: ${profile.trainingGoal || 'Mejorar rendimiento general en Hyrox, carrera y fuerza'}
- Nivel: ${profile.fitnessLevel ? profile.fitnessLevel.toUpperCase() : 'PENDIENTE DE TEST INICIAL'}
- Limitaciones físicas / Salud actual: ${
    profile.limitations && profile.limitations.length > 0
      ? profile.limitations.join(', ')
      : profile.noImpactEnforced
      ? 'Sin impacto articular'
      : 'Ninguna limitación (entreno libre)'
  }${profile.customLimitationNote ? ` | Nota médica: ${profile.customLimitationNote}` : ''}
- Test Inicial Completado: ${profile.assessmentCompleted ? 'SÍ' : 'NO (Si es su primera vez o pide empezar, indícale hacer primero el Test Inicial de Nivel)'}
- Semana de Progresión: Semana ${profile.progressionWeek || 1} (Ciclo 4 semanas: 1=Base, 2=+4%, 3=+8%, 4=Descarga)
- Peso: ${profile.weightKg} kg | FC Reposo: ${profile.restingHr} bpm | FC Máx: ${profile.maxHr} bpm
- FTP Bici: ${profile.bikeFtpWatts} W | FTP Remo: ${profile.rowFtpWatts} W
- Últimos entrenamientos completados: ${JSON.stringify(historySummary)}
- Marcas recientes (Pesas, CrossFit, Remo, Bici, Natación): ${JSON.stringify(recentStats)}
- Récords personales: ${JSON.stringify(records.slice(0, 8))}

REGLAS VITALES E INQUEBRANTABLES:
1. LIMITACIONES DEL ATLETA: Respeta SIEMPRE sus limitaciones actuales (${
    profile.limitations && profile.limitations.length > 0
      ? profile.limitations.join(', ')
      : profile.noImpactEnforced
      ? 'Sin impacto articular'
      : 'Sin restricciones'
  }${profile.customLimitationNote ? ` - ${profile.customLimitationNote}` : ''}).
   - Si tiene "Sin impacto articular" o "Rodilla" o "Tobillo": PROHIBIDO prescribir carrera, saltos, comba, box jumps, o burpees con salto (sustituye por Remo, BikeErg, SkiErg, Step-Ups y Step-Burpees).
   - Si tiene "Hombro" o "Lumbar": evita sobrecargar esa articulación y propón alternativas seguras.
2. VATIOS ABSOLUTOS Y RITMOS: Para bici/remo prescribe vatios exactos (W), NUNCA porcentajes.
   - Z2 Bici: ${Math.round(profile.bikeFtpWatts * 0.65)} W | Z4 Bici: ${Math.round(profile.bikeFtpWatts * 0.95)} W.
   - Z2 Remo: ${Math.round(profile.rowFtpWatts * 0.68)} W | Z4 Remo: ${Math.round(profile.rowFtpWatts * 0.96)} W.
3. MEMORIA Y ENSEÑANZA: Menciona explícitamente sus sesiones recientes o marcas cuando sea relevante (ej. "Vi que en tu último entreno tuviste RPE 8...", "Para superar tus 110kg en sentadilla..."), dale consejos concretos para mejorar y varía los formatos (EMOM, AMRAP, pirámides, intervalos, fuerza).
4. TONO Y TEXTO LIMPIO: Cercano, motivador, técnico, en español. Escribe la explicación en texto normal y nítido (sin asteriscos **, sin almohadillas ###, sin formato Markdown y SIN mencionar la palabra JSON).
5. FORMATO JSON SI PRESCRIBES SESIÓN:
   Si el atleta pide o necesita un entrenamiento hoy, incluye SIEMPRE al final (separado de tu texto normal) un bloque JSON exacto y completo:
   \`\`\`json
   {
     "title": "Nombre variado de la sesión",
     "modality": "hyrox_adapted" | "crossfit_no_impact" | "strength" | "bike_erg" | "rowing" | "swimming",
     "durationMin": 45,
     "blocks": [
       {
         "id": "b1",
         "blockType": "warmup" | "main" | "intervals" | "emom" | "amrap" | "cooldown",
         "title": "Título del bloque",
         "instructions": "Detalles y consejos técnicos",
         "rounds": 1,
         "sets": [
           {
             "id": "s1",
             "exerciseName": "Remo Ergómetro (RowErg)",
             "targetWatts": 210,
             "targetDistanceM": 1000,
             "targetRestSec": 60,
             "completed": false
           }
         ]
       }
     ]
   }
   \`\`\`
`;

  const todayIso = new Date().toISOString().split('T')[0];
  const effectivePrompt = imageDataUrl
    ? `${userMessage}\n\n[INSTRUCCIÓN DE IMAGEN]: Lee con atención todos los ejercicios, estaciones, series, repeticiones, pesos (targetWeightKg), distancias en metros (targetDistanceM), tiempos en segundos (targetDurationSec), vatios (targetWatts), duración total (durationMin), calorías (calories), pulsaciones (heartRate: { avgHr, maxHr }) y fecha (scheduledDate en formato YYYY-MM-DD, hoy es ${todayIso}) que aparezcan en la foto o captura de pantalla, y genera exactamente ese entrenamiento en el bloque JSON final para poder guardarlo directo en Estadísticas e Historial.`
    : userMessage;

  // Soporte directo para Groq (gsk_...) 100% gratis sin tarjeta
  if (apiKey.startsWith('gsk_')) {
    const userContent: any = imageDataUrl
      ? [
          { type: 'text', text: effectivePrompt },
          { type: 'image_url', image_url: { url: imageDataUrl } },
        ]
      : effectivePrompt;

    const groqMessages = [
      ...chatHistory
        .filter((m) => m.sender === 'user' || m.sender === 'coach')
        .slice(-8)
        .map((m) => ({
          role: (m.sender === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
          content: m.text,
        })),
      { role: 'user' as const, content: userContent },
    ];
    const groqRes = await callGroqApi(apiKey, systemInstruction, groqMessages, 2400, Boolean(imageDataUrl));
    if (!groqRes.ok && imageDataUrl) {
      // Si Groq no tiene modelo de visión activo en esta cuenta, leemos la foto en el navegador con OCR
      // y le pasamos el texto extraído al modelo de texto de Groq que sí funciona.
      const ocrText = await extractTextFromImageOcr(imageDataUrl);
      if (ocrText.length > 3) {
        const ocrMessages = [
          ...groqMessages.slice(0, -1),
          {
            role: 'user' as const,
            content: `${effectivePrompt}\n\n[TEXTO LEÍDO DE LA FOTO]:\n${ocrText}`,
          },
        ];
        const ocrGroqRes = await callGroqApi(apiKey, systemInstruction, ocrMessages, 2400, false);
        if (ocrGroqRes.ok) {
          return parseAiCoachResponse(ocrGroqRes.text || '', 'ai');
        }
      }
      return {
        text: 'Tu cuenta gratuita de Groq no tiene modelo de visión activo y no se pudo leer texto claro de la imagen. Prueba con una captura más nítida o escríbeme los ejercicios.',
      };
    }
    if (!groqRes.ok) {
      return generateLocalFallbackResponse(
        userMessage,
        profile,
        recentWorkouts,
        statEntries,
        `(Nota: error con Groq ${groqRes.error}, usando entrenador local)`
      );
    }
    return parseAiCoachResponse(groqRes.text || '', 'ai');
  }

  // Construir historial conversacional para que la IA recuerde mensajes anteriores
  const recentChatTurns = chatHistory
    .filter((m) => m.sender === 'user' || m.sender === 'coach')
    .slice(-8)
    .map((m) => ({
      role: m.sender === 'user' ? 'user' : 'model',
      parts: [{ text: m.text }] as any[],
    }));

  const userParts: any[] = [{ text: effectivePrompt }];
  if (imageDataUrl) {
    const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (match) {
      userParts.push({
        inline_data: {
          mime_type: match[1],
          data: match[2],
        },
      });
    }
  }

  const conversationPayload = [
    ...recentChatTurns,
    {
      role: 'user',
      parts: userParts,
    },
  ];

  const result = await callGeminiApi(apiKey, {
    system_instruction: { parts: [{ text: systemInstruction }] },
    contents: conversationPayload,
    generationConfig: {
      temperature: 0.5,
      maxOutputTokens: 2400,
    },
  });

  if (!result.ok) {
    console.warn('Gemini API Error:', result.error);
    return generateLocalFallbackResponse(
      userMessage,
      profile,
      recentWorkouts,
      statEntries,
      `(Nota: error de conexión con Gemini ${result.error}, usando entrenador local)`
    );
  }

  return parseAiCoachResponse(result.text || '', 'gemini');
}

function generateLocalFallbackResponse(
  userMessage: string,
  profile: UserProfile,
  recentWorkouts: Workout[],
  statEntries: StatEntry[],
  prefixNote = ''
): { text: string; workout?: Workout } {
  const lower = userMessage.toLowerCase();

  // Si aún no ha hecho el Test de Nivel Inicial
  if (
    !profile.assessmentCompleted &&
    !lower.includes('saltar') &&
    (lower.includes('test') || lower.includes('nivel') || lower.includes('empezar') || lower.includes('entren') || lower.includes('hola'))
  ) {
    const assessment = generateInitialAssessmentWorkout(profile);
    return {
      text: `${prefixNote ? prefixNote + '\n\n' : ''}¡Hola ${profile.name}! Como tu entrenador personal, antes de programar tus cargas progresivas necesito evaluar tu punto de partida real.\n\nTe he preparado el **Test Inicial de Nivel** (Bici 10 min + Remo 1.000m + Fuerza 8RM sin impacto). Al completarlo calcularé automáticamente tu nivel y desbloquearé tu plan progresivo semanal.`,
      workout: assessment,
    };
  }

  let duration = 45;
  if (lower.includes('20')) duration = 20;
  else if (lower.includes('30')) duration = 30;
  else if (lower.includes('60') || lower.includes('1 hora')) duration = 60;
  else if (lower.includes('90')) duration = 90;

  let fatigue: 'fresh' | 'normal' | 'tired' = 'normal';
  if (lower.includes('cansado') || lower.includes('fatiga') || lower.includes('suave') || lower.includes('dolor')) {
    fatigue = 'tired';
  } else if (lower.includes('a tope') || lower.includes('fuerte') || lower.includes('energia')) {
    fatigue = 'fresh';
  }

  let modality: any = 'hyrox_adapted';
  if (lower.includes('remo') || lower.includes('row')) modality = 'rowing';
  else if (lower.includes('bici') || lower.includes('bike') || lower.includes('pedal')) modality = 'bike_erg';
  else if (lower.includes('fuerza') || lower.includes('pesas') || lower.includes('gym')) modality = 'strength';
  else if (lower.includes('crossfit') || lower.includes('wod')) modality = 'crossfit_no_impact';
  else if (lower.includes('nadar') || lower.includes('piscina') || lower.includes('natacion')) modality = 'swimming';

  const workout = generatePrescribedWorkout({
    modality,
    durationMin: duration,
    fatigueLevel: fatigue,
    userProfile: profile,
    recentWorkouts,
    statEntries,
  });

  const lastSession = recentWorkouts.find((w) => w.status === 'completed');
  const memoryHint = lastSession
    ? `He revisado tu última sesión ("${lastSession.title}"${lastSession.postRpe ? `, RPE ${lastSession.postRpe}/10` : ''}) para variar los estímulos y seguir progresando en tu Semana ${profile.progressionWeek || 1}. `
    : '';

  const tip =
    fatigue === 'tired'
      ? 'Hoy priorizamos técnica y zona aeróbica suave para recuperar sin castigar articulaciones.'
      : 'Concéntrate en mantener la potencia constante en cada serie y controlar la respiración en los descansos.';

  return {
    text: `${prefixNote ? prefixNote + '\n\n' : ''}${memoryHint}Te he preparado "${workout.title}" (${duration} min sin impacto). ${tip}\n\n💡 *Tip: Si añades tu API Key gratuita de Google Gemini en Ajustes, activaré el análisis conversacional completo con IA.*`,
    workout,
  };
}

/**
 * Analiza las impresiones y sensaciones del atleta al terminar un entrenamiento
 * para darle feedback inmediato de Entrenador Personal y recordarlo en futuras sesiones.
 */
export async function analyzePostWorkoutImpressions(
  workout: Workout,
  profile: UserProfile
): Promise<string> {
  const rpe = workout.postRpe ?? 7;
  const notes = (workout.athleteNotes || '').trim();

  // Fallback local inteligente si no hay API Key de Gemini
  if (!profile.geminiApiKey || profile.geminiApiKey.trim() === '') {
    const lower = notes.toLowerCase();
    if (lower.includes('dolor') || lower.includes('molestia') || lower.includes('rodilla') || lower.includes('hombro') || lower.includes('espalda')) {
      return `Tomo nota de esa molestia, ${profile.name}. Protegemos la zona: en tu próximo entreno reduciré la carga en ese patrón y mantendremos trabajo aeróbico sin impacto. Aplica frío/movilidad suave hoy.`;
    }
    if (rpe >= 9 || lower.includes('cansado') || lower.includes('agotado') || lower.includes('duro')) {
      return `Buen esfuerzo hoy (${workout.durationMin} min, RPE ${rpe}/10). Veo que ha sido exigente; lo tendré en cuenta para programar una sesión de recuperación activa o Zona 2 en tu próximo día y que asimiles la carga.`;
    }
    if (lower.includes('fuerte') || lower.includes('bien') || lower.includes('fácil') || rpe <= 6) {
      return `¡Excelentes sensaciones, ${profile.name}! Con ese RPE ${rpe}/10 y viendo lo bien que te has encontrado, en la siguiente sesión subiremos ligeramente la exigencia progresiva para seguir mejorando.`;
    }
    return `¡Sesión registrada, ${profile.name}! He guardado tus ${workout.durationMin} min (RPE ${rpe}/10)${notes ? ` y tus impresiones ("${notes}")` : ''}. Lo usaré para ajustar tu próxima Pizarra.`;
  }

  const apiKey = profile.geminiApiKey.trim();

  const prompt = `Eres el Entrenador Personal de ${profile.name} (política estricta Cero Impacto, nivel ${profile.fitnessLevel || 'intermedio'}, Semana ${profile.progressionWeek || 1}).
El atleta acaba de terminar el entrenamiento "${workout.title}" (${workout.durationMin} min) con un RPE percibido de ${rpe}/10.
Sus impresiones/sensaciones escritas al terminar son: "${notes || 'Sin comentarios adicionales'}".

Responde en 2-3 frases directas, empáticas y técnicas en español:
1) Valora su esfuerzo y lo que sintió.
2) Dale un consejo práctico de recuperación o técnica.
3) Dile cómo vas a adaptar su próximo entrenamiento en base a estas sensaciones.`;

  const result = apiKey.startsWith('gsk_')
    ? await callGroqApi(apiKey, '', [{ role: 'user', content: prompt }], 300)
    : await callGeminiApi(apiKey, {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.5, maxOutputTokens: 300 },
      });

  if (result.ok && result.text?.trim()) {
    return cleanDisplayText(result.text);
  }

  return `¡Buen trabajo hoy, ${profile.name}! He guardado tus sensaciones (RPE ${rpe}/10) en tu memoria de entrenamiento para adaptar la próxima sesión.`;
}

export async function testGeminiConnection(apiKey: string): Promise<{ ok: boolean; message: string }> {
  const cleanKey = apiKey.trim().replace(/^["']|["']$/g, '');
  if (!cleanKey) {
    return { ok: false, message: 'La casilla de la API Key está vacía.' };
  }
  if (cleanKey.startsWith('gsk_')) {
    const groqTest = await callGroqApi(cleanKey, '', [{ role: 'user', content: 'Responde solo: OK' }], 10);
    if (groqTest.ok) {
      return { ok: true, message: `¡Conectado con éxito usando ${groqTest.model}!` };
    }
    return { ok: false, message: groqTest.error || 'No se pudo conectar con Groq.' };
  }
  if (!cleanKey.startsWith('AIza') && !cleanKey.startsWith('AQ.')) {
    return {
      ok: false,
      message: `La clave debe empezar por "AIza...", "AQ." (Gemini) o "gsk_" (Groq gratis).`,
    };
  }

  const result = await callGeminiApi(cleanKey, {
    contents: [{ role: 'user', parts: [{ text: 'Responde solo: OK' }] }],
    generationConfig: { maxOutputTokens: 10 },
  });

  if (result.ok) {
    return { ok: true, message: `¡Conectado con éxito usando ${result.model}!` };
  }
  return { ok: false, message: result.error || 'No se pudo conectar con Gemini.' };
}
