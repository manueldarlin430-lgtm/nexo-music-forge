import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const app = express();
app.use(express.json({ limit: '1mb' }));

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

app.get('/api/gemini/status', (_req, res) => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const configured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  res.json({ configured });
});

app.post('/api/gemini/ideas', async (req, res) => {
  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({
      code: 'GEMINI_NOT_CONFIGURED',
      error:
        'Gemini no está configurado en este entorno. El resto del estudio funciona completamente gratis y de forma local sin Gemini.',
    });
    return;
  }

  const body = req.body ?? {};
  const genre = String(body.genre ?? 'Música original').slice(0, 80);
  const subgenre = String(body.subgenre ?? '').slice(0, 80);
  const mood = String(body.mood ?? 'Energético y emotivo').slice(0, 80);
  const topic = String(body.topic ?? 'Superación y alegría').slice(0, 180);
  const language = String(body.language ?? 'Español').slice(0, 50);
  const bpm = Number.isFinite(Number(body.bpm)) ? Number(body.bpm) : 120;
  const musicalKey = String(body.musicalKey ?? 'Am').slice(0, 30);
  const timeSignature = String(body.timeSignature ?? '4/4').slice(0, 10);
  const existingTitle = String(body.title ?? '').slice(0, 100);

  const prompt = [
    `Genera ideas creativas y 100% originales para una canción con estos datos:`,
    `- Título actual (si hay): ${existingTitle || 'Sin definir'}`,
    `- Género: ${genre}${subgenre ? ` (${subgenre})` : ''}`,
    `- Ambiente: ${mood}`,
    `- Tema central: ${topic}`,
    `- Idioma de la letra: ${language}`,
    `- BPM de referencia: ${bpm}`,
    `- Tonalidad de referencia: ${musicalKey}`,
    `- Compás: ${timeSignature}`,
    ``,
    `Reglas:`,
    `- TODO el texto explicativo, títulos, estructura y consejos deben estar en español.`,
    `- La letra debe estar escrita en ${language}, ser totalmente original, apta para creadores de contenido y sin copiar canciones existentes.`,
    `- Incluye progresión de acordes estándar (ejemplo: "Am", "F", "C", "G", "Dm", "E7").`,
    `- No menciones voces clonadas ni prometas generación de audio vocal realista.`,
  ].join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'Eres un asesor musical y letrista profesional para compositores independientes. Respondes exclusivamente en JSON válido siguiendo el esquema solicitado.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            titulos: {
              type: 'array',
              items: { type: 'string' },
              description: 'De 3 a 5 títulos originales para la canción.',
            },
            bpmSugerido: {
              type: 'number',
              description: 'Tempo sugerido en BPM entre 55 y 190.',
            },
            tonalidadSugerida: {
              type: 'string',
              description: 'Tonalidad sugerida, ejemplo: Am, C, Dm, G, F#m.',
            },
            progresionAcordes: {
              type: 'array',
              items: { type: 'string' },
              description: 'De 4 a 6 acordes en notación americana, ejemplo: ["Am", "F", "C", "G"].',
            },
            instrumentosSugeridos: {
              type: 'array',
              items: { type: 'string' },
              description: 'De 4 a 6 instrumentos recomendados para el arreglo.',
            },
            estructuraSugerida: {
              type: 'array',
              items: { type: 'string' },
              description: 'Secciones recomendadas en orden, ejemplo: ["Intro (4 compases)", "Verso 1 (8 compases)", "Coro (8 compases)"].',
            },
            letraOriginal: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  tipo: {
                    type: 'string',
                    description: 'Tipo de sección: intro, verso, precoro, coro, puente u outro.',
                  },
                  etiqueta: {
                    type: 'string',
                    description: 'Etiqueta legible en español, ejemplo: Verso 1, Coro.',
                  },
                  texto: {
                    type: 'string',
                    description: 'Líneas de la letra original separadas por salto de línea.',
                  },
                },
                required: ['tipo', 'etiqueta', 'texto'],
              },
              description: 'Letra original estructurada (Verso 1, Coro, Puente).',
            },
            consejoProduccion: {
              type: 'string',
              description: 'Consejo breve y práctico de ritmo, dinámica o mezcla.',
            },
          },
          required: [
            'titulos',
            'bpmSugerido',
            'tonalidadSugerida',
            'progresionAcordes',
            'instrumentosSugeridos',
            'estructuraSugerida',
            'letraOriginal',
            'consejoProduccion',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({
        code: 'EMPTY_RESPONSE',
        error: 'Gemini respondió sin contenido. Intenta nuevamente o continúa editando tu letra manualmente.',
      });
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      res.status(502).json({
        code: 'INVALID_JSON',
        error: 'No se pudo leer la respuesta de Gemini. Intenta nuevamente.',
      });
      return;
    }

    res.json({ ok: true, ideas: parsed });
  } catch (err: unknown) {
    const errorObj = err as { status?: number; message?: string; code?: string };
    const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;
    const message = String(errorObj?.message || 'Error al consultar Gemini.');

    if (status === 429 || message.includes('RESOURCE_EXHAUSTED') || message.toLowerCase().includes('quota')) {
      res.status(429).json({
        code: 'QUOTA_EXCEEDED',
        error:
          'Se alcanzó el límite gratuito temporal de Gemini. Puedes seguir usando todo el estudio, escribir tus letras y exportar sin restricciones.',
      });
      return;
    }

    if (status === 400 || status === 403 || message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      res.status(403).json({
        code: 'API_KEY_ERROR',
        error:
          'La clave de Gemini no está autorizada o no es válida en este momento. El estudio local sigue funcionando al 100%.',
      });
      return;
    }

    res.status(502).json({
      code: 'UPSTREAM_ERROR',
      error:
        'Gemini no está disponible temporalmente. Puedes seguir componiendo, editando letras y exportando normalmente.',
    });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NEXO MUSIC FORGE activo en http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Error al iniciar el servidor:', err);
  process.exit(1);
});
