import { useEffect, useState } from "react";
import Composer from "./components/Composer";
import PostModal from "./components/PostModal";
import WeekPlanner from "./components/WeekPlanner";
import { usePosts } from "./usePosts";

export default function App() {
  const { posts, addPost, updatePost, deletePost } = usePosts();
  const [openId, setOpenId] = useState<string | null>(null);
  const [niche, setNiche] = useState(() => localStorage.getItem("cue.niche") ?? "lifestyle");

  useEffect(() => {
    localStorage.setItem("cue.niche", niche);
  }, [niche]);

  const openPost = posts.find((p) => p.id === openId) ?? null;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo" aria-hidden>
            ◎
          </span>
          <div>
            <h1>Influeasy</h1>
            <p>AI content planner for creators</p>
          </div>
        </div>
        <label className="niche">
          <span>My niche</span>
          <input
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
            placeholder="e.g. fashion, food, fitness"
          />
        </label>
      </header>

      <main className="layout">
        <Composer niche={niche} onSave={addPost} />
        <WeekPlanner
          posts={posts}
          onMove={(id, date) => updatePost(id, { date })}
          onOpen={(p) => setOpenId(p.id)}
        />
      </main>

      {openPost && (
        <PostModal
          post={openPost}
          niche={niche}
          onClose={() => setOpenId(null)}
          onUpdate={(changes) => updatePost(openPost.id, changes)}
          onDelete={() => {
            deletePost(openPost.id);
            setOpenId(null);
          }}
        />
      )}
    </div>
  );
}
