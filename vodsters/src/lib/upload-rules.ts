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
