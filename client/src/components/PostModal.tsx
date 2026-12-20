import { useEffect, useState } from "react";
import { writeBrief } from "../api";
import type { Post } from "../types";
import ShareButton from "./ShareButton";

interface Props {
  post: Post;
  niche: string;
  onClose: () => void;
  onUpdate: (changes: Partial<Post>) => void;
  onDelete: () => void;
}

export default function PostModal({ post, niche, onClose, onUpdate, onDelete }: Props) {
  const [loadingBrief, setLoadingBrief] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function copyCaption() {
    await navigator.clipboard.writeText(`${post.caption}\n\n${post.hashtags.join(" ")}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function makeBrief() {
    setLoadingBrief(true);
    setError(null);
    try {
      const brief = await writeBrief({
        summary: post.summary,
        caption: post.caption,
        hashtags: post.hashtags,
        niche,
      });
      onUpdate({ brief });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoadingBrief(false);
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <button className="close" onClick={onClose} aria-label="Close">
          ×
        </button>

        <div className="modal-grid">
          <img className="modal-thumb" src={post.thumbnail} alt="" />

          <div className="modal-main">
            <span className="label">Hook</span>
            <p className="modal-hook">“{post.hook}”</p>

            <span className="label">Caption</span>
            <textarea
              value={post.caption}
              onChange={(e) => onUpdate({ caption: e.target.value })}
              rows={3}
            />
            <div className="tags">
              {post.hashtags.map((t) => (
                <span key={t} className="tag">
                  {t}
                </span>
              ))}
            </div>

            <label className="date-field">
              <span className="label">Post on</span>
              <input
                type="date"
                value={post.date ?? ""}
                onChange={(e) => onUpdate({ date: e.target.value || null })}
              />
            </label>
            <p className="best-time">🕒 {post.bestTime}</p>

            <ShareButton post={post} />

            <div className="modal-actions">
              <button className="secondary" onClick={copyCaption}>
                {copied ? "Copied!" : "Copy caption + tags"}
              </button>
              <button className="danger" onClick={onDelete}>
                Delete
              </button>
            </div>
          </div>
        </div>

        <div className="brief">
          <div className="panel-head">
            <h3>Brand brief</h3>
            <button className="secondary" onClick={makeBrief} disabled={loadingBrief}>
              {loadingBrief ? "Writing…" : post.brief ? "Rewrite" : "✨ Write a pitch"}
            </button>
          </div>
          {error && <p className="error">{error}</p>}
          {post.brief ? (
            <div className="brief-body">
              <h4>{post.brief.headline}</h4>
              <p>{post.brief.pitch}</p>
              <div className="brief-cols">
                <div>
                  <span className="label">Brand fit</span>
                  <ul>
                    {post.brief.brandFit.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <span className="label">Deliverables</span>
                  <ul>
                    {post.brief.deliverables.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ) : (
            <p className="muted small">
              Turn this post into a short pitch you could send to a brand.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
