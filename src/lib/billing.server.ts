import { database, rows } from './db.server';
import { addMonths, extendPaidUntil, normalizePricing, type Pricing } from './billing';
import type { Payment, Subscription } from './billing.types';

/** Prices in force: what the SuperAdmin saved in «Planes y precios», over the factory values. */
export async function readPricing(conn: Parameters<typeof rows>[0] = database()): Promise<Pricing> {
  try {
    const [r] = await rows<{ value: string | null }>(conn, "SELECT value FROM site_settings WHERE `key`='pricing'");
    return normalizePricing(r?.value ? JSON.parse(r.value) : null);
  } catch { return normalizePricing(null); }
}

export async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export const dateOnly = (v: string | Date) => v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);
export const dateTime = (v: string | Date) => v instanceof Date ? v.toISOString() : new Date(String(v).includes('T') ? String(v) : `${String(v).replace(' ', 'T')}Z`).toISOString();
export const normalizeSub = (s: Subscription): Subscription => ({...s, started_at:dateOnly(s.started_at), paid_until:dateOnly(s.paid_until), cycle_end:dateOnly(s.cycle_end)});
export const normalizePayment = (p: Payment): Payment => ({...p, amount:Number(p.amount), months:Number(p.months), invoice_no:Number(p.invoice_no), created_at:dateTime(p.created_at), paid_at:p.paid_at ? dateTime(p.paid_at) : null, period_start:p.period_start ? dateOnly(p.period_start) : null, period_end:p.period_end ? dateOnly(p.period_end) : null});

/** Lock subscription first so concurrent different payments cannot lose months. */
export async function applyPayment(reference: string, automatic?: { amountInCents: number; currency: string }) {
  const conn = await database().getConnection();
  try {
    await conn.beginTransaction();
    const [raw] = await rows<Subscription>(conn, 'SELECT id,plan,started_at,paid_until,cycle_end,site_mode,landing_bonus FROM subscriptions WHERE id=1 FOR UPDATE');
    if (!raw) throw new Error('No se encontró la suscripción');
    const [p] = await rows<Payment>(conn, 'SELECT * FROM payments WHERE reference=? FOR UPDATE', [reference]);
    if (!p) throw new Error('No se encontró el pago');
    if (!automatic && p.method === 'wompi') throw new Error('Wompi confirma este pago automáticamente');
    if (p.status !== 'pending' || (automatic ? p.method !== 'wompi' || Number(p.amount)*100 !== automatic.amountInCents || automatic.currency !== 'COP' : p.method === 'wompi')) {
      await conn.rollback(); return false;
    }
    const sub = normalizeSub(raw);
    const until = extendPaidUntil(sub.paid_until, Number(p.months));
    await conn.execute("UPDATE payments SET status='paid',paid_at=UTC_TIMESTAMP(3),period_start=?,period_end=? WHERE id=?", [addMonths(until, -Number(p.months)),until,p.id]);
    await conn.execute('UPDATE subscriptions SET paid_until=?,updated_at=UTC_TIMESTAMP(3) WHERE id=1', [until]);
    await conn.commit(); return true;
  } catch(e) { await conn.rollback(); throw e; } finally { conn.release(); }
}
