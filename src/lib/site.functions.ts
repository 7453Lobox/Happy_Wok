import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { cleanDomain, DEFAULT_CONTENT, DOMAIN, PHOTO_SLOTS, PREFIX, TEXT_KEYS, TEXT_MAX, type SiteContent, type TextKey } from './content';
import { DEFAULT_LEGAL, type LegalFlags } from './legal';
import { DEFAULT_SERVICE, type PublicState } from './service';

export type SiteInfo = { state: PublicState; title: string; text: string; content: SiteContent; legal: LegalFlags };

/** Public: whether the site is open, in maintenance or closed, and its texts and photos. */
export const getSite = createServerFn({ method: 'GET' }).handler(async (): Promise<SiteInfo> => {
  const { markClosed, readContent, readService } = await import('./site.server');
  const { publicState } = await import('./service');
  const { readLegal } = await import('./legal.server');
  const [content, s, l] = await Promise.all([readContent(), readService().catch(() => DEFAULT_SERVICE), readLegal().catch(() => DEFAULT_LEGAL)]);
  const state = publicState(s);
  if (state !== 'open') markClosed();
  return { state, title: s.maintTitle, text: s.maintText, content, legal: { on: l.on, alcohol: l.alcohol, since: l.since } };
});

const photo = z.string().max(4_000_000, 'La foto pesa demasiado').regex(/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/, 'La foto no es válida').nullable();
const input = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('save'),
    texts: z.object(Object.fromEntries(TEXT_KEYS.map((k) => [k, z.string().trim().max(TEXT_MAX)])) as Record<TextKey, z.ZodString>),
    domain: z.string().transform(cleanDomain).refine((v) => DOMAIN.test(v), 'El dominio no es válido. Ejemplo: mirestaurante.com'),
    prefix: z.string().trim().toUpperCase().regex(PREFIX, 'El prefijo debe tener de 1 a 4 letras, sin tildes ni números'),
    /** Only the photos that change: null goes back to the built-in one. */
    photos: z.object(Object.fromEntries(PHOTO_SLOTS.map((s) => [s, photo.optional()])) as Record<(typeof PHOTO_SLOTS)[number], z.ZodOptional<typeof photo>>),
  }),
  z.object({ action: z.literal('reset') }),
]);

/** SuperAdmin only: «Contenido». */
export const contentAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => { try { return input.parse(d); } catch (e) { throw new Error(e instanceof z.ZodError ? e.issues[0]?.message ?? 'Datos no válidos' : 'Datos no válidos'); } })
  .handler(async ({ data }): Promise<SiteContent> => {
    const { requireSuperadmin } = await import('./demo.server');
    await requireSuperadmin();
    const { database } = await import('./db.server');
    const { readContentStrict } = await import('./site.server');
    const { normalizeContent } = await import('./content');
    const { createHash } = await import('node:crypto');
    const conn = await database().getConnection();
    const put = 'INSERT INTO site_settings(`key`,value) VALUES (?,?) ON DUPLICATE KEY UPDATE value=VALUES(value)';
    const drop = 'DELETE FROM site_settings WHERE `key`=?';
    try {
      await conn.beginTransaction();
      const before = await readContentStrict(conn);
      // A prefix that was ever used stays known, also after going back to the factory values.
      const used = (prefix: string) => [...new Set([...before.oldPrefixes, before.prefix])].filter((x) => x !== prefix);
      let after: SiteContent;
      if (data.action === 'reset') {
        after = { ...DEFAULT_CONTENT, oldPrefixes: used(DEFAULT_CONTENT.prefix) };
        for (const s of PHOTO_SLOTS) await conn.execute(drop, [`content_photo_${s}`]);
      } else {
        const photos = { ...before.photos };
        for (const s of PHOTO_SLOTS) {
          const p = data.photos[s];
          if (p === undefined) continue;
          if (p) { await conn.execute(put, [`content_photo_${s}`, p]); photos[s] = createHash('sha256').update(p).digest('hex').slice(0, 12); }
          else { await conn.execute(drop, [`content_photo_${s}`]); delete photos[s]; }
        }
        after = normalizeContent({ texts: data.texts, photos, domain: data.domain, prefix: data.prefix, oldPrefixes: used(data.prefix) });
      }
      await conn.execute(put, ['content', JSON.stringify(after)]);
      await conn.commit();
      return after;
    } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  });

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Revisa las fechas');
const optionalDay = z.union([z.literal(''), day]);
const serviceInput = z.discriminatedUnion('action', [
  z.object({ action: z.literal('get') }),
  z.object({ action: z.literal('dates'), startedAt: day, paidUntil: day, cycleEnd: day }),
  z.object({ action: z.literal('trial'), days: z.number().int().min(1, 'Escribe entre 1 y 365 días').max(365, 'Escribe entre 1 y 365 días') }),
  z.object({ action: z.literal('pay'), kind: z.enum(['month', 'semester', 'year', 'annual']), method: z.enum(['efectivo', 'transferencia', 'nequi', 'bancolombia', 'daviplata']), amount: z.number().int().positive(), token: z.string().uuid(), promo: z.string().max(36) }),
  z.object({ action: z.literal('promo'), id: z.string().min(1).max(36), to: day, token: z.string().uuid() }),
  z.object({ action: z.literal('suspend'), reason: z.string().trim().min(3, 'Escribe el motivo').max(200), todo: z.string().trim().min(3, 'Escribe qué debe hacer el restaurante').max(300), until: optionalDay }),
  z.object({ action: z.literal('reactivate') }),
  z.object({ action: z.literal('maintenance'), on: z.boolean(), title: z.string().trim().min(3, 'Escribe el título').max(80), text: z.string().trim().min(3, 'Escribe el mensaje').max(400) }),
  z.object({ action: z.literal('close'), password: z.string().min(1, 'Escribe tu contraseña').max(72), phrase: z.literal('ELIMINAR') }),
]);

/** SuperAdmin only: «Gestionar» (trial, dates, payments, suspension, maintenance and closing). */
export const serviceAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => { try { return serviceInput.parse(d); } catch (e) { throw new Error(e instanceof z.ZodError ? e.issues[0]?.message ?? 'Datos no válidos' : 'Datos no válidos'); } })
  .handler(async ({ data }) => {
    const { requireSuperadmin } = await import('./demo.server');
    const actor = await requireSuperadmin();
    const m = await import('./service.server');
    if (data.action !== 'get') await m.manage(actor, data);
    return m.overview();
  });

const igInput = z.object({ link: z.string().trim().max(200), on: z.boolean(), text: z.string().trim().max(60) });
/** «Menú Digital QR»: Instagram QR printed on the receipts. It is the same Instagram shown on the site. */
export const saveInstagram = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => { try { return igInput.parse(d); } catch { throw new Error('Revisa el enlace y la frase'); } })
  .handler(async ({ data }) => {
    const { requireActor } = await import('./pos.server');
    const { canSeeQr } = await import('./team-rules');
    await requireActor(canSeeQr);
    const { handle, instagramError, normalizeBrand } = await import('./brand');
    const bad = instagramError(data.link);
    if (bad) throw new Error(bad);
    if (data.on && !handle(data.link)) throw new Error('Escribe el Instagram del restaurante');
    const { database } = await import('./db.server');
    const { readBrand } = await import('./brand.server');
    const db = database();
    const next = normalizeBrand({ ...(await readBrand(db)), instagram: data.link, igQr: data.on, igText: data.text });
    await db.execute("INSERT INTO site_settings(`key`,value) VALUES ('brand',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify(next)]);
    return next;
  });
