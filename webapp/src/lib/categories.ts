import type { Lang } from "@/lib/i18n";

export const PODCAST_CATEGORIES = [
  "Film & Animation",
  "Autos & Vehicles",
  "Music",
  "Pets & Animals",
  "Sports",
  "Travel & Events",
  "Gaming",
  "People & Blogs",
  "Comedy",
  "Entertainment",
  "News & Politics",
  "Howto & Style",
  "Education",
  "Science & Technology",
  "Nonprofits & Activism",
] as const;

export type PodcastCategory = (typeof PODCAST_CATEGORIES)[number];

/** Display labels only — the stored category value stays the English key. */
const CATEGORY_LABELS_ES: Record<string, string> = {
  "Film & Animation": "Cine y animación",
  "Autos & Vehicles": "Autos y vehículos",
  Music: "Música",
  "Pets & Animals": "Mascotas y animales",
  Sports: "Deportes",
  "Travel & Events": "Viajes y eventos",
  Gaming: "Videojuegos",
  "People & Blogs": "Personas y blogs",
  Comedy: "Comedia",
  Entertainment: "Entretenimiento",
  "News & Politics": "Noticias y política",
  "Howto & Style": "Tutoriales y estilo",
  Education: "Educación",
  "Science & Technology": "Ciencia y tecnología",
  "Nonprofits & Activism": "ONG y activismo",
};

export function categoryLabel(category: string, lang: Lang = "en"): string {
  if (lang === "es") return CATEGORY_LABELS_ES[category] ?? category;
  return category;
}
