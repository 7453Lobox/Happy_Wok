import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('get') }),
  z.object({ action: z.literal('set'), plan: z.enum(['esencial', 'pro', 'multi']), mode: z.enum(['full', 'menu', 'landing']), bonus: z.boolean() }),
]);

/** SuperAdmin only: plan, site mode (landing + menu, menu only, landing only) and the landing bonus. */
export const planAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => input.parse(d))
  .handler(async ({ data }) => {
    const { requireSuperadmin } = await import('./demo.server');
    await requireSuperadmin();
    const { database, rows } = await import('./db.server');
    const { normalizeMode } = await import('./billing');
    const db = database();
    if (data.action === 'set') {
      const mode = normalizeMode(data.plan, data.mode);
      if (mode !== data.mode) throw new Error('Esa modalidad no está disponible en este plan');
      const bonus = data.plan !== 'esencial' && mode === 'full' && data.bonus;
      const [r] = await db.execute('UPDATE subscriptions SET plan=?, site_mode=?, landing_bonus=? WHERE id=1', [data.plan, mode, bonus ? 1 : 0]) as unknown as [{ affectedRows: number }];
      if (!r.affectedRows) throw new Error('No hay una suscripción registrada');
    }
    const [s] = await rows<{ plan: string; site_mode: string | null; landing_bonus: number | null }>(db, 'SELECT plan,site_mode,landing_bonus FROM subscriptions WHERE id=1');
    if (!s) throw new Error('No hay una suscripción registrada');
    return { plan: s.plan, mode: normalizeMode(s.plan, s.site_mode), bonus: !!s.landing_bonus };
  });
