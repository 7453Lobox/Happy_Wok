/**
 * Caja, cocina y domicilios: server logic. Every action checks the signed-in role and the contracted modules.
 */
import { getCookie, getRequest, setResponseHeader } from '@tanstack/react-start/server';
import { createHash, randomUUID } from 'node:crypto';
import type { Pool, PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { database, rows } from './db.server';
import { canDeliver, canEditMenu, canUseCaja, canUseKitchen, canVoid, canWait, type TeamRole } from './team-rules';
import {
  DEFAULT_MODULES, DEFAULT_POS, WAIT_MINUTES, orderCode, parseCode, paymentError, summarizeSession, validTip,
  type KitchenState, type Modules, type PaymentInput, type PayMethod, type PosSettings,
} from './pos';

export type Actor = { id: string; email: string; role: TeamRole };
type Conn = Pool | PoolConnection;
type Val = string | number | boolean | null;

export class PosError extends Error {}
export const fail = (msg: string): never => { throw new PosError(msg); };

/** Signed-in account with a role allowed by `check`; the request must come from the site itself. */
export async function requireActor(check: (r: TeamRole) => boolean): Promise<Actor> {
  setResponseHeader('Cache-Control', 'private, no-store');
  const origin = process.env['APP_ORIGIN'];
  const incoming = getRequest().headers.get('origin');
  if (!origin || (incoming && incoming !== origin && incoming !== new URL(getRequest().url).origin)) fail('Solicitud no permitida');
  const hash = createHash('sha256').update(getCookie('hw_session') ?? '').digest('hex');
  const [actor] = await rows<Actor>(database(), `SELECT a.id,a.email,r.role FROM accounts a
    JOIN user_roles r ON r.user_id=a.id JOIN sessions s ON s.user_id=a.id
    WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP() AND s.version=a.session_version`, [hash]);
  if (!actor) fail('Inicia sesión de nuevo');
  if (!check(actor!.role)) fail('No tienes permiso para esta acción');
  return actor!;
}

export async function q<T>(conn: Conn, sql: string, values: Val[] = []): Promise<T[]> {
  const [r] = await conn.execute<RowDataPacket[]>(sql, values);
  return r as T[];
}
export async function run(conn: Conn, sql: string, values: Val[] = []) {
  const [r] = await conn.execute<ResultSetHeader>(sql, values);
  return r;
}
export async function tx<T>(fn: (c: PoolConnection) => Promise<T>): Promise<T> {
  const c = await database().getConnection();
  try {
    await c.beginTransaction();
    const out = await fn(c);
    await c.commit();
    return out;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally { c.release(); }
}
/** Next value of a named counter, atomic inside the current transaction. */
export async function nextCounter(conn: Conn, name: string): Promise<number> {
  await run(conn, 'INSERT INTO counters(name,value) VALUES (?,LAST_INSERT_ID(1)) ON DUPLICATE KEY UPDATE value=LAST_INSERT_ID(value+1)', [name]);
  const [r] = await q<{ n: number }>(conn, 'SELECT LAST_INSERT_ID() AS n');
  return Number(r!.n);
}

/* ---------------- settings ---------------- */
async function readJson<T extends object>(conn: Conn, key: string, defaults: T): Promise<T> {
  const [r] = await q<{ value: string | null }>(conn, 'SELECT value FROM site_settings WHERE `key`=?', [key]);
  if (!r?.value) return { ...defaults };
  try { return { ...defaults, ...(JSON.parse(r.value) as Partial<T>) }; } catch { return { ...defaults }; }
}
async function writeJson(conn: Conn, key: string, value: object) {
  await run(conn, 'INSERT INTO site_settings(`key`,value) VALUES (?,?) ON DUPLICATE KEY UPDATE value=VALUES(value)', [key, JSON.stringify(value)]);
}
export const getModules = (conn: Conn = database()) => readJson<Modules>(conn, 'modules', DEFAULT_MODULES);
export const getPos = (conn: Conn = database()) => readJson<PosSettings>(conn, 'pos', DEFAULT_POS);
export async function setModules(m: Modules) {
  // Mesero needs Caja (the table is charged at the till); electronic invoicing is not built yet.
  await writeJson(database(), 'modules', { ...m, mesero: m.mesero && m.caja, facturacion: false });
}
export async function setPos(p: PosSettings) { await writeJson(database(), 'pos', p); }
/** What the public cart needs: whether to offer the voluntary tip and with which choices. */
export async function publicPos() {
  try {
    const db = database();
    const [m, p] = await Promise.all([getModules(db), getPos(db)]);
    return { tips: m.caja, tipOptions: p.tipOptions };
  } catch { return { tips: false, tipOptions: DEFAULT_POS.tipOptions }; }
}

/* ---------------- orders ---------------- */
export type PosPayment = { id: string; method: PayMethod; amount: number; reference: string; cashReceived: number | null; byCourier: boolean; settled: boolean };
export type PosReceipt = { id: string; prefix: string; number: number; subtotal: number; tip: number; total: number; createdAt: string; cashier: string; voided: boolean; payments: PosPayment[] };
export type PosItem = { id: string; name: string; qty: number; unit: number; total: number; rice: string; side: string; note: string };
export type PosOrder = {
  id: string; code: string; createdAt: string; receivedAt: string | null; status: 'pending' | 'confirmed' | 'cancelled'; cancelReason: string;
  customerName: string; phone: string; delivery: 'mesa' | 'domicilio' | 'recoger'; table: string; address: string;
  payment: string; cashWith: string; notes: string; subtotal: number; tip: number; tipPercent: number | null; tipBy: 'none' | 'client' | 'cashier';
  kitchen: KitchenState; kitchenSentAt: string | null; kitchenStartedAt: string | null; kitchenDoneAt: string | null;
  courierId: string | null; courier: string; dispatchedAt: string | null; deliveredAt: string | null;
  receipt: PosReceipt | null; items: PosItem[];
  /** Mesero: table account this order belongs to, its round number and who sent it. */
  tabId: string | null; round: number | null; source: 'web' | 'mesero'; waiterId: string | null; waiter: string; servedAt: string | null; comandaPrinted: boolean;
};

export const iso = (v: string | Date | null | undefined) => (v == null ? null : v instanceof Date ? v.toISOString() : new Date(v.includes('T') ? v : `${v.replace(' ', 'T')}Z`).toISOString());
const list = (v: unknown): string[] => { try { const p = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(p) ? p.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } };
export const shortName = (email: string | null | undefined) => (email ? email.split('@')[0]! : '');

type OrderRow = Record<string, unknown> & { id: string; receipt_id: string | null };
const ORDER_FIELDS = `o.id,o.code,o.created_at,o.wa_received_at,o.status,o.cancel_reason,o.customer_name,o.customer_phone,o.delivery,o.table_number,o.address,o.payment,o.cash_with,o.notes,o.total,o.tip,o.tip_percent,o.tip_by,
  o.kitchen,o.kitchen_sent_at,o.kitchen_started_at,o.kitchen_done_at,o.courier_id,c.email AS courier_email,o.dispatched_at,o.delivered_at,o.receipt_id,
  o.tab_id,o.round_no,o.source,o.waiter_id,w.email AS waiter_email,o.served_at,o.comanda_printed_at`;

export async function loadOrders(conn: Conn, where: string, values: Val[] = [], limit = 300): Promise<PosOrder[]> {
  const orderRows = await q<OrderRow>(conn, `SELECT ${ORDER_FIELDS} FROM orders o LEFT JOIN accounts c ON c.id=o.courier_id LEFT JOIN accounts w ON w.id=o.waiter_id WHERE o.is_demo=0 AND (${where}) ORDER BY o.created_at DESC LIMIT ${Math.min(500, Math.max(1, limit))}`, values);
  if (!orderRows.length) return [];
  const ids = orderRows.map((o) => o.id);
  const marks = ids.map(() => '?').join(',');
  const items = await q<Record<string, unknown>>(conn, `SELECT id,order_id,name,quantity,unit_base_price,line_total,sauces,fries_sauces,note FROM order_items WHERE order_id IN (${marks})`, ids);
  const receiptIds = orderRows.map((o) => o.receipt_id).filter((x): x is string => !!x);
  const receipts = receiptIds.length ? await q<Record<string, unknown>>(conn, `SELECT r.*,a.email AS cashier_email FROM receipts r LEFT JOIN accounts a ON a.id=r.cashier_id WHERE r.id IN (${receiptIds.map(() => '?').join(',')})`, receiptIds) : [];
  const pays = receiptIds.length ? await q<Record<string, unknown>>(conn, `SELECT * FROM receipt_payments WHERE receipt_id IN (${receiptIds.map(() => '?').join(',')})`, receiptIds) : [];
  const byReceipt = new Map<string, PosPayment[]>();
  for (const p of pays) {
    const id = String(p['receipt_id']);
    byReceipt.set(id, [...(byReceipt.get(id) ?? []), {
      id: String(p['id']), method: p['method'] as PayMethod, amount: Number(p['amount']), reference: String(p['reference'] ?? ''),
      cashReceived: p['cash_received'] == null ? null : Number(p['cash_received']), byCourier: !!p['by_courier'], settled: !!p['settlement_id'],
    }]);
  }
  const receiptMap = new Map(receipts.map((r) => [String(r['id']), {
    id: String(r['id']), prefix: String(r['prefix']), number: Number(r['number']), subtotal: Number(r['subtotal']), tip: Number(r['tip']), total: Number(r['total']),
    createdAt: iso(r['created_at'] as string)!, cashier: shortName(r['cashier_email'] as string), voided: !!r['voided_at'], payments: byReceipt.get(String(r['id'])) ?? [],
  } satisfies PosReceipt]));
  const itemsBy = new Map<string, PosItem[]>();
  for (const i of items) {
    const id = String(i['order_id']);
    itemsBy.set(id, [...(itemsBy.get(id) ?? []), {
      id: String(i['id']), name: String(i['name']), qty: Number(i['quantity']), unit: Number(i['unit_base_price']), total: Number(i['line_total']),
      rice: list(i['sauces'])[0] ?? '', side: list(i['fries_sauces'])[0] ?? '', note: String(i['note'] ?? ''),
    }]);
  }
  return orderRows.map((o) => ({
    id: o.id, code: String(o['code'] ?? ''), createdAt: iso(o['created_at'] as string)!, receivedAt: iso(o['wa_received_at'] as string),
    status: o['status'] as PosOrder['status'], cancelReason: String(o['cancel_reason'] ?? ''),
    customerName: String(o['customer_name']), phone: String(o['customer_phone']), delivery: o['delivery'] as PosOrder['delivery'],
    table: String(o['table_number'] ?? ''), address: String(o['address'] ?? ''), payment: String(o['payment']), cashWith: String(o['cash_with'] ?? ''), notes: String(o['notes'] ?? ''),
    subtotal: Number(o['total']), tip: Number(o['tip'] ?? 0), tipPercent: o['tip_percent'] == null ? null : Number(o['tip_percent']), tipBy: (o['tip_by'] ?? 'none') as PosOrder['tipBy'],
    kitchen: (o['kitchen'] ?? 'none') as KitchenState, kitchenSentAt: iso(o['kitchen_sent_at'] as string), kitchenStartedAt: iso(o['kitchen_started_at'] as string), kitchenDoneAt: iso(o['kitchen_done_at'] as string),
    courierId: (o['courier_id'] as string | null) ?? null, courier: shortName(o['courier_email'] as string), dispatchedAt: iso(o['dispatched_at'] as string), deliveredAt: iso(o['delivered_at'] as string),
    receipt: o.receipt_id ? receiptMap.get(o.receipt_id) ?? null : null,
    items: itemsBy.get(o.id) ?? [],
    tabId: (o['tab_id'] as string | null) ?? null, round: o['round_no'] == null ? null : Number(o['round_no']), source: (o['source'] ?? 'web') as PosOrder['source'],
    waiterId: (o['waiter_id'] as string | null) ?? null, waiter: shortName(o['waiter_email'] as string), servedAt: iso(o['served_at'] as string), comandaPrinted: !!o['comanda_printed_at'],
  }));
}
export async function oneOrder(conn: Conn, id: string, lock = false): Promise<PosOrder> {
  if (lock) await q(conn, 'SELECT id FROM orders WHERE id=? FOR UPDATE', [id]);
  const [o] = await loadOrders(conn, 'o.id=?', [id], 1);
  if (!o) fail('No se encontró el pedido');
  return o!;
}
export const activeReceipt = (o: PosOrder) => (o.receipt && !o.receipt.voided ? o.receipt : null);

/* ---------------- cash session ---------------- */
export async function openSession(conn: Conn = database()) {
  const [s] = await q<Record<string, unknown>>(conn, 'SELECT s.*,a.email AS opened_email FROM cash_sessions s LEFT JOIN accounts a ON a.id=s.opened_by WHERE s.closed_at IS NULL ORDER BY s.opened_at DESC LIMIT 1');
  return s ? { id: String(s['id']), openedAt: iso(s['opened_at'] as string)!, openedBy: shortName(s['opened_email'] as string), openingCash: Number(s['opening_cash']) } : null;
}
async function sessionSummary(conn: Conn, sessionId: string, opening: number) {
  const receipts = await q<Record<string, unknown>>(conn, 'SELECT id,total,tip,voided_at FROM receipts WHERE session_id=?', [sessionId]);
  const ids = receipts.map((r) => String(r['id']));
  const pays = ids.length ? await q<Record<string, unknown>>(conn, `SELECT receipt_id,method,amount,by_courier,settlement_id FROM receipt_payments WHERE receipt_id IN (${ids.map(() => '?').join(',')})`, ids) : [];
  const [st] = await q<{ s: number | null }>(conn, 'SELECT SUM(amount) AS s FROM courier_settlements WHERE session_id=?', [sessionId]);
  return summarizeSession(opening, receipts.map((r) => ({
    total: Number(r['total']), tip: Number(r['tip']), voided: !!r['voided_at'],
    payments: pays.filter((p) => p['receipt_id'] === r['id']).map((p) => ({ method: p['method'] as PayMethod, amount: Number(p['amount']), byCourier: !!p['by_courier'], settled: !!p['settlement_id'] })),
  })), Number(st?.s ?? 0));
}

/* ---------------- couriers ---------------- */
async function couriers(conn: Conn) {
  const list = await q<{ id: string; email: string }>(conn, "SELECT a.id,a.email FROM accounts a JOIN user_roles r ON r.user_id=a.id WHERE r.role='domiciliario' ORDER BY a.email");
  const pending = await q<{ courier_id: string; s: number }>(conn, `SELECT p.courier_id,SUM(p.amount) AS s FROM receipt_payments p JOIN receipts r ON r.id=p.receipt_id
    JOIN orders o ON o.receipt_id=r.id WHERE p.by_courier=1 AND p.method='efectivo' AND p.settlement_id IS NULL AND r.voided_at IS NULL AND o.delivered_at IS NOT NULL AND p.courier_id IS NOT NULL GROUP BY p.courier_id`);
  const map = new Map(pending.map((p) => [p.courier_id, Number(p.s)]));
  return list.map((c) => ({ id: c.id, name: shortName(c.email), pendingCash: map.get(c.id) ?? 0 }));
}

/* ---------------- actions ---------------- */
export async function settingsFor(actor: Actor) {
  const db = database();
  const [modules, pos] = await Promise.all([getModules(db), getPos(db)]);
  return { role: actor.role, modules, pos };
}

/** The till's view: orders of the last 36 hours that still matter, the open session and the riders. */
export async function queue() {
  const db = database();
  const [modules, pos, session] = await Promise.all([getModules(db), getPos(db), openSession(db)]);
  if (!modules.caja) fail('El módulo de Caja no está activo');
  const orders = await loadOrders(db, `o.code IS NOT NULL AND o.created_at >= UTC_TIMESTAMP() - INTERVAL 36 HOUR`);
  const summary = session ? await sessionSummary(db, session.id, session.openingCash) : null;
  const tabs = modules.mesero ? await (await import('./mesas.server')).activeTabs(db, pos) : [];
  return { now: new Date().toISOString(), waitMinutes: WAIT_MINUTES, orders, session, summary, couriers: modules.domicilios ? await couriers(db) : [], modules, pos, tabs };
}

export async function receive(code: string) {
  const n = parseCode(code);
  if (!n) fail('Escribe el código del pedido, por ejemplo 142 o HW-0142');
  return tx(async (c) => {
    const [row] = await q<{ id: string; status: string; wa_received_at: unknown }>(c, 'SELECT id,status,wa_received_at FROM orders WHERE code=? AND is_demo=0 FOR UPDATE', [orderCode(n!)]);
    if (!row) fail(`No hay un pedido con el código ${orderCode(n!)}`);
    if (row!.status === 'cancelled') fail('Ese pedido fue cancelado');
    if (!row!.wa_received_at) await run(c, "UPDATE orders SET wa_received_at=UTC_TIMESTAMP(3), status='confirmed', confirmed_at=COALESCE(confirmed_at,UTC_TIMESTAMP(3)), updated_at=UTC_TIMESTAMP(3) WHERE id=?", [row!.id]);
    return oneOrder(c, row!.id);
  });
}

export async function sendKitchen(id: string) {
  return tx(async (c) => {
    const o = await oneOrder(c, id, true);
    if (o.status === 'cancelled') fail('El pedido está cancelado');
    if (!o.receivedAt) fail('Primero confirma que el pedido llegó por WhatsApp');
    if (o.kitchen === 'none') await run(c, "UPDATE orders SET kitchen='pending', kitchen_sent_at=UTC_TIMESTAMP(3), updated_at=UTC_TIMESTAMP(3) WHERE id=?", [id]);
    return oneOrder(c, id);
  });
}

export async function kitchenBoard() {
  const db = database();
  const modules = await getModules(db);
  const orders = await loadOrders(db, `o.status<>'cancelled' AND (o.kitchen IN ('pending','preparing') OR (o.kitchen='done' AND o.kitchen_done_at >= UTC_TIMESTAMP() - INTERVAL 30 MINUTE)) AND o.kitchen_sent_at >= UTC_TIMESTAMP() - INTERVAL 24 HOUR`);
  return { now: new Date().toISOString(), screen: modules.cocina, orders: orders.reverse() };
}

export async function setKitchen(id: string, state: KitchenState) {
  if (state === 'none') fail('Estado no válido');
  return tx(async (c) => {
    const o = await oneOrder(c, id, true);
    if (o.kitchen === 'none') fail('La comanda aún no se ha enviado a cocina');
    const col = state === 'pending' ? null : state === 'preparing' ? 'kitchen_started_at' : 'kitchen_done_at';
    await run(c, `UPDATE orders SET kitchen=?, ${col ? `${col}=COALESCE(${col},UTC_TIMESTAMP(3)),` : ''} ${state === 'pending' ? 'kitchen_started_at=NULL, kitchen_done_at=NULL,' : state === 'preparing' ? 'kitchen_done_at=NULL,' : ''} updated_at=UTC_TIMESTAMP(3) WHERE id=?`, [state, id]);
    return oneOrder(c, id);
  });
}

export async function charge(actor: Actor, id: string, tipIn: number | null, payments: PaymentInput[]) {
  return tx(async (c) => {
    const modules = await getModules(c);
    const pos = await getPos(c);
    const session = await openSession(c);
    if (!session) fail('Abre la caja antes de cobrar');
    const o = await oneOrder(c, id, true);
    if (o.status === 'cancelled') fail('El pedido está cancelado');
    if (!o.receivedAt) fail('Primero confirma que el pedido llegó por WhatsApp');
    if (activeReceipt(o)) fail('Este pedido ya tiene comprobante');
    if (o.tabId) fail(`Este pedido es parte de la cuenta de la Mesa ${o.table}: cóbralo desde la mesa`);
    const tip = o.tipBy === 'client' ? o.tip : Math.max(0, Math.round(tipIn ?? 0));
    if (!validTip(o.subtotal, tip)) fail('La propina no es válida');
    const total = o.subtotal + tip;
    const error = paymentError(total, payments);
    if (error) fail(error);
    if (payments.some((p) => p.byCourier) && !(modules.domicilios && o.delivery === 'domicilio')) fail('Solo los domicilios los cobra el domiciliario');
    const number = await nextCounter(c, 'receipt');
    const receiptId = randomUUID();
    await run(c, `INSERT INTO receipts(id,prefix,number,order_id,session_id,subtotal,tip,total,cashier_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(3))`,
      [receiptId, pos.prefix.slice(0, 10), number, id, session!.id, o.subtotal, tip, total, actor.id]);
    for (const p of payments) {
      await run(c, 'INSERT INTO receipt_payments(id,receipt_id,method,amount,reference,cash_received,by_courier,courier_id) VALUES (?,?,?,?,?,?,?,?)', [
        randomUUID(), receiptId, p.method, p.amount, (p.reference ?? '').slice(0, 40), p.method === 'efectivo' ? p.cashReceived ?? null : null,
        p.byCourier ? 1 : 0, p.byCourier ? o.courierId : null,
      ]);
    }
    await run(c, `UPDATE orders SET receipt_id=?, tip=?, tip_by=?, tip_percent=IF(?='client',tip_percent,NULL), updated_at=UTC_TIMESTAMP(3) WHERE id=?`,
      [receiptId, tip, o.tipBy === 'client' ? 'client' : tip > 0 ? 'cashier' : 'none', o.tipBy, id]);
    return oneOrder(c, id);
  });
}

export async function voidReceipt(actor: Actor, id: string, reason: string) {
  if (reason.trim().length < 3) fail('Escribe el motivo de la anulación');
  return tx(async (c) => {
    const o = await oneOrder(c, id, true);
    const r = activeReceipt(o);
    if (!r) fail('Este pedido no tiene un comprobante vigente');
    if (r!.payments.some((p) => p.settled)) fail('Ese efectivo ya se liquidó al domiciliario; no se puede anular');
    await run(c, 'UPDATE receipts SET voided_at=UTC_TIMESTAMP(3), voided_by=?, void_reason=? WHERE id=?', [actor.id, reason.trim().slice(0, 160), r!.id]);
    await run(c, 'UPDATE orders SET receipt_id=NULL, updated_at=UTC_TIMESTAMP(3) WHERE id=?', [id]);
    return { order: await oneOrder(c, id), voided: r! };
  });
}

export async function cancelOrder(id: string, reason: string) {
  return tx(async (c) => {
    const o = await oneOrder(c, id, true);
    if (activeReceipt(o)) fail('El pedido ya tiene comprobante: primero anúlalo (Administrador)');
    if (o.tabId) {
      const [paid] = await q<{ n: number }>(c, 'SELECT COUNT(*) AS n FROM receipts WHERE tab_id=? AND voided_at IS NULL', [o.tabId]);
      if (Number(paid?.n ?? 0) > 0) fail('La cuenta de esta mesa ya tiene pagos: anúlalos antes de cancelar una ronda (Administrador)');
    }
    await run(c, "UPDATE orders SET status='cancelled', cancel_reason=?, updated_at=UTC_TIMESTAMP(3) WHERE id=?", [reason.trim().slice(0, 160) || 'Cancelado en caja', id]);
    return oneOrder(c, id);
  });
}

export async function assignCourier(id: string, courierId: string) {
  return tx(async (c) => {
    const modules = await getModules(c);
    if (!modules.domicilios) fail('El módulo de Domicilios no está activo');
    const [courier] = await q<{ id: string }>(c, "SELECT a.id FROM accounts a JOIN user_roles r ON r.user_id=a.id WHERE a.id=? AND r.role='domiciliario'", [courierId]);
    if (!courier) fail('Elige un domiciliario');
    const o = await oneOrder(c, id, true);
    if (o.delivery !== 'domicilio') fail('Solo los domicilios se asignan a un domiciliario');
    if (o.status === 'cancelled') fail('El pedido está cancelado');
    if (o.deliveredAt) fail('El pedido ya fue entregado');
    const r = activeReceipt(o);
    if (r?.payments.some((p) => p.settled)) fail('Ese efectivo ya se liquidó');
    await run(c, 'UPDATE orders SET courier_id=?, dispatched_at=COALESCE(dispatched_at,UTC_TIMESTAMP(3)), updated_at=UTC_TIMESTAMP(3) WHERE id=?', [courierId, id]);
    if (r) await run(c, 'UPDATE receipt_payments SET courier_id=? WHERE receipt_id=? AND by_courier=1', [courierId, r.id]);
    return oneOrder(c, id);
  });
}

export async function markDelivered(actor: Actor, id: string, payments: PaymentInput[] | null) {
  return tx(async (c) => {
    const o = await oneOrder(c, id, true);
    if (o.status === 'cancelled') fail('El pedido está cancelado');
    if (canDeliver(actor.role)) {
      if (o.courierId !== actor.id) fail('Este domicilio no está asignado a ti');
    } else if (!canUseCaja(actor.role)) fail('No tienes permiso para esta acción');
    const r = activeReceipt(o);
    // The rider can record that the customer paid differently (same total).
    if (payments && r) {
      if (r.payments.some((p) => p.settled)) fail('Ese efectivo ya se liquidó');
      const err = paymentError(r.total, payments);
      if (err) fail(err);
      await run(c, 'DELETE FROM receipt_payments WHERE receipt_id=?', [r.id]);
      for (const p of payments) {
        const byCourier = p.method === 'efectivo';
        await run(c, 'INSERT INTO receipt_payments(id,receipt_id,method,amount,reference,cash_received,by_courier,courier_id) VALUES (?,?,?,?,?,?,?,?)', [
          randomUUID(), r.id, p.method, p.amount, (p.reference ?? '').slice(0, 40), null, byCourier ? 1 : 0, byCourier ? o.courierId : null,
        ]);
      }
    }
    await run(c, 'UPDATE orders SET delivered_at=COALESCE(delivered_at,UTC_TIMESTAMP(3)), updated_at=UTC_TIMESTAMP(3) WHERE id=?', [id]);
    return oneOrder(c, id);
  });
}

export async function courierMine(actor: Actor) {
  const db = database();
  const orders = await loadOrders(db, `o.courier_id=? AND o.status<>'cancelled' AND (o.delivered_at IS NULL OR o.delivered_at >= UTC_TIMESTAMP() - INTERVAL 18 HOUR)`, [actor.id]);
  const [p] = await q<{ s: number | null }>(db, `SELECT SUM(p.amount) AS s FROM receipt_payments p JOIN receipts r ON r.id=p.receipt_id JOIN orders o ON o.receipt_id=r.id
    WHERE p.courier_id=? AND p.by_courier=1 AND p.method='efectivo' AND p.settlement_id IS NULL AND r.voided_at IS NULL AND o.delivered_at IS NOT NULL`, [actor.id]);
  return { now: new Date().toISOString(), orders, pendingCash: Number(p?.s ?? 0) };
}

export async function settle(actor: Actor, courierId: string) {
  return tx(async (c) => {
    const session = await openSession(c);
    if (!session) fail('Abre la caja antes de liquidar');
    const pays = await q<{ id: string; amount: number }>(c, `SELECT p.id,p.amount FROM receipt_payments p JOIN receipts r ON r.id=p.receipt_id JOIN orders o ON o.receipt_id=r.id
      WHERE p.courier_id=? AND p.by_courier=1 AND p.method='efectivo' AND p.settlement_id IS NULL AND r.voided_at IS NULL AND o.delivered_at IS NOT NULL FOR UPDATE`, [courierId]);
    const amount = pays.reduce((s, p) => s + Number(p.amount), 0);
    if (!amount) fail('Ese domiciliario no tiene efectivo pendiente');
    const sid = randomUUID();
    await run(c, 'INSERT INTO courier_settlements(id,courier_id,session_id,amount,created_by,created_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP(3))', [sid, courierId, session!.id, amount, actor.id]);
    for (const p of pays) await run(c, 'UPDATE receipt_payments SET settlement_id=? WHERE id=?', [sid, p.id]);
    const [name] = await q<{ email: string }>(c, 'SELECT email FROM accounts WHERE id=?', [courierId]);
    return { amount, deliveries: pays.length, courier: shortName(name?.email), at: new Date().toISOString() };
  });
}

export async function startSession(actor: Actor, openingCash: number) {
  if (!Number.isInteger(openingCash) || openingCash < 0 || openingCash > 50_000_000) fail('Escribe la base de caja');
  return tx(async (c) => {
    await q(c, 'SELECT id FROM app_lock WHERE id=1 FOR UPDATE');
    if (await openSession(c)) fail('Ya hay una caja abierta');
    await run(c, 'INSERT INTO cash_sessions(id,opened_by,opened_at,opening_cash) VALUES (?,?,UTC_TIMESTAMP(3),?)', [randomUUID(), actor.id, openingCash]);
    return openSession(c);
  });
}

export async function closeSession(actor: Actor, counted: number, notes: string) {
  if (!Number.isInteger(counted) || counted < 0) fail('Escribe el efectivo contado');
  return tx(async (c) => {
    const s = await openSession(c);
    if (!s) fail('No hay una caja abierta');
    const summary = await sessionSummary(c, s!.id, s!.openingCash);
    await run(c, 'UPDATE cash_sessions SET closed_at=UTC_TIMESTAMP(3), closed_by=?, expected_cash=?, counted_cash=?, notes=? WHERE id=?', [actor.id, summary.expectedCash, counted, notes.trim().slice(0, 200), s!.id]);
    return { session: { ...s!, closedAt: new Date().toISOString(), closedBy: shortName(actor.email) }, summary, counted, difference: counted - summary.expectedCash };
  });
}

export const roles = { canUseCaja, canUseKitchen, canDeliver, canVoid, canEditMenu, canWait };
export const isPosError = (e: unknown): e is PosError => e instanceof PosError;
