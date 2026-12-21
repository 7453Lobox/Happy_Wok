export const QR_BASE_HOST = "happywok.xatrix.co";
const QR_SITE_URL = `https://${QR_BASE_HOST}/`;
/** Table QR codes open the menu page directly. */
export const QR_DEFAULT_URL = `${QR_SITE_URL}carta`;
export const QR_FOREIGN_MSG = "Solo se pueden generar códigos QR de la página de Happy Wok";

/** Accepts a full URL or a path; only the restaurant's own site (or the current host) is allowed. */
export function resolveQrUrl(input: string, currentHost?: string): { ok: true; url: string } | { ok: false; error: string } {
  const raw = input.trim();
  if (!raw) return { ok: true, url: QR_DEFAULT_URL };
  let u: URL;
  try {
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) u = new URL(raw);
    else if (/^[^/#?]+\.[a-z]{2,}(\/|$|[#?])/i.test(raw)) u = new URL(`https://${raw}`);
    else u = new URL(raw.startsWith("/") || raw.startsWith("#") || raw.startsWith("?") ? raw : `/${raw}`, QR_SITE_URL);
  } catch {
    return { ok: false, error: "Dirección no válida" };
  }
  const allowed = [QR_BASE_HOST, `www.${QR_BASE_HOST}`, currentHost].filter(Boolean);
  if (!/^https?:$/.test(u.protocol) || !allowed.includes(u.host)) return { ok: false, error: QR_FOREIGN_MSG };
  if (u.host !== currentHost || u.host === QR_BASE_HOST) u.protocol = u.host.includes("localhost") ? u.protocol : "https:";
  return { ok: true, url: u.toString() };
}
