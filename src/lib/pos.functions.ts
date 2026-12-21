import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { PAY_METHODS } from './pos';

const uuid = z.string().uuid();
const payment = z.object({
  method: z.enum(PAY_METHODS),
  amount: z.number().int().positive().max(50_000_000),
  reference: z.string().trim().max(40).optional(),
  cashReceived: z.number().int().nonnegative().max(50_000_000).nullable().optional(),
  byCourier: z.boolean().optional(),
});
const modules = z.object({ caja: z.boolean(), cocina: z.boolean(), domicilios: z.boolean(), mesero: z.boolean(), facturacion: z.boolean() });
const posSettings = z.object({
  kitchenScreen: z.boolean(),
  printWithScreen: z.boolean(),
  docLabel: z.enum(['Comprobante de caja', 'Comprobante de venta']),
  prefix: z.string().trim().regex(/^[A-Z0-9-]{0,10}$/, 'El prefijo solo admite letras mayúsculas, números y guiones'),
  headerLines: z.array(z.string().trim().max(48)).max(4),
  footer: z.string().trim().max(80),
  dispatchTicket: z.boolean(),
  tipOptions: z.array(z.number().int().min(1).max(30)).min(1).max(3),
});

const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('settings') }),
  z.object({ action: z.literal('setModules'), modules }),
  z.object({ action: z.literal('setPos'), pos: posSettings }),
  z.object({ action: z.literal('queue') }),
  z.object({ action: z.literal('receive'), code: z.string().max(20) }),
  z.object({ action: z.literal('sendKitchen'), id: uuid }),
  z.object({ action: z.literal('kitchenBoard') }),
  z.object({ action: z.literal('setKitchen'), id: uuid, state: z.enum(['pending', 'preparing', 'done']) }),
  z.object({ action: z.literal('charge'), id: uuid, tip: z.number().int().nonnegative().max(10_000_000).nullable(), payments: z.array(payment).min(1).max(6) }),
  z.object({ action: z.literal('void'), id: uuid, reason: z.string().max(160) }),
  z.object({ action: z.literal('cancel'), id: uuid, reason: z.string().max(160) }),
  z.object({ action: z.literal('assign'), id: uuid, courierId: uuid }),
  z.object({ action: z.literal('deliver'), id: uuid, payments: z.array(payment).min(1).max(6).nullable().optional() }),
  z.object({ action: z.literal('courierMine') }),
  z.object({ action: z.literal('settle'), courierId: uuid }),
  z.object({ action: z.literal('openSession'), openingCash: z.number().int().nonnegative() }),
  z.object({ action: z.literal('closeSession'), counted: z.number().int().nonnegative(), notes: z.string().max(200) }),
]);
export type PosInput = z.infer<typeof input>;

/** Caja, cocina y domicilios. Each action checks its own role; messages from the rules reach the user as written. */
export const pos = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => {
    try { return input.parse(d); } catch (e) { throw new Error(e instanceof z.ZodError ? e.issues[0]?.message ?? 'Datos no válidos' : 'Datos no válidos'); }
  })
  .handler(async ({ data }) => {
    const s = await import('./pos.server');
    const { canUseCaja, canUseKitchen, canDeliver, canVoid, canEditMenu } = s.roles;
    try {
      switch (data.action) {
        case 'settings': return { kind: 'settings' as const, ...(await s.settingsFor(await s.requireActor(() => true))) };
        case 'setModules': {
          await s.requireActor((r) => r === 'superadmin');
          await s.setModules(data.modules);
          return { kind: 'ok' as const };
        }
        case 'setPos': {
          await s.requireActor(canEditMenu);
          await s.setPos(data.pos);
          return { kind: 'ok' as const };
        }
        case 'queue': await s.requireActor(canUseCaja); return { kind: 'queue' as const, ...(await s.queue()) };
        case 'receive': await s.requireActor(canUseCaja); return { kind: 'order' as const, order: await s.receive(data.code) };
        case 'sendKitchen': await s.requireActor(canUseCaja); return { kind: 'order' as const, order: await s.sendKitchen(data.id) };
        case 'kitchenBoard': await s.requireActor(canUseKitchen); return { kind: 'board' as const, ...(await s.kitchenBoard()) };
        case 'setKitchen': await s.requireActor(canUseKitchen); return { kind: 'order' as const, order: await s.setKitchen(data.id, data.state) };
        case 'charge': { const a = await s.requireActor(canUseCaja); return { kind: 'order' as const, order: await s.charge(a, data.id, data.tip, data.payments) }; }
        case 'void': { const a = await s.requireActor(canVoid); return { kind: 'void' as const, ...(await s.voidReceipt(a, data.id, data.reason)) }; }
        case 'cancel': await s.requireActor(canUseCaja); return { kind: 'order' as const, order: await s.cancelOrder(data.id, data.reason) };
        case 'assign': await s.requireActor(canUseCaja); return { kind: 'order' as const, order: await s.assignCourier(data.id, data.courierId) };
        case 'deliver': { const a = await s.requireActor((r) => canUseCaja(r) || canDeliver(r)); return { kind: 'order' as const, order: await s.markDelivered(a, data.id, data.payments ?? null) }; }
        case 'courierMine': { const a = await s.requireActor(canDeliver); return { kind: 'courier' as const, ...(await s.courierMine(a)) }; }
        case 'settle': { const a = await s.requireActor(canUseCaja); return { kind: 'settle' as const, ...(await s.settle(a, data.courierId)) }; }
        case 'openSession': { const a = await s.requireActor(canUseCaja); return { kind: 'session' as const, session: await s.startSession(a, data.openingCash) }; }
        case 'closeSession': { const a = await s.requireActor(canUseCaja); return { kind: 'closed' as const, ...(await s.closeSession(a, data.counted, data.notes)) }; }
      }
    } catch (e) {
      if (s.isPosError(e)) throw new Error(e.message);
      console.error('Caja: error', e instanceof Error ? e.message.slice(0, 200) : 'Error');
      throw new Error('No se pudo completar la operación. Inténtalo de nuevo.');
    }
  });
