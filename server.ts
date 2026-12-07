import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FunctionDeclaration,
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type Content,
  type LiveServerMessage,
} from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import {
  buildDecraftSystemPrompt,
  createDefaultDecraftSession,
  executeDecraftTool,
  type DecraftEditorAction,
  type DecraftEditorContext,
  type DecraftSessionState,
} from './src/utils/decraftEngine.ts';
import {
  buildAttachmentPromptSummary,
  getChatModelById,
  type ChatModelId,
} from './src/utils/chatComposerLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('La clave GEMINI_API_KEY no está configurada en el entorno del servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let cachedLiveAi: GoogleGenAI | null = null;
function getLiveGeminiClient(): GoogleGenAI {
  if (cachedLiveAi) return cachedLiveAi;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('La clave GEMINI_API_KEY no está configurada en el entorno del servidor.');
  }
  cachedLiveAi = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return cachedLiveAi;
}

interface ChatHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

interface IncomingChatAttachment {
  name: string;
  kind: 'image' | 'pdf' | 'video' | 'file';
  mimeType: string;
  dataBase64?: string;
}

const decraftTools: FunctionDeclaration[] = [
  {
    name: 'estimate_cost',
    description:
      'Calcula el costo exacto en créditos, el saldo restante y el tiempo aproximado antes de proponer un plan al usuario. Úsala siempre antes de mostrar un plan con acciones.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        actions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            'Lista de claves de acciones: cut_silences, animated_subtitles, export_1080p, create_thumbnail, create_image, create_motion_graphic, create_voice, dubbing, translate_subtitles, edit_timeline, extract_clips, suggest_title, transcribe, create_video.',
        },
        optionsCount: {
          type: Type.NUMBER,
          description: 'Cantidad de opciones a crear (por defecto 3 en miniaturas o imágenes).',
        },
      },
      required: ['actions'],
    },
  },
  {
    name: 'get_style',
    description: 'Obtiene el estilo guardado del usuario y el kit de marca actual.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        scope: { type: Type.STRING, description: 'Opcional: all' },
      },
    },
  },
  {
    name: 'save_style',
    description: 'Guarda una preferencia de estilo recurrente en la memoria del usuario.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        styleNote: { type: Type.STRING, description: 'Descripción breve del estilo preferido.' },
      },
      required: ['styleNote'],
    },
  },
  {
    name: 'analyze_video',
    description: 'Lee los metadatos y el estado actual del proyecto de video sin gastar créditos.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        focus: { type: Type.STRING, description: 'Aspecto a revisar del video.' },
      },
    },
  },
  {
    name: 'detect_silences',
    description: 'Ejecuta corte de silencios (solo usar después de aprobación explícita del usuario).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        thresholdSeconds: { type: Type.NUMBER, description: 'Umbral mínimo en segundos, ej. 0.6.' },
      },
    },
  },
  {
    name: 'add_subtitles',
    description: 'Agrega o actualiza subtítulos/texto en pantalla (solo usar después de aprobación explícita).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        text: { type: Type.STRING, description: 'Texto o subtítulo a colocar en pantalla.' },
        size: { type: Type.STRING, description: 'Tamaño: pequeño, mediano o grande.' },
        language: { type: Type.STRING, description: 'Idioma de los subtítulos.' },
      },
    },
  },
  {
    name: 'edit_timeline',
    description: 'Aplica cambios en la línea de tiempo como formato o velocidad (solo después de aprobación).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        aspectRatio: { type: Type.STRING, description: 'Formato opcional: 16:9, 9:16 o 1:1.' },
        speed: { type: Type.NUMBER, description: 'Velocidad opcional entre 0.5 y 2.' },
        description: { type: Type.STRING, description: 'Resumen del ajuste realizado.' },
      },
    },
  },
  {
    name: 'suggest_title',
    description: 'Aplica o propone un título para el video (solo aplicar texto al editor tras aprobación).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        selectedTitle: { type: Type.STRING, description: 'Título seleccionado para mostrar en el video.' },
      },
      required: ['selectedTitle'],
    },
  },
  {
    name: 'extract_clips',
    description: 'Extrae clips destacados del video (solo después de aprobación).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        count: { type: Type.NUMBER, description: 'Cantidad de clips a extraer.' },
      },
    },
  },
  {
    name: 'transcribe',
    description: 'Transcribe el audio del video (solo después de aprobación).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        language: { type: Type.STRING, description: 'Idioma del audio.' },
      },
    },
  },
  {
    name: 'export',
    description: 'Prepara la exportación final del video (solo después de aprobación).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        resolution: { type: Type.STRING, description: 'Resolución, ej. 1080p.' },
      },
    },
  },
  {
    name: 'create_thumbnail',
    description: 'Genera opciones de miniatura en modo Craft (solo después de aprobación explícita).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        text: { type: Type.STRING, description: 'Texto exacto para la miniatura.' },
        optionsCount: { type: Type.NUMBER, description: 'Número de opciones (por defecto 3).' },
      },
    },
  },
  {
    name: 'create_image',
    description: 'Genera opciones de imagen en modo Craft (solo después de aprobación explícita).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        prompt: { type: Type.STRING, description: 'Descripción visual de la imagen.' },
        optionsCount: { type: Type.NUMBER, description: 'Número de opciones (por defecto 3).' },
      },
    },
  },
  {
    name: 'create_motion_graphic',
    description: 'Crea un gráfico animado en modo Craft (solo después de aprobación explícita).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        description: { type: Type.STRING, description: 'Descripción del gráfico animado.' },
      },
    },
  },
  {
    name: 'create_voice',
    description: 'Genera locución de voz en modo Craft (solo después de aprobación explícita).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        script: { type: Type.STRING, description: 'Texto a narrar.' },
      },
    },
  },
  {
    name: 'create_video',
    description: 'Genera video con IA de alta calidad (exclusivo plan Agency, solo tras aprobación).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        prompt: { type: Type.STRING, description: 'Descripción del video a generar.' },
      },
    },
  },
];

