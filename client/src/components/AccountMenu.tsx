import { useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../supabase";

interface Props {
  user: User;
}

// Round button with the user's initial; opens a small menu to log out
export default function AccountMenu({ user }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const email = user.email ?? "Your account";

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div className="account" ref={ref}>
      <button
        className="avatar"
        onClick={() => setOpen((o) => !o)}
        aria-label="Account menu"
        aria-expanded={open}
      >
        {email.charAt(0).toUpperCase()}
      </button>
      {open && (
        <div className="account-menu" role="menu">
          <p className="small muted">Logged in as</p>
          <p className="account-email">{email}</p>
          <button className="secondary wide" onClick={() => supabase?.auth.signOut()}>
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
