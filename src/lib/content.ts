/**
 * Landing texts and photos, Google description, domain and order prefix.
 * Edited in Super Admin → Contenido and stored in site_settings "content"; without a saved copy the factory values apply.
 * Pure, so the site, the panel and the server share it.
 *
 * Texts accept {nombre}, {ciudad}, {direccion}, {telefono} and {especialidad}, which come from Marca;
 * **bold**, *highlight* and line breaks are shown where the design supports them.
 */
import { brandInfo, type Brand } from "./brand";

export const CONTENT_TEXTS = {
  heroLead: "Especialistas en **arroces al wok** y **asados**. Porciones generosas, fuego alto y el sabor costeño de siempre, en el local o a domicilio.",
  stat1Title: "13", stat1Text: "arroces al wok",
  stat3Title: "Medio · Grande", stat3Text: "para ti o para compartir",
  badgeTop: "Ejecutivos", badgeMain: "$22.000", badgeBottom: "con gaseosa",
  plateWords: "ARROCES AL WOK, ASADOS, CHOP SUEY, DOMICILIOS",
  marquee: "Arroces al wok, Asados, Chop Suey, Ejecutivos $22.000, Domicilios {telefono}",
  stepsEyebrow: "Así nace un {nombre}", stepsTitle: "Fuego alto,\nsabor de casa.",
  step1Title: "Fuego alto", step1Text: "El wok se calienta al máximo para sellar cada grano y darle ese toque ahumado.",
  step2Title: "Salteado al momento", step2Text: "Chorizo artesanal, pollo, cerdo, plátano maduro y la salsa de la casa, todo junto en el wok.",
  step3Title: "Servido generoso", step3Text: "Medio para ti, Grande para compartir. Siempre bien cargado.",
  expandEyebrow: "Para compartir", expandTitle: "Porciones que\nse *comparten.*",
  expandText: "Arroces bien cargados de carne, queso frito y plátano maduro, salteados al momento. En tamaño Grande alcanzan para toda la mesa.",
  expandButton: "Ver arroces al wok",
  railEyebrow: "La especialidad", railTitle: "Arroz Happy al Wok",
  execEyebrow: "Almuerzo resuelto", execTitle: "Arma tu ejecutivo.",
  visitEyebrow: "Visítanos", visitTitle: "Te esperamos en {ciudad}.",
  seoTitle: "{titulo}",
  seoText: "Arroces al wok en tamaño Medio o Grande, ejecutivos, chop suey, asados y sopas. {direccion}, {ciudad}. Pide por WhatsApp al {telefono}.",
  seoMenuTitle: "Carta · {titulo}",
  seoMenuText: "Carta completa de {nombre}: entradas, 13 arroces al wok en tamaño Medio o Grande, ejecutivos, chop suey, espaguetis, asados, sopas, menú infantil y bebidas. Pide por WhatsApp.",
} as const;
export type TextKey = keyof typeof CONTENT_TEXTS;
export const TEXT_KEYS = Object.keys(CONTENT_TEXTS) as TextKey[];
export const TEXT_MAX = 400;

export const PHOTO_SLOTS = ["hero", "step1", "step2", "step3", "expand", "facade"] as const;
export type PhotoSlot = (typeof PHOTO_SLOTS)[number];

export type SiteContent = {
  texts: Record<TextKey, string>;
  /** Version of each uploaded photo (served by /api/site-photo); missing = the built-in one. */
  photos: Partial<Record<PhotoSlot, string>>;
  /** Public address without https://, for Google and the QR codes. */
  domain: string;
  /** Letters before the order number: HW-0142. */
  prefix: string;
  /** Prefixes used before, so orders already created are still found by their code. */
  oldPrefixes: string[];
};

export const DEFAULT_CONTENT: SiteContent = { texts: { ...CONTENT_TEXTS }, photos: {}, domain: "happywok.xatrix.co", prefix: "HW", oldPrefixes: [] };

export const DOMAIN = /^(?=.{4,100}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;
/** orders.code holds 12 characters: up to 4 letters, the dash and 7 digits. */
export const PREFIX = /^[A-Z]{1,4}$/;
/** Domain from what people paste: "https://www.mi-sitio.co/carta" → "www.mi-sitio.co". */
export const cleanDomain = (v: string) => v.trim().toLowerCase().replace(/^https?:\/\//, "").split(/[/?#]/)[0]!;

/** Saved content over the factory values; anything missing or invalid falls back to the factory value. */
export function normalizeContent(v: unknown): SiteContent {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Record<keyof SiteContent, unknown>>;
  const t = (o.texts && typeof o.texts === "object" ? o.texts : {}) as Record<string, unknown>;
  const ph = (o.photos && typeof o.photos === "object" ? o.photos : {}) as Record<string, unknown>;
  const text = (k: TextKey) => { const x = t[k]; return typeof x === "string" && x.trim() ? x.trim().slice(0, TEXT_MAX) : CONTENT_TEXTS[k]; };
  const prefix = typeof o.prefix === "string" && PREFIX.test(o.prefix) ? o.prefix : DEFAULT_CONTENT.prefix;
  return {
    texts: Object.fromEntries(TEXT_KEYS.map((k) => [k, text(k)])) as Record<TextKey, string>,
    photos: Object.fromEntries(PHOTO_SLOTS.flatMap((s) => (typeof ph[s] === "string" && /^[a-f0-9]{12}$/.test(ph[s]) ? [[s, ph[s]]] : []))),
    domain: typeof o.domain === "string" && DOMAIN.test(o.domain) ? o.domain : DEFAULT_CONTENT.domain,
    prefix,
    oldPrefixes: Array.isArray(o.oldPrefixes) ? [...new Set(o.oldPrefixes.filter((x): x is string => typeof x === "string" && PREFIX.test(x) && x !== prefix))] : [],
  };
}

/** Replaces {nombre}, {ciudad}… with the brand data. */
export function fillText(text: string, b: Brand): string {
  const info = brandInfo(b);
  const values: Record<string, string> = { nombre: b.name, ciudad: b.city, direccion: b.address, telefono: info.phone, especialidad: b.specialty, titulo: info.title };
  return text.replace(/\{(\w+)\}/g, (all, k: string) => values[k] ?? all);
}
/** "a, b, c" → ["a", "b", "c"]. */
export const listText = (text: string) => text.split(",").map((w) => w.trim()).filter(Boolean);

export type RichPart = { t: "text" | "b" | "em"; v: string } | { t: "br" };
/** Splits **bold**, *highlight* and line breaks; React renders the parts, so no HTML is ever injected. */
export function richParts(text: string): RichPart[] {
  return text.split("\n").flatMap((line, i): RichPart[] => [
    ...(i ? [{ t: "br" } as const] : []),
    ...line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).filter(Boolean).map((s): RichPart => (/^\*\*.+\*\*$/.test(s) ? { t: "b", v: s.slice(2, -2) } : /^\*.+\*$/.test(s) ? { t: "em", v: s.slice(1, -1) } : { t: "text", v: s })),
  ]);
}
export const siteUrl = (c: Pick<SiteContent, "domain">, path = "") => `https://${c.domain}/${path}`;
export const photoUrl = (c: SiteContent, slot: PhotoSlot, builtIn: string) => (c.photos[slot] ? `/api/site-photo?slot=${slot}&v=${c.photos[slot]}` : builtIn);
