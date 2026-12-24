import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { EMAIL, HEX, NIT, TIME, waDigits } from './brand';

/** Public: name, colors, contact and hours of the restaurant. */
export const getBrand = createServerFn({ method: 'GET' }).handler(async () => {
  const { readBrand } = await import('./brand.server');
  return readBrand();
});

const text = (max: number) => z.string().trim().max(max);
const need = (max: number, msg: string) => z.string().trim().min(2, msg).max(max);
const brandSchema = z.object({
  name: need(40, 'Escribe el nombre del restaurante'), tagline: text(60), specialty: text(60), slogan: need(60, 'Escribe el eslogan'),
  legalName: text(100), notify: text(140),
  nit: text(20).refine((v) => !v || NIT.test(v), 'El NIT o la cédula no es válido. Ejemplo: 900123456-7'),
  email: text(120).refine((v) => !v || EMAIL.test(v), 'El correo no es válido'),
  primary: z.string().regex(HEX, 'El color principal no es válido'), accent: z.string().regex(HEX, 'El color de acento no es válido'),
  address: need(80, 'Escribe la dirección'), city: need(40, 'Escribe la ciudad'), region: text(40),
  mapUrl: text(400).refine((v) => !v || /^https:\/\/\S+$/.test(v), 'El enlace del mapa debe empezar por https://'),
  whatsapp: z.string().transform(waDigits).refine((v) => /^\d{10,15}$/.test(v), 'El WhatsApp no es válido: usa el celular o el número con indicativo'),
  instagram: text(200), facebook: text(200), tiktok: text(200),
  days: z.array(z.number().int().min(0).max(6)).min(1, 'Elige al menos un día de atención').max(7),
  open: z.string().regex(TIME, 'Revisa la hora de apertura'), close: z.string().regex(TIME, 'Revisa la hora de cierre'),
});
const input = z.discriminatedUnion('action', [
  // logo: undefined keeps the current one, null goes back to the built-in one.
  z.object({ action: z.literal('save'), brand: brandSchema, logo: z.string().max(1_500_000, 'El logo pesa demasiado').regex(/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/, 'El logo no es válido').nullable().optional() }),
  z.object({ action: z.literal('reset') }),
]);

/** SuperAdmin only: «Marca del restaurante». */
export const brandAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => { try { return input.parse(d); } catch (e) { throw new Error(e instanceof z.ZodError ? e.issues[0]?.message ?? 'Datos no válidos' : 'Datos no válidos'); } })
  .handler(async ({ data }) => {
    const { requireSuperadmin } = await import('./demo.server');
    await requireSuperadmin();
    const { database } = await import('./db.server');
    const { readBrand } = await import('./brand.server');
    const { normalizeBrand } = await import('./brand');
    const { createHash } = await import('node:crypto');
    const conn = await database().getConnection();
    const put = 'INSERT INTO site_settings(`key`,value) VALUES (?,?) ON DUPLICATE KEY UPDATE value=VALUES(value)';
    try {
      await conn.beginTransaction();
      if (data.action === 'reset') await conn.execute("DELETE FROM site_settings WHERE `key` IN ('brand','brand_logo')");
      else {
        const before = await readBrand(conn);
        const logo = data.logo === undefined ? before.logo : data.logo ? createHash('sha256').update(data.logo).digest('hex').slice(0, 12) : '';
        if (data.logo) await conn.execute(put, ['brand_logo', data.logo]);
        else if (data.logo === null) await conn.execute("DELETE FROM site_settings WHERE `key`='brand_logo'");
        await conn.execute(put, ['brand', JSON.stringify(normalizeBrand({ ...data.brand, logo, igQr: before.igQr, igText: before.igText }))]);
      }
      await conn.commit();
    } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
    return readBrand();
  });
