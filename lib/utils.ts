import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const customTwMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        "text-display-2xs",
        "text-display-sm",
        "text-display-xs",
        "text-mono-2xs",
        "text-mono-3xl",
        "text-mono-base",
        "text-mono-sm",
        "text-mono-xs",
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return customTwMerge(clsx(inputs));
}

/**
 * Serializes a Next.js page `searchParams` object into a query string (without the leading "?").
 * Handles `undefined` and repeated (array) values.
 */
export function searchParamsToQuery(
  searchParams?: Record<string, string | string[] | undefined> | null,
): string {
  if (!searchParams) return "";

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) params.append(key, item);
    } else {
      params.set(key, value);
    }
  }

  return params.toString();
}

export function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Normalizes and converts an author name into a clean, URL-friendly slug.
 * Handles diacritics / accents (e.g. "falk schröter" -> "falk-schroter").
 * Also transliterates common Latin letters that do not decompose via NFD (e.g. "Ł" -> "l", "ß" -> "ss").
 */
export function slugifyAuthor(name: string): string {
  const specialCharMap: Record<string, string> = {
    æ: "ae",
    đ: "d",
    ð: "d",
    ı: "i",
    ł: "l",
    ø: "o",
    œ: "oe",
    ß: "ss",
    þ: "th",
  };

  return name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[æßøœðþđłı]/g, (ch) => specialCharMap[ch] ?? ch)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Parses an author field (string or string array) into individual author names.
 * Supports comma (,), ampersand (&), 'and', and slash (/) delimiters.
 */
export function parseAuthors(author?: string | string[] | null): string[] {
  if (!author) return [];
  const rawList = Array.isArray(author) ? author : [author];
  return rawList
    .flatMap((item) => {
      if (typeof item !== "string") return [];
      return item
        .split(/,|\s+&\s+|\s+and\s+|\s+\/\s+/i)
        .map((a) => a.trim())
        .filter(Boolean);
    })
    .filter((name, idx, arr) => arr.indexOf(name) === idx);
}

/**
 * Normalizes a tag string into a clean, lowercased, kebab-cased tag.
 */
export function normalizeTag(rawTag: string): string {
  return rawTag
    .toLowerCase()
    .trim()
    .replace(/^#+/, "")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-_]/g, "");
}

export function getResourceId(
  target: { id?: string; title?: string; slug?: string; url?: string } | string,
): string {
  if (typeof target === "string") return target;
  if (target.id) return target.id;
  if (target.url) return target.url;
  if (target.slug) return target.slug;
  if (target.title) return slugify(target.title);
  return "";
}

export function downloadStringAsFile(content: string, filename: string, mimeType = "text/plain") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();

  URL.revokeObjectURL(url);
}

export type Theme = "red" | "orange" | "yellow" | "green" | "cyan" | "blue" | "purple" | "pink";

/* eslint-disable perfectionist/sort-objects */

const UNIFIED_THEME = {
  bg: "bg-card text-foreground",
  border: "border-border/60",
  chip: "hover:bg-muted text-foreground",
  dot: "bg-accent",
  dotActive: "bg-primary",
  dotInactive: "bg-muted-foreground/40",
  label: "text-foreground",
  pillActive: "bg-primary text-primary-foreground",
  soft: "bg-muted/50",
};

export const THEME_CONFIG: Record<
  Theme,
  {
    bg: string;
    border: string;
    chip: string;
    dot: string;
    dotActive: string;
    dotInactive: string;
    label: string;
    pillActive: string;
    soft: string;
  }
> = {
  blue: UNIFIED_THEME,
  cyan: UNIFIED_THEME,
  green: UNIFIED_THEME,
  orange: UNIFIED_THEME,
  pink: UNIFIED_THEME,
  purple: UNIFIED_THEME,
  red: UNIFIED_THEME,
  yellow: UNIFIED_THEME,
};
/* eslint-enable perfectionist/sort-objects */

export function getCategoryTheme(
  _category?: string,
  _itemType: "resource" | "tool" = "resource",
  _index?: number,
  _allCategories?: string[],
): Theme {
  return "red";
}

/**
 * Checks if a string is a syntactically valid HTTP/HTTPS URL with a valid hostname.
 */
export function isValidHttpUrl(urlString: string | null | undefined): boolean {
  if (!urlString || typeof urlString !== "string") return false;
  const trimmed = urlString.trim();
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      Boolean(parsed.hostname) &&
      parsed.hostname.includes(".")
    );
  } catch {
    return false;
  }
}

export type OgImageBgColor = "none" | "white" | "dark" | "zinc" | string;
export type OgImageFitOption = "cover" | "contain";

export interface OgImageStyle {
  bg: OgImageBgColor;
  fit: OgImageFitOption;
}

export function parseOgImageStyle(ogImageBg?: string | null): OgImageStyle {
  const normalized = (ogImageBg || "").toLowerCase().trim();
  const isContain = normalized.includes("contain");
  const fit: OgImageFitOption = isContain ? "contain" : "cover";

  const bgPart = normalized
    .replace(/\bcontain\b/g, "")
    .replace(/\bcover\b/g, "")
    .trim();

  let bg: OgImageBgColor = "none";
  if (bgPart === "white" || bgPart === "light") {
    bg = "white";
  } else if (bgPart === "dark" || bgPart === "black") {
    bg = "dark";
  } else if (bgPart === "zinc") {
    bg = "zinc";
  } else if (bgPart.startsWith("#") || bgPart.startsWith("rgb")) {
    bg = bgPart;
  } else if (bgPart && bgPart !== "none" && bgPart !== "default") {
    bg = bgPart;
  }

  return { bg, fit };
}

export function serializeOgImageStyle(bg: OgImageBgColor, fit: OgImageFitOption): string {
  const cleanBg = bg === "default" ? "none" : bg;
  if (fit === "contain") {
    return cleanBg === "none" ? "contain" : `${cleanBg} contain`;
  }
  return cleanBg;
}
