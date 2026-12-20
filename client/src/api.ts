import type { Analysis, BrandBrief } from "./types";
import { authHeader } from "./useAuth";

// Empty in development (Vite forwards /api to the server).
// Set VITE_API_URL when the server is deployed somewhere else.
const API_URL = import.meta.env.VITE_API_URL ?? "";

async function handle<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function analyzeMedia(
  file: File,
  niche: string,
  voice: string
): Promise<Analysis> {
  const form = new FormData();
  form.append("media", file);
  form.append("niche", niche);
  form.append("voice", voice);

  const res = await fetch(`${API_URL}/api/analyze`, {
    method: "POST",
    headers: await authHeader(),
    body: form,
  });
  return handle<Analysis>(res);
}

export async function writeBrief(input: {
  summary: string;
  caption: string;
  hashtags: string[];
  niche: string;
}): Promise<BrandBrief> {
  const res = await fetch(`${API_URL}/api/brief`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeader()) },
    body: JSON.stringify(input),
  });
  return handle<BrandBrief>(res);
}
