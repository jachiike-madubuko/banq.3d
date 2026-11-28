import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { REGION_MUSIC_PROFILES } from './src/canon/musicPrompts.ts';
import type { RegionId } from './src/canon/wiki.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_REGIONS = new Set<RegionId>([
  'colosseum',
  'seam',
  'citadel',
  'hive',
  'collective',
  'air',
]);
const PORT = Number(process.env.PORT) || 3000;

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Server-side Lyria music generation route (lyria-3-clip-preview / lyria-3-pro-preview)
  app.post('/api/music', async (req, res) => {
    const rawRegion = typeof req.body?.regionId === 'string' ? req.body.regionId : 'seam';
    if (!VALID_REGIONS.has(rawRegion as RegionId)) {
      res.status(400).json({ error: 'Invalid region identifier.' });
      return;
    }
    const regionId = rawRegion as RegionId;
    const mode = req.body?.mode === 'pro' ? 'pro' : 'clip';
    const model = mode === 'pro' ? 'lyria-3-pro-preview' : 'lyria-3-clip-preview';

    const customPrompt =
      typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 650) : '';
    const profile = REGION_MUSIC_PROFILES[regionId];
    const finalPrompt = customPrompt || profile.defaultPrompt;

    const ai = getGenAIClient();
    if (!ai) {
      res.status(400).json({
        error:
          'No Gemini API key is configured. Add a billing-enabled GEMINI_API_KEY in Settings > Secrets to generate custom Lyria tracks, or enjoy the built-in procedural region soundtracks.',
      });
      return;
    }

    try {
      const response = await ai.models.generateContentStream({
        model,
        contents: finalPrompt,
      });

      const audioChunks: Buffer[] = [];
      let lyrics = '';
      let mimeType = 'audio/mpeg';

      for await (const chunk of response) {
        const parts = chunk.candidates?.[0]?.content?.parts;
        if (!parts) continue;
        for (const part of parts) {
          if (part.inlineData?.data) {
            if (audioChunks.length === 0 && part.inlineData.mimeType) {
              mimeType = part.inlineData.mimeType;
            }
            audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
          }
          if (part.text) {
            lyrics += part.text;
          }
        }
      }

      if (audioChunks.length === 0) {
        res.status(502).json({
          error: 'Lyria returned no audio stream for this prompt. Please adjust the prompt and try again.',
        });
        return;
      }

      const audioBase64 = Buffer.concat(audioChunks).toString('base64');
      const audioDataUrl = `data:${mimeType};base64,${audioBase64}`;

      res.json({
        regionId,
        model,
        mode,
        prompt: finalPrompt,
        mimeType,
        audioDataUrl,
        lyrics: lyrics.trim(),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;

      if (status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(msg)) {
        res.status(403).json({
          error:
            'Lyria music generation requires a valid billing-enabled Gemini API key. Check your key in Settings > Secrets.',
        });
        return;
      }
      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(msg)) {
        res.status(429).json({
          error:
            'Quota exceeded or paid tier required for Lyria music models. Select a billing-enabled API key in Settings > Secrets.',
        });
        return;
      }
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: msg || 'Failed to generate region music track.',
      });
    }
  });

  // Mount Vite dev middleware in development or serve production dist
  if (process.env.NODE_ENV !== 'production') {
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BANQ 3D World server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BANQ 3D World server:', err);
  process.exit(1);
});
