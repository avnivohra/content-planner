import { useEffect, useRef, useState } from "react";
import AccountMenu from "./components/AccountMenu";
import AuthScreen from "./components/AuthScreen";
import Composer from "./components/Composer";
import InstallButton from "./components/InstallButton";
import Logo from "./components/Logo";
import NewPassword from "./components/NewPassword";
import PostModal from "./components/PostModal";
import ThemeToggle from "./components/ThemeToggle";
import WeekPlanner from "./components/WeekPlanner";
import { accountsEnabled, supabase } from "./supabase";
import { useAuth } from "./useAuth";
import { usePosts } from "./usePosts";
import { useTheme } from "./useTheme";

export default function App() {
  const { user, ready, recovering, doneRecovering } = useAuth();
  const {
    posts,
    loading,
    syncError,
    clearSyncError,
    addPost,
    updatePost,
    deletePost,
    guestPostCount,
    importLocalPosts,
    importing,
  } = usePosts(user?.id ?? null);
  const { theme, toggleTheme } = useTheme();

  const [openId, setOpenId] = useState<string | null>(null);
  const [guest, setGuest] = useState(() => localStorage.getItem("cue.guest") === "1");
  const [showLogin, setShowLogin] = useState(false);
  const [hideImport, setHideImport] = useState(false);
  const [niche, setNiche] = useState(() => localStorage.getItem("cue.niche") ?? "lifestyle");
  const [voice, setVoice] = useState(() => localStorage.getItem("cue.voice") ?? "");

  // Niche and voice are remembered on this device, and in the account when logged in
  useEffect(() => {
    localStorage.setItem("cue.niche", niche);
    localStorage.setItem("cue.voice", voice);
  }, [niche, voice]);

  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!user || loadedFor.current === user.id) return;
    loadedFor.current = user.id;
    const saved = user.user_metadata ?? {};
    if (typeof saved.niche === "string" && saved.niche) setNiche(saved.niche);
    if (typeof saved.voice === "string" && saved.voice) setVoice(saved.voice);
  }, [user]);

  // Save changes to the account, but only when they actually changed
  // (saving refreshes the user, which would otherwise trigger another save)
  const savedNiche = user?.user_metadata?.niche;
  const savedVoice = user?.user_metadata?.voice;
  useEffect(() => {
    if (!user || !supabase || loadedFor.current !== user.id) return;
    if (savedNiche === niche && (savedVoice ?? "") === voice) return;
    const timer = setTimeout(() => {
      supabase?.auth.updateUser({ data: { niche, voice } });
    }, 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [niche, voice, user?.id, savedNiche, savedVoice]);

  function continueAsGuest() {
    localStorage.setItem("cue.guest", "1");
    setGuest(true);
  }

  if (!ready) {
    return (
      <div className="auth-page">
        <span className="spinner dark" />
      </div>
    );
  }

  // Welcome screen: log in, sign up, or try as a guest
  if (accountsEnabled && !user && !guest) {
    return <AuthScreen onGuest={continueAsGuest} />;
  }

  const openPost = posts.find((p) => p.id === openId) ?? null;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <Logo />
          <div>
            <h1>Influeasy</h1>
            <p>AI content planner for creators</p>
          </div>
        </div>
        <div className="topbar-actions">
          <label className="niche">
            <span>My niche</span>
            <input
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              placeholder="e.g. fashion, food, fitness"
            />
          </label>
          <InstallButton />
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
          {user ? (
            <AccountMenu user={user} />
          ) : (
            accountsEnabled && (
              <button className="login-button" onClick={() => setShowLogin(true)}>
                Log in
              </button>
            )
          )}
        </div>
      </header>

      {!user && accountsEnabled && (
        <div className="banner">
          <span>You're using Influeasy as a guest, so posts are saved in this browser only.</span>
          <button className="link" onClick={() => setShowLogin(true)}>
            Log in to save them to an account
          </button>
        </div>
      )}

      {user && guestPostCount > 0 && !hideImport && (
        <div className="banner">
          <span>
            You have {guestPostCount} post{guestPostCount === 1 ? "" : "s"} on this device from
            before you logged in.
          </span>
          <div className="banner-actions">
            <button className="primary small-button" onClick={importLocalPosts} disabled={importing}>
              {importing ? "Moving…" : "Add to my account"}
            </button>
            <button className="link" onClick={() => setHideImport(true)}>
              Not now
            </button>
          </div>
        </div>
      )}

      {syncError && (
        <div className="banner is-error">
          <span>{syncError}</span>
          <button className="link" onClick={clearSyncError}>
            Dismiss
          </button>
        </div>
      )}

      <main className="layout">
        <Composer niche={niche} voice={voice} onVoiceChange={setVoice} onSave={addPost} />
        <WeekPlanner
          posts={posts}
          loading={loading}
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
            deletePost(openPost);
            setOpenId(null);
          }}
        />
      )}

      {showLogin && <AuthScreen onClose={() => setShowLogin(false)} />}
      {recovering && <NewPassword onDone={doneRecovering} />}
    </div>
  );
}
