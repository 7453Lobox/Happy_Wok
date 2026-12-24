import { setResponseHeader } from '@tanstack/react-start/server';
import { database, rows } from './db.server';
import { normalizeContent, type PhotoSlot, type SiteContent } from './content';
import { readProvider } from './provider.server';
import { lockInfo, normalizeService, panelLocked, type LockInfo, type Service } from './service';

type Conn = Parameters<typeof rows>[0];
async function setting(conn: Conn, key: string): Promise<string | null> {
  const [r] = await rows<{ value: string | null }>(conn, 'SELECT value FROM site_settings WHERE `key`=?', [key]);
  return r?.value ?? null;
}

/** Texts, photos, domain and prefix in force: what was saved in «Contenido», over the factory values. */
export async function readContent(conn: Conn = database()): Promise<SiteContent> {
  try { const v = await setting(conn, 'content'); return normalizeContent(v ? JSON.parse(v) : null); } catch { return normalizeContent(null); }
}
/** For new orders and code lookups: a database failure must not pass as "factory values". */
export async function readContentStrict(conn: Conn): Promise<SiteContent> {
  const v = await setting(conn, 'content');
  return normalizeContent(v ? JSON.parse(v) : null);
}
/** State of the service. Errors are thrown: nobody gets in because the state could not be read. */
export async function readService(conn: Conn = database()): Promise<Service> {
  const v = await setting(conn, 'service');
  return normalizeService(v ? JSON.parse(v) : null);
}
/** Why this role cannot use the panel right now, or null. The SuperAdmin always can. */
export async function lockFor(role: string | null | undefined): Promise<LockInfo | null> {
  if (role === 'superadmin') return null;
  const s = await readService();
  const text = panelLocked(s) ? lockInfo(s) : null;
  if (!text) return null;
  const { name, whatsapp } = await readProvider();
  return { ...text, provider: { name, whatsapp } };
}
export async function readSitePhoto(slot: PhotoSlot): Promise<{ type: string; body: Buffer } | null> {
  const m = (await setting(database(), `content_photo_${slot}`))?.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
  return m ? { type: m[1]!, body: Buffer.from(m[2]!, 'base64') } : null;
}
/** Tells server.ts to answer the page with 503, so search engines know it is not the real page. */
export const markClosed = () => setResponseHeader('x-hw-closed', '1');
