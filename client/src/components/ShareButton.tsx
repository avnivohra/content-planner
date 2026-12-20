import { useEffect, useState } from "react";
import { downloadMedia } from "../cloudPosts";
import { loadMedia } from "../mediaStore";
import type { Post } from "../types";

interface Props {
  post: Post;
}

// Shares a saved post to Instagram (or any app) through the device's share sheet.
// Instagram ignores text passed to the share sheet, so the caption is copied to
// the clipboard first, ready to paste.
export default function ShareButton({ post }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Load the original file up front, so the share sheet can open
  // straight from the click (browsers require that).
  useEffect(() => {
    let active = true;
    (async () => {
      // This device first, then the account's cloud copy
      let found = await loadMedia(post.id);
      if (!found && post.mediaPath) found = await downloadMedia(post.mediaPath);
      if (active) setFile(found);
    })();
    return () => {
      active = false;
    };
  }, [post.id, post.mediaPath]);

  const text = `${post.caption}\n\n${post.hashtags.join(" ")}`;
  const canShareFile =
    !!file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });

  function share() {
    setMessage(null);
    navigator.clipboard.writeText(text).catch(() => {});

    if (!file) {
      setMessage("Caption copied. The original file isn't saved for this post, so add it in Instagram.");
      return;
    }

    if (canShareFile) {
      navigator
        .share({ files: [file], text })
        .then(() => setMessage("Caption copied. Paste it into Instagram before posting."))
        .catch((err) => {
          if (err?.name !== "AbortError") setMessage("Sharing didn't work. Try again.");
        });
      return;
    }

    // No share sheet (common on desktop): download the file instead
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage("Caption copied and file downloaded. Open Instagram to post it.");
  }

  return (
    <div className="share">
      <button className="share-button" onClick={share}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
        Share to Instagram
      </button>
      {message && <p className="share-message">{message}</p>}
    </div>
  );
}
