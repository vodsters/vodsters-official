export const MIN_DURATION_SECONDS = 300;

export const MIN_DURATION_MESSAGE =
  "Videos must be at least 5 minutes long. Vodsters is for long-form videos.";

/** Site owner account — exempt from the minimum-duration rule. */
export const OWNER_EMAIL = "santyofff@gmail.com";

/** True when the given authenticated email belongs to the exempt owner. */
export function isOwnerEmail(email: string | null | undefined): boolean {
  return typeof email === "string" && email.toLowerCase() === OWNER_EMAIL;
}

/** Reads a local video file's duration in seconds in the browser. */
export function readVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    const done = (value: number | null) => {
      URL.revokeObjectURL(url);
      resolve(value);
    };
    video.onloadedmetadata = () => {
      const duration = video.duration;
      done(Number.isFinite(duration) && duration > 0 ? duration : null);
    };
    video.onerror = () => done(null);
    video.src = url;
  });
}

/** Captures a representative frame for the video's automatic cover image. */
export function generateVideoThumbnail(file: File): Promise<Blob | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    let settled = false;
    const timeout = window.setTimeout(() => finish(null), 15_000);

    const finish = (blob: Blob | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      video.onloadedmetadata = null;
      video.onseeked = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      resolve(blob);
    };

    const capture = () => {
      if (!video.videoWidth || !video.videoHeight) return finish(null);
      const width = Math.min(640, video.videoWidth);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = Math.max(1, Math.round((video.videoHeight * width) / video.videoWidth));
      const context = canvas.getContext("2d");
      if (!context) return finish(null);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => finish(blob), "image/jpeg", 0.84);
    };

    video.onloadedmetadata = () => {
      const frameTime = Math.min(1, Math.max(0, video.duration / 10));
      if (frameTime === 0) capture();
      else video.currentTime = frameTime;
    };
    video.onseeked = capture;
    video.onerror = () => finish(null);
    video.src = url;
  });
}
