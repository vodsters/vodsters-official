/**
 * Upload progress helpers: a smoothed speed estimate plus the wording for
 * "21.4 MB of 589 MB" and "about 37 minutes left".
 */
import { translate, type Lang } from "@/lib/i18n";

const MB = 1024 * 1024;

export function formatMegabytes(bytes: number): string {
  const mb = bytes / MB;
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb >= 100 ? Math.round(mb) : mb.toFixed(1)} MB`;
}

/** Human "time left" wording, rounded to units people can act on. */
export function formatTimeLeft(seconds: number, lang: Lang = "en"): string {
  if (!Number.isFinite(seconds) || seconds < 45) {
    return translate(lang, "time.lessThanMinute");
  }
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) {
    return translate(lang, minutes === 1 ? "time.minute" : "time.minutes", { count: minutes });
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) {
    return translate(lang, hours === 1 ? "time.hour" : "time.hours", { count: hours });
  }
  return translate(lang, "time.hoursMinutes", { hours, minutes: rest });
}

/**
 * Exponentially smoothed upload speed. Raw sample-to-sample speed swings wildly
 * on mobile links, which would make the time estimate jump around, so each new
 * sample only nudges the running average.
 */
export class SpeedTracker {
  private lastBytes = 0;
  private lastAt = 0;
  private startedAt = 0;
  private bytesPerSecond: number | null = null;

  reset(): void {
    this.lastBytes = 0;
    this.lastAt = 0;
    this.startedAt = 0;
    this.bytesPerSecond = null;
  }

  /** Feeds a progress sample; returns seconds remaining, or null while warming up. */
  sample(sent: number, total: number, now = Date.now()): number | null {
    if (!this.startedAt) {
      this.startedAt = now;
      this.lastAt = now;
      this.lastBytes = sent;
      return null;
    }

    const elapsed = (now - this.lastAt) / 1000;
    // Ignore samples that arrive too close together or after a rewind (a
    // resumed chunk can report a lower offset than the previous sample).
    if (elapsed >= 0.5 && sent > this.lastBytes) {
      const instant = (sent - this.lastBytes) / elapsed;
      this.bytesPerSecond =
        this.bytesPerSecond === null ? instant : this.bytesPerSecond * 0.8 + instant * 0.2;
      this.lastAt = now;
      this.lastBytes = sent;
    }

    // Hold back the estimate until there is enough signal to be useful.
    const warmedUp = now - this.startedAt >= 4000;
    if (!warmedUp || !this.bytesPerSecond || this.bytesPerSecond <= 0) return null;

    const remaining = Math.max(total - sent, 0);
    return remaining / this.bytesPerSecond;
  }
}
