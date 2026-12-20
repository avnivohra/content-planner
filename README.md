# Influeasy · AI content planner for creators

Influeasy helps creators go from a raw photo or clip to a planned post. Upload your content, and AI watches it and writes a hook, three caption options and hashtags. Then drag the post onto a weekly calendar and turn it into a pitch for brand partnerships.

## Features

- **Upload a photo or short video** (drag and drop, up to 200 MB). Videos are sent whole, so the AI watches the clip instead of guessing from one frame.
- **AI suggestions:** a 3-second hook, captions in three tones (casual, funny, aesthetic), hashtags and a suggested time to post, tailored to your niche.
- **Sounds like you, not a bot:** paste a few of your own captions into "Match my voice" and new captions copy your tone, length and emoji habits. The prompt also steers away from common AI tells (em dashes, "elevate", "vibes", rhetorical questions), and the server cleans up anything that slips through.
- **Edit before saving:** pick a caption, edit it and switch off any hashtags you don't want.
- **Weekly planner:** drag posts from "Ready to schedule" onto a day, move them between days or back to the tray, and browse other weeks.
- **Brand brief:** turn any post into a short sponsorship pitch with brand-fit ideas and deliverables.
- **Share to Instagram:** opens your phone's share sheet with the full-quality photo or video and copies the caption and hashtags, ready to paste. On a computer, it downloads the file instead.
- **Saved locally:** posts stay in your browser between visits. Thumbnails live in localStorage, and full-quality originals live in IndexedDB for sharing.
- **Installable app:** add it to your phone's home screen (or click "Install app" in Chrome) and it opens full-screen with its own icon, like a native app.
- **Light and dark mode:** follows your device at first, then remembers your choice.

## Tech stack

| Part | Tools |
| --- | --- |
| Front end | React 19, TypeScript, Vite, plain CSS |
| Back end | Node, Express 5, TypeScript, Multer for uploads |
| AI | Google Gemini via `@google/genai`, with JSON schema output |

## How it works

1. The React app sends the file and your niche to `POST /api/analyze` as form data.
2. The server sends the file to Gemini with a prompt and a **JSON schema**, so the answer always comes back in the same shape (`summary`, `hook`, `captions`, `hashtags`, `bestTime`).
3. If Gemini is busy (503) or rate-limited (429), the server **retries with exponential backoff** (1s, 2s, 4s) and then falls back to a lighter model.
4. To keep responses fast, photos are resized in the browser before upload (max 1600px), and Gemini runs with minimal thinking and low media resolution. If a model doesn't support those settings, the server retries without them.
5. Files up to 15 MB are sent inline with the request. Bigger ones (up to 200 MB) are streamed to disk, uploaded through Gemini's Files API, and deleted from Google once the captions are written.
6. Saved posts store a small thumbnail made with a canvas, which keeps browser storage small.
7. `POST /api/brief` turns a saved post into a brand pitch, using the same schema approach.

## Run it locally

You need Node.js 20+ and a free Gemini API key from [Google AI Studio](https://aistudio.google.com).

```bash
# 1. Server
cd server
npm install
cp .env.example .env      # then paste your key into .env
npm run dev               # http://localhost:3001

# 2. Client (in a second terminal)
cd client
npm install
npm run dev               # http://localhost:5173
```

The client forwards `/api` requests to the server during development (see `client/vite.config.ts`).

## Deploy

In production, the Express server also serves the built React app, so the whole project runs as **one web service** (for example on Render):

- **Build command:** `npm run build` (builds the client and installs the server)
- **Start command:** `npm start`
- **Environment variables:** `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`

AI routes are rate-limited (15 requests per visitor every 15 minutes) so a public link can't use up the API quota.

## API

| Method | Route | Body | Returns |
| --- | --- | --- | --- |
| GET | `/api/health` | | `{ status, model }` |
| POST | `/api/analyze` | form data: `media` (file), `niche` | `{ summary, hook, captions[], hashtags[], bestTime }` |
| POST | `/api/brief` | JSON: `summary`, `caption`, `hashtags`, `niche` | `{ headline, pitch, brandFit[], deliverables[] }` |

## Next steps

- Direct Instagram publishing with the Instagram API (Business Login for Instagram, the `instagram_business_content_publish` permission, cloud media hosting so Meta can fetch files, and a background job to publish at the scheduled time)
- Accounts and a database so posts sync across devices
- Engagement data to learn which hooks and posting times perform best
