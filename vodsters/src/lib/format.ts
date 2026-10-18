import { translate, type Lang } from "@/lib/i18n";

const locale = (lang: Lang) => (lang === "es" ? "es-ES" : "en-US");

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds < 0) return "0:00";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function formatViews(views: number, lang: Lang = "en"): string {
  return translate(lang, views === 1 ? "count.view" : "count.views", {
    count: views.toLocaleString(locale(lang)),
  });
}

export function formatSubscribers(count: number, lang: Lang = "en"): string {
  return translate(lang, count === 1 ? "count.subscriber" : "count.subscribers", {
    count: count.toLocaleString(locale(lang)),
  });
}

export function formatDate(iso: string, lang: Lang = "en"): string {
  return new Date(iso).toLocaleDateString(locale(lang), {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function relativeDate(iso: string, lang: Lang = "en"): string {
  const diff = Date.now() - new Date(iso).getTime();
  const day = 86_400_000;
  if (diff < day) return translate(lang, "date.today");
  const days = Math.floor(diff / day);
  if (days < 7) {
    return translate(lang, days === 1 ? "date.dayAgo" : "date.daysAgo", { count: days });
  }
  if (days < 30) {
    const weeks = Math.floor(days / 7);
    return translate(lang, weeks === 1 ? "date.weekAgo" : "date.weeksAgo", { count: weeks });
  }
  if (days < 365) {
    const months = Math.floor(days / 30);
    return translate(lang, months === 1 ? "date.monthAgo" : "date.monthsAgo", { count: months });
  }
  const years = Math.floor(days / 365);
  return translate(lang, years === 1 ? "date.yearAgo" : "date.yearsAgo", { count: years });
}

export function streamIframeUrl(subdomain: string | null, uid: string): string {
  const host = subdomain ?? "customer-videodelivery";
  return `https://${host}.cloudflarestream.com/${uid}/iframe`;
}

export function relativeTime(iso: string, lang: Lang = "en"): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minute = 60_000;
  if (diff < minute) return translate(lang, "time.justNow");
  const minutes = Math.floor(diff / minute);
  if (minutes < 60) {
    return translate(lang, minutes === 1 ? "time.minuteAgo" : "time.minutesAgo", {
      count: minutes,
    });
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return translate(lang, hours === 1 ? "time.hourAgo" : "time.hoursAgo", { count: hours });
  }
  return relativeDate(iso, lang);
}
