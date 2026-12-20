import express from "express";
import cors from "cors";
import multer from "multer";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createPartFromUri,
  FileState,
  GoogleGenAI,
  MediaResolution,
  ThinkingLevel,
  Type,
  type GenerateContentConfig,
} from "@google/genai";
import "dotenv/config";

const app = express();
app.set("trust proxy", 1); // needed behind Render's proxy so each visitor is counted separately
app.use(cors());
app.use(express.json());

// Accounts (optional): if Supabase is configured, figure out who's calling
// from the login token the app sends. Guests can still use the app.
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase =
  SUPABASE_URL && SUPABASE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } })
    : null;

type AuthedRequest = express.Request & { userId?: string };

async function identifyUser(req: AuthedRequest, _res: express.Response, next: express.NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer /, "");
  if (supabase && token) {
    try {
      const { data } = await supabase.auth.getClaims(token);
      if (data?.claims?.sub) req.userId = data.claims.sub;
    } catch {
      // treat as a guest if the token can't be checked
    }
  }
  next();
}

// AI requests per 15 minutes: signed-in users get more than guests,
// so a public link can't use up the free Gemini quota
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: (req: AuthedRequest) => (req.userId ? 40 : 10),
  keyGenerator: (req: AuthedRequest) =>
    req.userId ? `user:${req.userId}` : ipKeyGenerator(req.ip ?? ""),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: "You've hit the limit for now. Try again in a few minutes, or log in for more.",
  },
});
app.use(["/api/analyze", "/api/brief"], identifyUser, aiLimiter);

// Uploads are written to a temp file instead of memory, so big videos
// don't crash a small server.
const MAX_UPLOAD_MB = 200;
const INLINE_LIMIT = 15 * 1024 * 1024; // smaller files go straight into the request

const upload = multer({
  storage: multer.diskStorage({ destination: os.tmpdir() }),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
});

// v1beta is the API version that lists every model available to this key
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
});
const MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";
const FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type GenerateRequest = Omit<Parameters<typeof ai.models.generateContent>[0], "model">;

// Captions don't need deep reasoning, and low media resolution means far fewer
// tokens for photos and videos. Both make responses much faster.
const FAST_CONFIG = {
  thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
  mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW,
};

// Gemini sometimes answers 503 (busy) or 429 (rate limited).
// Retry with backoff (1s, 2s, 4s), then try the fallback model.
// If a model rejects the speed settings (400), retry once without them.
async function generateWithRetry(request: GenerateRequest) {
  const models = [MODEL, FALLBACK_MODEL].filter(Boolean) as string[];
  let lastError: unknown;

  for (const model of models) {
    let config: GenerateContentConfig = { ...FAST_CONFIG, ...request.config };

    for (let attempt = 1; attempt <= 3; attempt++) {
      const started = Date.now();
      try {
        const response = await ai.models.generateContent({ ...request, config, model });
        console.log(`${model} answered in ${((Date.now() - started) / 1000).toFixed(1)}s`);
        return response;
      } catch (err: any) {
        lastError = err;

        if (err?.status === 400 && "thinkingConfig" in config) {
          console.warn(`${model} doesn't accept the speed settings, retrying without them`);
          const { thinkingConfig, mediaResolution, ...rest } = config;
          config = rest;
          attempt--;
          continue;
        }

        if (err?.status !== 503 && err?.status !== 429) throw err;
        console.warn(`${model} busy (attempt ${attempt}), retrying...`);
        await sleep(1000 * 2 ** (attempt - 1));
      }
    }
  }
  throw lastError;
}

// Rules that keep captions sounding like a person, not a bot
const styleRules = (kind: string) => `How to sound human:
- Write like a real person posting from their phone, not a brand or a copywriter.
- Mention one specific, concrete detail from the ${kind} instead of generic praise.
- Short and natural. Casual grammar and lowercase are fine. One emoji at most, often none.
- Never use em dashes or en dashes. Use commas or periods.
- Avoid these overused phrases: "elevate", "unleash", "dive into", "level up", "game changer",
  "vibes", "obsessed", "living my best life", "who else", "tag someone", "let's be honest",
  "in a world where", "it's giving", "main character", "not me", "a moment", "core memory".
- No rhetorical questions to the audience, no lists of three adjectives, no exclamation marks in a row.
- Each caption should sound different, like three different things the creator might actually say.`;

// Clean up anything that still slips through
function tidyCaption(text: string) {
  return text
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s#[\w]+/g, "")
    .replace(/!{2,}/g, "!")
    .trim();
}

// Big files go through Gemini's Files API: upload once, wait until it's processed.
async function uploadToGemini(filePath: string, mimeType: string) {
  let file = await ai.files.upload({ file: filePath, config: { mimeType } });
  const started = Date.now();

  while (file.state === FileState.PROCESSING) {
    if (Date.now() - started > 3 * 60 * 1000) throw new Error("Video processing took too long");
    await sleep(2000);
    file = await ai.files.get({ name: file.name! });
  }
  if (file.state === FileState.FAILED || !file.uri) {
    throw new Error("Gemini couldn't process this file");
  }
  return file;
}

