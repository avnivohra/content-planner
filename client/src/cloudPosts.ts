import { supabase } from "./supabase";
import type { Post } from "./types";

// Database rows use snake_case; the app uses camelCase
interface PostRow {
  id: string;
  kind: "image" | "video";
  thumbnail: string;
  summary: string;
  hook: string;
  caption: string;
  hashtags: string[];
  best_time: string;
  date: string | null;
  brief: Post["brief"] | null;
  media_path: string | null;
  created_at: string;
}

const fromRow = (r: PostRow): Post => ({
  id: r.id,
  kind: r.kind,
  thumbnail: r.thumbnail,
  summary: r.summary,
  hook: r.hook,
  caption: r.caption,
  hashtags: r.hashtags,
  bestTime: r.best_time,
  date: r.date,
  brief: r.brief ?? undefined,
  mediaPath: r.media_path,
  createdAt: new Date(r.created_at).getTime(),
});

function toRow(changes: Partial<Post>) {
  const row: Record<string, unknown> = {};
  if (changes.id !== undefined) row.id = changes.id;
  if (changes.kind !== undefined) row.kind = changes.kind;
  if (changes.thumbnail !== undefined) row.thumbnail = changes.thumbnail;
  if (changes.summary !== undefined) row.summary = changes.summary;
  if (changes.hook !== undefined) row.hook = changes.hook;
  if (changes.caption !== undefined) row.caption = changes.caption;
  if (changes.hashtags !== undefined) row.hashtags = changes.hashtags;
  if (changes.bestTime !== undefined) row.best_time = changes.bestTime;
  if (changes.date !== undefined) row.date = changes.date;
  if (changes.brief !== undefined) row.brief = changes.brief;
  if (changes.mediaPath !== undefined) row.media_path = changes.mediaPath;
  if (changes.createdAt !== undefined) row.created_at = new Date(changes.createdAt).toISOString();
  return row;
}

function db() {
  if (!supabase) throw new Error("Accounts aren't set up");
  return supabase;
}

export async function fetchPosts(): Promise<Post[]> {
  const { data, error } = await db()
    .from("posts")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data as PostRow[]).map(fromRow);
}

export async function insertPost(post: Post) {
  // upsert, so retrying a failed import never creates duplicates
  const { error } = await db().from("posts").upsert(toRow(post));
  if (error) throw error;
}

export async function updatePostRow(id: string, changes: Partial<Post>) {
  const { error } = await db().from("posts").update(toRow(changes)).eq("id", id);
  if (error) throw error;
}

export async function deletePostRow(id: string) {
  const { error } = await db().from("posts").delete().eq("id", id);
  if (error) throw error;
}

// Original files live at <user id>/<post id> in the private "media" bucket
export async function uploadMedia(userId: string, postId: string, file: File) {
  const path = `${userId}/${postId}`;
  const { error } = await db()
    .storage.from("media")
    .upload(path, file, { contentType: file.type, upsert: true });
  if (error) throw error;
  return path;
}

export async function downloadMedia(path: string) {
  const { data, error } = await db().storage.from("media").download(path);
  if (error || !data) return null;
  const subtype = (data.type.split("/")[1] ?? "").replace("quicktime", "mov").replace("jpeg", "jpg");
  const ext = /^[a-z0-9]{2,5}$/.test(subtype) ? subtype : "bin";
  return new File([data], `influeasy-post.${ext}`, { type: data.type });
}

export async function removeMedia(path: string) {
  await db().storage.from("media").remove([path]);
}
