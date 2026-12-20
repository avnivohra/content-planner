import { useEffect, useState } from "react";
import type { Post } from "./types";

const STORAGE_KEY = "cue.posts";

function load(): Post[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
  } catch {
    return [];
  }
}

// All saved posts, kept in localStorage so they survive a page refresh
export function usePosts() {
  const [posts, setPosts] = useState<Post[]>(load);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(posts));
    } catch {
      console.warn("Could not save posts (storage may be full)");
    }
  }, [posts]);

  const addPost = (post: Post) => setPosts((prev) => [post, ...prev]);

  const updatePost = (id: string, changes: Partial<Post>) =>
    setPosts((prev) => prev.map((p) => (p.id === id ? { ...p, ...changes } : p)));

  const deletePost = (id: string) =>
    setPosts((prev) => prev.filter((p) => p.id !== id));

  return { posts, addPost, updatePost, deletePost };
}