const analysisSchema = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    hook: { type: Type.STRING },
    captions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          tone: { type: Type.STRING },
          text: { type: Type.STRING },
        },
        required: ["tone", "text"],
      },
    },
    hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
    bestTime: { type: Type.STRING },
  },
  required: ["summary", "hook", "captions", "hashtags", "bestTime"],
};

const briefSchema = {
  type: Type.OBJECT,
  properties: {
    headline: { type: Type.STRING },
    pitch: { type: Type.STRING },
    brandFit: { type: Type.ARRAY, items: { type: Type.STRING } },
    deliverables: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ["headline", "pitch", "brandFit", "deliverables"],
};

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", model: MODEL, accounts: Boolean(supabase) });
});

app.post("/api/analyze", upload.single("media"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }

  const { mimetype, path: tempPath, size } = req.file;
  if (!mimetype.startsWith("image/") && !mimetype.startsWith("video/")) {
    fs.promises.unlink(tempPath).catch(() => {});
    return res.status(400).json({ error: "Please upload an image or video" });
  }

  // iPhone videos (.MOV) arrive as "video/quicktime", which Gemini calls "video/mov"
  const mimeType = mimetype === "video/quicktime" ? "video/mov" : mimetype;
  const niche = req.body.niche?.trim() || "lifestyle";
  const kind = mimetype.startsWith("video/") ? "video" : "image";

  const voice = String(req.body.voice ?? "").trim().slice(0, 1500);

  const prompt = `You write Instagram captions for a ${niche} creator, in their voice.
Look closely at this ${kind}: what's actually in it, the setting, the mood, small details.

Return:
- summary: one plain sentence describing what's in it
- hook: what they'd say or show in the first 3 seconds to stop the scroll
- captions: exactly 3 captions with the tones "casual", "funny" and "aesthetic", each under 150 characters, no hashtags
- hashtags: 8 hashtags a real creator would use, mixing popular and specific ones, each starting with #
- bestTime: a suggested day and time to post, with a short reason (one sentence)

${styleRules(kind)}
${
  voice
    ? `Here are captions this creator actually wrote. Match their tone, length, punctuation, capitalization and emoji habits closely:
"""
${voice}
"""`
    : ""
}`;

  let geminiFileName: string | undefined;

  try {
    let mediaPart;
    if (size <= INLINE_LIMIT) {
      const data = await fs.promises.readFile(tempPath);
      mediaPart = { inlineData: { mimeType, data: data.toString("base64") } };
    } else {
      console.log(`Large file (${(size / 1024 / 1024).toFixed(1)} MB), uploading to Gemini Files API`);
      const file = await uploadToGemini(tempPath, mimeType);
      geminiFileName = file.name;
      mediaPart = createPartFromUri(file.uri!, file.mimeType ?? mimeType);
    }

    const response = await generateWithRetry({
      contents: [mediaPart, { text: prompt }],
      config: {
        responseMimeType: "application/json",
        responseSchema: analysisSchema,
      },
    });

    const result = JSON.parse(response.text ?? "{}");
    result.captions = (result.captions ?? []).map((c: { tone: string; text: string }) => ({
      ...c,
      text: tidyCaption(c.text),
    }));
    result.hook = tidyCaption(result.hook ?? "");
    res.json(result);
  } catch (err: any) {
    console.error(err);
    const busy = err?.status === 503 || err?.status === 429;
    res.status(busy ? 503 : 500).json({
      error: busy
        ? "The AI is busy right now. Try again in a minute."
        : "AI analysis failed",
    });
  } finally {
    fs.promises.unlink(tempPath).catch(() => {});
    if (geminiFileName) ai.files.delete({ name: geminiFileName }).catch(() => {});
  }
});

app.post("/api/brief", async (req, res) => {
  const { summary, caption, hashtags, niche } = req.body ?? {};
  if (!summary || !caption) {
    return res.status(400).json({ error: "summary and caption are required" });
  }

  const prompt = `You help a ${niche || "lifestyle"} creator pitch brand partnerships.
Here is one of their posts:
- What it shows: ${summary}
- Caption: ${caption}
- Hashtags: ${(hashtags ?? []).join(" ")}

Write a short brand brief:
- headline: a catchy one-line title for the pitch
- pitch: 2-3 sentences a brand manager would read, explaining why this content works for a sponsorship
- brandFit: 4 types of brands that would be a natural fit
- deliverables: 3 concrete deliverables the creator could offer (e.g. "1 Reel + 3 Stories")

Write it the way a creator would write their own pitch: warm, specific and plain.
No em dashes, no buzzwords like "elevate", "synergy", "leverage" or "authentic storytelling".`;

  try {
    const response = await generateWithRetry({
      contents: [{ text: prompt }],
      config: {
        responseMimeType: "application/json",
        responseSchema: briefSchema,
      },
    });

    const brief = JSON.parse(response.text ?? "{}");
    brief.headline = tidyCaption(brief.headline ?? "");
    brief.pitch = tidyCaption(brief.pitch ?? "");
    res.json(brief);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not write the brief" });
  }
});

// In production, the server also serves the built React app
const clientDist = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../client/dist"
);
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

// Turn upload errors (like a file that's too big) into clear messages
app.use(
  (
    err: any,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ error: `File is too big (max ${MAX_UPLOAD_MB} MB)` });
    }
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
);

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT} using ${MODEL}`);
});
