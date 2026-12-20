const THUMB_SIZE = 320;

// Draw an image or video frame onto a small canvas and return a JPEG data URL.
// Small thumbnails keep localStorage from filling up.
function toThumbnail(source: CanvasImageSource, width: number, height: number) {
  const scale = THUMB_SIZE / Math.max(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

function imageThumbnail(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(toThumbnail(img, img.naturalWidth, img.naturalHeight));
    img.onerror = () => reject(new Error("Could not read this image"));
    img.src = url;
  });
}

function videoThumbnail(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onloadeddata = () => {
      // Skip the first frames, which are often black
      video.currentTime = Math.min(0.5, video.duration / 2);
    };
    video.onseeked = () =>
      resolve(toThumbnail(video, video.videoWidth, video.videoHeight));
    video.onerror = () => reject(new Error("Could not read this video"));
    video.src = url;
  });
}

export function makeThumbnail(file: File, previewUrl: string) {
  return file.type.startsWith("video/")
    ? videoThumbnail(previewUrl)
    : imageThumbnail(previewUrl);
}

const MAX_UPLOAD_SIDE = 1600;

// Phone photos are often 3–5 MB. Shrinking them before upload makes
// captions come back much faster, and the AI doesn't need full resolution.
export async function shrinkForUpload(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_UPLOAD_SIDE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 800 * 1024) return file;

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85)
    );
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
  } catch {
    return file; // if the browser can't read it, send the original
  }
}
