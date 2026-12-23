import { database, rows } from './db.server';
import { normalizeBrand, type Brand } from './brand';

/** Brand in force: what the SuperAdmin saved in «Marca», over the factory values. */
export async function readBrand(conn: Parameters<typeof rows>[0] = database()): Promise<Brand> {
  try {
    const [r] = await rows<{ value: string | null }>(conn, "SELECT value FROM site_settings WHERE `key`='brand'");
    return normalizeBrand(r?.value ? JSON.parse(r.value) : null);
  } catch { return normalizeBrand(null); }
}
/** Uploaded logo as bytes, or null when the built-in one is used. */
export async function readBrandLogo(): Promise<{ type: string; body: Buffer } | null> {
  const [r] = await rows<{ value: string | null }>(database(), "SELECT value FROM site_settings WHERE `key`='brand_logo'");
  const m = r?.value?.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
  return m ? { type: m[1]!, body: Buffer.from(m[2]!, 'base64') } : null;
}