async function generateWithFallback(
  ai: GoogleGenAI,
  contents: Content[],
  systemInstruction: string,
  thinkingLevel: ThinkingLevel,
  preferredApiModel: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite' = 'gemini-4-hydrogen',
) {
  const callModel = async (modelName: string) =>
    ai.models.generateContent({
      model: modelName,
      contents,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: decraftTools }],
        thinkingConfig:
          modelName === 'gemini-3.1-flash-lite'
            ? undefined
            : { thinkingLevel },
      },
    });

  const attempts =
    preferredApiModel === 'gemini-3.1-flash-lite'
      ? [
          { model: 'gemini-3.1-flash-lite', delayMs: 0 },
          { model: 'gemini-4-hydrogen', delayMs: 400 },
        ]
      : [
          { model: 'gemini-4-hydrogen', delayMs: 0 },
          { model: 'gemini-4-hydrogen', delayMs: 500 },
          { model: 'gemini-3.1-flash-lite', delayMs: 300 },
        ];

  let lastErr: unknown = null;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((r) => setTimeout(r, attempt.delayMs));
    }
    try {
      return await callModel(attempt.model);
    } catch (err) {
      lastErr = err;
      const errStr = err instanceof Error ? err.message : String(err);
      const isTransient =
        errStr.includes('503') ||
        errStr.includes('UNAVAILABLE') ||
        errStr.includes('429');
      if (!isTransient) {
        throw err;
      }
    }
  }

  throw lastErr ?? new Error('El servicio de IA está saturado temporalmente.');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.post('/api/chat', async (req, res) => {
    const startedAt = Date.now();
    try {
      const body = req.body as {
        message?: string;
        history?: ChatHistoryItem[];
        editorContext?: DecraftEditorContext;
        sessionState?: Partial<DecraftSessionState>;
        selectedModel?: ChatModelId;
        attachments?: IncomingChatAttachment[];
      };

      const rawUserMessage = typeof body?.message === 'string' ? body.message.trim() : '';
      const attachments = Array.isArray(body?.attachments) ? body.attachments : [];
      if (!rawUserMessage && attachments.length === 0) {
        res.status(400).json({ error: 'El mensaje no puede estar vacío.' });
        return;
      }

      const ai = getGeminiClient();
      const ctx = body.editorContext;
      const mode = ctx?.mode ?? 'Automático';
      const chosenModel = getChatModelById(body.selectedModel);
      let currentSession: DecraftSessionState = {
        ...createDefaultDecraftSession(),
        ...(body.sessionState ?? {}),
      };

      const attachmentSummary = buildAttachmentPromptSummary(attachments);
      const userPromptText = [attachmentSummary, rawUserMessage]
        .filter(Boolean)
        .join('\n')
        .trim();

      const userParts: Content['parts'] = [];
      for (const item of attachments) {
        if (
          item.kind === 'image' &&
          typeof item.dataBase64 === 'string' &&
          item.dataBase64.length > 0 &&
          typeof item.mimeType === 'string' &&
          item.mimeType.startsWith('image/')
        ) {
          userParts.push({
            inlineData: {
              mimeType: item.mimeType,
              data: item.dataBase64,
            },
          });
        }
      }
      userParts.push({ text: userPromptText });

      const history = Array.isArray(body.history) ? body.history.slice(-10) : [];
      const loopContents: Content[] = [
        ...history.map((entry) => ({
          role: entry.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: entry.text }],
        })),
        {
          role: 'user',
          parts: userParts,
        },
      ];

      const thinkingLevel =
        mode === 'Rápido' || chosenModel.thinkingPreset === 'LOW'
          ? ThinkingLevel.LOW
          : chosenModel.thinkingPreset === 'HIGH'
            ? ThinkingLevel.HIGH
            : ThinkingLevel.MEDIUM;

      const editorActions: DecraftEditorAction[] = [];
      let finalResponse;

      for (let step = 0; step < 4; step++) {
        const systemInstruction = buildDecraftSystemPrompt(currentSession, ctx);
        const response = await generateWithFallback(
          ai,
          loopContents,
          systemInstruction,
          thinkingLevel,
          chosenModel.apiModel,
        );
        finalResponse = response;

        const fnCalls = response.functionCalls;
        const modelContent = response.candidates?.[0]?.content;
        if (!fnCalls || fnCalls.length === 0 || !modelContent) {
          break;
        }

        loopContents.push(modelContent);

        const responseParts = fnCalls.map((call) => {
          const outcome = executeDecraftTool(
            call.name ?? '',
            (call.args as Record<string, unknown>) ?? {},
            currentSession,
            ctx,
          );
          currentSession = outcome.updatedSession;
          if (outcome.editorAction) {
            editorActions.push(outcome.editorAction);
          }
          return {
            functionResponse: {
              id: call.id,
              name: call.name ?? '',
              response: outcome.result,
            },
          };
        });

        loopContents.push({
          role: 'user',
          parts: responseParts,
        });
      }

      const replyText = (finalResponse?.text ?? '').trim();
      if (!replyText) {
        res.status(502).json({ error: 'El modelo no devolvió texto en la respuesta.' });
        return;
      }

      const elapsedSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      res.json({
        reply: replyText,
        durationSeconds: elapsedSeconds,
        updatedSession: currentSession,
        editorActions,
      });
    } catch (error) {
      const rawMessage =
        error instanceof Error
          ? error.message
          : 'Error inesperado al consultar el asistente.';
      console.error('Error en /api/chat:', rawMessage);

      let friendlyMessage = rawMessage;
      if (rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')) {
        friendlyMessage =
          'El modelo está recibiendo mucha demanda ahora mismo. Intenta nuevamente en unos segundos.';
      } else if (rawMessage.includes('API_KEY') || rawMessage.includes('403') || rawMessage.includes('400')) {
        friendlyMessage =
          'Verifica la clave GEMINI_API_KEY en Settings > Secrets para usar el asistente.';
      }

      res.status(500).json({ error: friendlyMessage });
    }
  });

  app.post('/api/live/transcribe', async (req, res) => {
    try {
      const body = req.body as {
        audioBase64?: unknown;
        format?: unknown;
      };

      const audioBase64 =
        typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      if (!audioBase64 || audioBase64.length > 10_000_000) {
        res.status(400).json({ error: 'Audio inválido o demasiado grande.' });
        return;
      }

      const allowedFormats = new Set(['wav', 'mp3', 'm4a', 'webm', 'ogg']);
      const requestedFormat =
        typeof body?.format === 'string' ? body.format.toLowerCase() : 'wav';
      const format = allowedFormats.has(requestedFormat) ? requestedFormat : 'wav';

      const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
      if (openRouterKey) {
        try {
          const upstream = await fetch('https://openrouter.ai/api/v1/audio/transcriptions', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${openRouterKey}`,
              'Content-Type': 'application/json',
              'HTTP-Referer': process.env.APP_URL || `http://localhost:${PORT}`,
              'X-OpenRouter-Title': 'DECRAFT Live',
            },
            body: JSON.stringify({
              model: 'fish-audio/transcribe-2-pro:free',
              input_audio: {
                data: audioBase64,
                format,
              },
            }),
          });

          const payload = (await upstream.json().catch(() => ({}))) as {
            text?: string;
          };
          if (upstream.ok && typeof payload.text === 'string') {
            res.json({ text: payload.text.trim(), provider: 'openrouter' });
            return;
          }
        } catch {
          // Fall back to Gemini transcription if OpenRouter fails
        }
      }

      const ai = getGeminiClient();
      const mimeType =
        format === 'wav'
          ? 'audio/wav'
          : format === 'mp3'
            ? 'audio/mp3'
            : format === 'ogg'
              ? 'audio/ogg'
              : 'audio/webm';

      const transcribeAudio = async (modelName: string) =>
        ai.models.generateContent({
          model: modelName,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: audioBase64,
                },
              },
              {
                text: 'Transcribe exactamente lo que dice la persona en español. Devuelve únicamente el texto transcrito sin comillas ni notas. Si solo hay silencio o ruido de fondo sin palabras claras, responde una cadena vacía.',
              },
            ],
          },
        });

      let geminiResponse;
      try {
        geminiResponse = await transcribeAudio('gemini-3.5-transcribe');
      } catch {
        geminiResponse = await transcribeAudio('gemini-4-hydrogen');
      }

      const cleanedText = (geminiResponse.text ?? '')
        .replace(/^["'«“]+|["'»”]+$/g, '')
        .trim();

      res.json({
        text: cleanedText,
        provider: 'gemini',
      });
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Error inesperado al transcribir audio en vivo.';
      res.status(500).json({ error: msg });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });

  const liveWss = new WebSocketServer({
    server: httpServer,
    path: '/live-ws',
  });

  liveWss.on('connection', async (clientWs) => {
    let liveSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let isClosing = false;

    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      const liveAi = getLiveGeminiClient();
      liveSession = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Zephyr' },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MINIMAL,
          },
          systemInstruction:
            'Eres DECRAFT Live, el director creativo de voz y video en tiempo real de DECRAFT. Responde siempre en español con tono cercano, claro, conciso y natural, ayudando a planificar ediciones, guiones, ritmo, miniaturas o analizar imágenes y cámara en directo.',
        },
        callbacks: {
          onopen: () => {
            sendJson({ type: 'ready' });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (!content) return;

            if (content.inputTranscription?.text) {
              sendJson({
                type: 'inputTranscript',
                text: content.inputTranscription.text,
              });
            }
            if (content.outputTranscription?.text) {
              sendJson({
                type: 'outputTranscript',
                text: content.outputTranscription.text,
              });
            }
            for (const part of content.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendJson({
                  type: 'audio',
                  data: part.inlineData.data,
                });
              }
            }
            if (content.interrupted) {
              sendJson({ type: 'interrupted' });
            }
            if (content.turnComplete) {
              sendJson({ type: 'turnComplete' });
            }
          },
          onerror: (errEvent) => {
            const msg =
              errEvent instanceof Error
                ? errEvent.message
                : 'Error de conexión con Gemini Live.';
            sendJson({ type: 'error', message: msg });
          },
          onclose: () => {
            if (!isClosing) {
              sendJson({ type: 'closed' });
            }
          },
        },
      });
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : 'No se pudo iniciar la sesión de DECRAFT Live.';
      sendJson({ type: 'error', message: errMsg });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!liveSession) return;
      try {
        const parsed = JSON.parse(raw.toString()) as {
          type?: string;
          data?: string;
          mimeType?: string;
          text?: string;
        };

        if (parsed.type === 'audio' && parsed.data) {
          liveSession.sendRealtimeInput({
            audio: {
              data: parsed.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (parsed.type === 'video' && parsed.data) {
          liveSession.sendRealtimeInput({
            video: {
              data: parsed.data,
              mimeType: parsed.mimeType || 'image/jpeg',
            },
          });
        } else if (parsed.type === 'text' && parsed.text) {
          liveSession.sendRealtimeInput({ text: parsed.text });
        }
      } catch {
        // Ignore malformed client payloads
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      try {
        liveSession?.close();
      } catch {
        // Ignore close errors
      }
      liveSession = null;
    });
  });
}

startServer();
