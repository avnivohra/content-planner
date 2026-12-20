import { useCallback, useEffect, useRef, useState } from "react";
import {
  deletePostRow,
  fetchPosts,
  insertPost,
  removeMedia,
  updatePostRow,
  uploadMedia,
} from "./cloudPosts";
import { deleteMedia, loadMedia, saveMedia } from "./mediaStore";
import { CLOUD_FILE_LIMIT } from "./supabase";
import type { Post } from "./types";

const STORAGE_KEY = "cue.posts";

function loadLocal(): Post[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
  } catch {
    return [];
  }
}

// Saved posts. Guests keep them in this browser; signed-in users keep them
// in their account (Supabase), so they show up on every device.
export function usePosts(userId: string | null) {
  const [localPosts, setLocalPosts] = useState<Post[]>(loadLocal);
  const [cloudPosts, setCloudPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const pending = useRef(new Map<string, { changes: Partial<Post>; timer: number }>());

  // Guest posts are kept in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(localPosts));
    } catch {
      console.warn("Could not save posts (storage may be full)");
    }
  }, [localPosts]);

  // Load the account's posts after logging in
  useEffect(() => {
    if (!userId) {
      setCloudPosts([]);
      return;
    }
    setLoading(true);
    fetchPosts()
      .then(setCloudPosts)
      .catch(() => setSyncError("Couldn't load your posts. Check your connection and refresh."))
      .finally(() => setLoading(false));
  }, [userId]);

  const fail = (message: string) => (err: unknown) => {
    console.error(err);
    setSyncError(message);
  };

  async function addPost(post: Post, file: File) {
    await saveMedia(post.id, file); // keep a copy on this device for quick sharing

    if (!userId) {
      setLocalPosts((prev) => [post, ...prev]);
      return;
    }

    setCloudPosts((prev) => [post, ...prev]);
    try {
      await insertPost(post);
      if (file.size <= CLOUD_FILE_LIMIT) {
        const mediaPath = await uploadMedia(userId, post.id, file);
        await updatePostRow(post.id, { mediaPath });
        setCloudPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, mediaPath } : p)));
      }
    } catch (err) {
      fail("Couldn't save that post to your account. Try again.")(err);
      setCloudPosts((prev) => prev.filter((p) => p.id !== post.id));
    }
  }

  // Typing in a caption changes the post on every keystroke, so cloud saves
  // are batched and sent once typing pauses
  const flush = useCallback(
    (id: string) => {
      const entry = pending.current.get(id);
      if (!entry) return;
      pending.current.delete(id);
      updatePostRow(id, entry.changes).catch(fail("Couldn't save your changes. Try again."));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  function updatePost(id: string, changes: Partial<Post>) {
    if (!userId) {
      setLocalPosts((prev) => prev.map((p) => (p.id === id ? { ...p, ...changes } : p)));
      return;
    }
    setCloudPosts((prev) => prev.map((p) => (p.id === id ? { ...p, ...changes } : p)));

    const existing = pending.current.get(id);
    if (existing) clearTimeout(existing.timer);
    pending.current.set(id, {
      changes: { ...existing?.changes, ...changes },
      timer: window.setTimeout(() => flush(id), 600),
    });
  }

  // Send any unsaved edits before the page closes
  useEffect(() => {
    const flushAll = () => [...pending.current.keys()].forEach(flush);
    window.addEventListener("pagehide", flushAll);
    return () => {
      window.removeEventListener("pagehide", flushAll);
      flushAll();
    };
  }, [flush, userId]);

  async function deletePost(post: Post) {
    deleteMedia(post.id);
    if (!userId) {
      setLocalPosts((prev) => prev.filter((p) => p.id !== post.id));
      return;
    }
    setCloudPosts((prev) => prev.filter((p) => p.id !== post.id));
    try {
      await deletePostRow(post.id);
      if (post.mediaPath) await removeMedia(post.mediaPath);
    } catch (err) {
      fail("Couldn't delete that post. Refresh and try again.")(err);
    }
  }

  // Move posts made as a guest on this device into the account
  async function importLocalPosts() {
    if (!userId || localPosts.length === 0) return;
    setImporting(true);
    try {
      const imported: Post[] = [];
      for (const post of localPosts) {
        let mediaPath: string | null = null;
        const file = await loadMedia(post.id);
        if (file && file.size <= CLOUD_FILE_LIMIT) {
          mediaPath = await uploadMedia(userId, post.id, file);
        }
        const withMedia = { ...post, mediaPath };
        await insertPost(withMedia);
        imported.push(withMedia);
      }
      setCloudPosts((prev) =>
        [...imported, ...prev].sort((a, b) => b.createdAt - a.createdAt)
      );
      setLocalPosts([]);
    } catch (err) {
      fail("Some posts couldn't be moved. Try again.")(err);
      fetchPosts().then(setCloudPosts).catch(() => {});
    } finally {
      setImporting(false);
    }
  }

  return {
    posts: userId ? cloudPosts : localPosts,
    loading,
    syncError,
    clearSyncError: () => setSyncError(null),
    addPost,
    updatePost,
    deletePost,
    guestPostCount: localPosts.length,
    importLocalPosts,
    importing,
  };
}
