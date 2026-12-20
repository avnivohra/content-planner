import { useState } from "react";
import { supabase } from "../supabase";
import Logo from "./Logo";

interface Props {
  onGuest?: () => void; // shown on the welcome screen
  onClose?: () => void; // shown when opened from the header
}

type Mode = "login" | "signup" | "reset";

export default function AuthScreen({ onGuest, onClose }: Props) {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setNotice(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    setNotice(null);

    if (!email.includes("@")) return setError("Enter your email address.");
    if (mode !== "reset" && password.length < 6) {
      return setError("Your password needs at least 6 characters.");
    }

    setBusy(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        onClose?.();
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (data.session) onClose?.();
        else setNotice("Almost there! Check your email and tap the link to confirm your account.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
        setNotice("If that email has an account, a reset link is on its way.");
      }
    } catch (err) {
      setError(friendlyError((err as Error).message));
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<Mode, string> = {
    login: "Welcome back",
    signup: "Create your account",
    reset: "Reset your password",
  };

  const card = (
    <div className="auth-card" onClick={(e) => e.stopPropagation()}>
      {onClose && (
        <button className="close" onClick={onClose} aria-label="Close">
          ×
        </button>
      )}
      <div className="auth-brand">
        <Logo size={52} />
        <div>
          <h1>Influeasy</h1>
          <p className="muted">AI content planner for creators</p>
        </div>
      </div>

      <h2>{titles[mode]}</h2>
      <p className="muted small auth-sub">
        {mode === "reset"
          ? "Enter your email and we'll send you a link."
          : "Your posts and plans, saved to your account on every device."}
      </p>

      <form onSubmit={submit} className="auth-form" noValidate>
        <label>
          <span className="label">Email</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </label>
        {mode !== "reset" && (
          <label>
            <span className="label">Password</span>
            <input
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "signup" ? "At least 6 characters" : ""}
            />
          </label>
        )}

        {error && <p className="error">{error}</p>}
        {notice && <p className="notice">{notice}</p>}

        <button className="primary wide" disabled={busy}>
          {busy ? <span className="spinner" /> : null}
          {mode === "login" ? "Log in" : mode === "signup" ? "Sign up" : "Send reset link"}
        </button>
      </form>

      <div className="auth-switch">
        {mode === "login" && (
          <>
            <button className="link" onClick={() => switchMode("signup")}>
              New here? Create an account
            </button>
            <button className="link muted-link" onClick={() => switchMode("reset")}>
              Forgot password?
            </button>
          </>
        )}
        {mode !== "login" && (
          <button className="link" onClick={() => switchMode("login")}>
            Already have an account? Log in
          </button>
        )}
      </div>

      {onGuest && (
        <div className="auth-guest">
          <button className="secondary wide" onClick={onGuest}>
            Try it without an account
          </button>
          <p className="muted small">Guest posts are saved in this browser only.</p>
        </div>
      )}
    </div>
  );

  return onClose ? (
    <div className="overlay" onClick={onClose}>
      {card}
    </div>
  ) : (
    <div className="auth-page">{card}</div>
  );
}

// Turn Supabase's error messages into plain language
function friendlyError(message: string) {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "That email and password don't match.";
  if (m.includes("already registered")) return "There's already an account with that email. Try logging in.";
  if (m.includes("email not confirmed")) return "Confirm your email first. Check your inbox for the link.";
  if (m.includes("rate limit")) return "Too many tries. Wait a minute and try again.";
  return message;
}
