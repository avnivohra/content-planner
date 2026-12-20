export interface Caption {
  tone: string;
  text: string;
}

export interface Analysis {
  summary: string;
  hook: string;
  captions: Caption[];
  hashtags: string[];
  bestTime: string;
}

export interface BrandBrief {
  headline: string;
  pitch: string;
  brandFit: string[];
  deliverables: string[];
}

export interface Post {
  id: string;
  kind: "image" | "video";
  thumbnail: string; // small JPEG data URL
  summary: string;
  hook: string;
  caption: string;
  hashtags: string[];
  bestTime: string;
  date: string | null; // "YYYY-MM-DD", or null if not scheduled yet
  brief?: BrandBrief;
  mediaPath?: string | null; // where the original file is stored in the cloud, if it is
  createdAt: number;
}
