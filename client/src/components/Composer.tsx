import { useEffect, useRef, useState } from "react";
import { analyzeMedia } from "../api";
import { makeThumbnail, shrinkForUpload } from "../media";
import { saveMedia } from "../mediaStore";
import type { Analysis, Post } from "../types";

interface Props {
  niche: string;
  onSave: (post: Post) => void;
}

const MAX_SIZE = 200 * 1024 * 1024;
const BIG_FILE = 15 * 1024 * 1024; // above this, uploads take noticeably longer

const STEPS = ["Uploading", "Watching your content", "Writing captions", "Picking hashtags"];

export default function Composer({ niche, onSave }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [selected, setSelected] = useState(0);
  const [captionText, setCaptionText] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [step, setStep] = useState(0);
  const [voice, setVoice] = useState(() => localStorage.getItem("cue.voice") ?? "");

  useEffect(() => {
    localStorage.setItem("cue.voice", voice);
  }, [voice]);
  const inputRef = useRef<HTMLInputElement>(null);

  // Move through the progress messages while the AI is working
  useEffect(() => {
    if (!loading) return;
    setStep(0);
    const timer = setInterval(
      () => setStep((s) => Math.min(s + 1, STEPS.length - 1)),
      2500
    );
    return () => clearInterval(timer);
  }, [loading]);

  // Free the preview URL when the file changes
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function pickFile(next: File | undefined) {
    if (!next) return;
    if (!next.type.startsWith("image/") && !next.type.startsWith("video/")) {
      setError("Please choose a photo or a video.");
      return;
    }
    if (next.size > MAX_SIZE) {
      setError("That file is over 200 MB. Try a shorter clip.");
      return;
    }
    setFile(next);
    setPreviewUrl(URL.createObjectURL(next));
    setAnalysis(null);
    setError(null);
  }

  async function generate() {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const upload = await shrinkForUpload(file);
      const result = await analyzeMedia(upload, niche, voice);
      setAnalysis(result);
      setSelected(0);
      setCaptionText(result.captions[0]?.text ?? "");
      setTags(result.hashtags);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function chooseCaption(index: number) {
    if (!analysis) return;
    setSelected(index);
    setCaptionText(analysis.captions[index].text);
  }

  function toggleTag(tag: string) {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  async function save() {
    if (!file || !previewUrl || !analysis) return;
    const thumbnail = await makeThumbnail(file, previewUrl);
    const id = crypto.randomUUID();
    await saveMedia(id, file); // keep the full-quality original for sharing
    onSave({
      id,
      kind: file.type.startsWith("video/") ? "video" : "image",
      thumbnail,
      summary: analysis.summary,
      hook: analysis.hook,
      caption: captionText,
      hashtags: tags,
      bestTime: analysis.bestTime,
      date: null,
      createdAt: Date.now(),
    });
    reset();
  }

  function reset() {
    setFile(null);
    setPreviewUrl(null);
    setAnalysis(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  const isVideo = file?.type.startsWith("video/");

  return (
    <section className="panel composer">
      <div className="panel-head">
        <h2>New post</h2>
        {file && (
          <button className="link" onClick={reset}>
            Start over
          </button>
        )}
      </div>

      {!file ? (
        <label
          className={`dropzone ${dragging ? "is-dragging" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            pickFile(e.dataTransfer.files[0]);
          }}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*,video/*"
            hidden
            onChange={(e) => pickFile(e.target.files?.[0])}
          />
          <span className="dropzone-icon">＋</span>
          <strong>Drop a photo or short video</strong>
          <span className="muted">or click to choose · up to 200 MB</span>
          <span className="muted hint">Larger files take longer to process</span>
        </label>
      ) : (
        <div className="composer-body">
          <div className="preview">
            {isVideo ? (
              <video src={previewUrl!} controls muted playsInline />
            ) : (
              <img src={previewUrl!} alt="Your upload" />
            )}
          </div>

          {!analysis && file.size > BIG_FILE && (
            <p className="big-file-note">
              This is a big file ({(file.size / 1024 / 1024).toFixed(0)} MB), so it may take a minute or two.
              Keep this tab open while it works.
            </p>
          )}

          {!analysis && (
            <button className="primary wide" onClick={generate} disabled={loading}>
              {loading ? (
                <>
                  <span className="spinner" /> {STEPS[step]}…
                </>
              ) : (
                "✨ Generate captions"
              )}
            </button>
          )}
        </div>
      )}

      {!analysis && (
        <details className="voice">
          <summary>
            Match my voice <span className="muted">{voice ? "· on" : "· optional"}</span>
          </summary>
          <p className="muted small">
            Paste 2–3 captions you've written before, so new ones sound like you.
          </p>
          <textarea
            value={voice}
            onChange={(e) => setVoice(e.target.value)}
            rows={4}
            placeholder={"e.g.\nfinally tried the place everyone keeps talking about. the hype is real\nsunday = matcha + no plans"}
            aria-label="Captions you've written before"
          />
        </details>
      )}

      {error && <p className="error">{error}</p>}

      {analysis && (
        <div className="results">
          <div className="hook">
            <span className="label">Hook · first 3 seconds</span>
            <p>“{analysis.hook}”</p>
          </div>

          <div>
            <span className="label">Pick a caption</span>
            <div className="caption-options">
              {analysis.captions.map((c, i) => (
                <button
                  key={c.tone}
                  className={`caption-option ${i === selected ? "is-selected" : ""}`}
                  onClick={() => chooseCaption(i)}
                >
                  <span className="tone">{c.tone}</span>
                  {c.text}
                </button>
              ))}
            </div>
            <textarea
              value={captionText}
              onChange={(e) => setCaptionText(e.target.value)}
              rows={3}
              aria-label="Edit caption"
            />
          </div>

          <div>
            <span className="label">Hashtags · tap to remove</span>
            <div className="tags">
              {analysis.hashtags.map((tag) => (
                <button
                  key={tag}
                  className={`tag ${tags.includes(tag) ? "" : "is-off"}`}
                  onClick={() => toggleTag(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          <p className="best-time">🕒 {analysis.bestTime}</p>

          <button className="primary wide" onClick={save}>
            Save to planner
          </button>
        </div>
      )}
    </section>
  );
}
