import { useState } from "react";
import { supabase } from "../supabase";

interface Props {
  onDone: () => void;
}

// Shown after someone opens a password reset link from their email
export default function NewPassword({ onDone }: Props) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) return setError("Your password needs at least 6 characters.");
    setBusy(true);
    const { error } = (await supabase?.auth.updateUser({ password })) ?? {};
    setBusy(false);
    if (error) return setError(error.message);
    onDone();
  }

  return (
    <div className="overlay">
      <form className="auth-card" onSubmit={save}>
        <h2>Choose a new password</h2>
        <label>
          <span className="label">New password</span>
          <input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 6 characters"
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="primary wide" disabled={busy}>
          Save password
        </button>
      </form>
    </div>
  );
}
