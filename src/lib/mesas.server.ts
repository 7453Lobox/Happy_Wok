/**
 * Mesero (Fase 2): table accounts, rounds sent to the kitchen and the bill charged at the till (whole or split).
 * Every action checks the module; the role is checked in pos.functions.
 */
import { randomUUID } from 'node:crypto';
import type { Pool, PoolConnection } from 'mysql2/promise';
import { database } from './db.server';
import { insertLines, validateLines, type LineInput } from './order-lines.server';
import {
  activeReceipt, fail, getModules, getPos, iso, loadOrders, nextCounter, oneOrder, openSession, q, run, shortName, tx,
  type Actor, type PosOrder, type PosPayment, type PosReceipt,
} from './pos.server';
import { orderCode, paymentError, validTip, type PaymentInput, type PayMethod, type PosSettings } from './pos';
import {
  isTable, nextRound, paidUnits, selectionError, selectionSubtotal, tabRemaining, tabSubtotal, zoneOf,
  type PartItem, type TabItem, type TabStatus,
} from './mesas';

type Conn = Pool | PoolConnection;
export type TabReceipt = PosReceipt & { items: PartItem[] | null };
export type PosTab = {
  id: string; table: string; zone: string; status: TabStatus; openedAt: string; billAt: string | null; closedAt: string | null;
  waiterId: string | null; waiter: string; guests: number | null;
  rounds: PosOrder[]; subtotal: number; paid: number; remaining: number; receipts: TabReceipt[];
  /** Tips the customers chose in web orders that were added to this table (a suggestion for the till). */
  clientTip: number;
};

const canonical = (n: string) => String(Number(n.trim()));
const parseItems = (v: unknown): PartItem[] | null => {
  if (v == null || v === '') return null;
  try {
    const p = JSON.parse(String(v)) as unknown;
    return Array.isArray(p) ? p.filter((x): x is PartItem => !!x && typeof x === 'object' && typeof (x as PartItem).id === 'string' && Number.isInteger((x as PartItem).qty)) : null;
  } catch { return null; }
};

async function needMesero(conn: Conn) {
  const m = await getModules(conn);
  if (!m.mesero || !m.caja) fail('El módulo de Mesero no está activo');
}

/** Table accounts with their rounds, parts charged and what is left to pay. */
export async function loadTabs(conn: Conn, where: string, values: (string | number)[] = [], pos?: PosSettings): Promise<PosTab[]> {
  const tabRows = await q<Record<string, unknown>>(conn, `SELECT t.*,a.email AS waiter_email FROM table_tabs t LEFT JOIN accounts a ON a.id=t.waiter_id WHERE ${where} ORDER BY t.opened_at`, values);
  if (!tabRows.length) return [];
  const ids = tabRows.map((t) => String(t['id']));
  const marks = ids.map(() => '?').join(',');
  const rounds = (await loadOrders(conn, `o.tab_id IN (${marks})`, ids, 500)).sort((a, b) => (a.round ?? 0) - (b.round ?? 0));
  const recRows = await q<Record<string, unknown>>(conn, `SELECT r.*,a.email AS cashier_email FROM receipts r LEFT JOIN accounts a ON a.id=r.cashier_id WHERE r.tab_id IN (${marks}) ORDER BY r.created_at`, ids);
  const recIds = recRows.map((r) => String(r['id']));
  const pays = recIds.length ? await q<Record<string, unknown>>(conn, `SELECT * FROM receipt_payments WHERE receipt_id IN (${recIds.map(() => '?').join(',')})`, recIds) : [];
  const zones = (pos ?? await getPos(conn)).tableZones;
  return tabRows.map((t) => {
    const id = String(t['id']);
    const mine = rounds.filter((r) => r.tabId === id);
    const receipts: TabReceipt[] = recRows.filter((r) => String(r['tab_id']) === id).map((r) => ({
      id: String(r['id']), prefix: String(r['prefix']), number: Number(r['number']), subtotal: Number(r['subtotal']), tip: Number(r['tip']), total: Number(r['total']),
      createdAt: iso(r['created_at'] as string)!, cashier: shortName(r['cashier_email'] as string), voided: !!r['voided_at'],
      payments: pays.filter((p) => String(p['receipt_id']) === String(r['id'])).map((p): PosPayment => ({
        id: String(p['id']), method: p['method'] as PayMethod, amount: Number(p['amount']), reference: String(p['reference'] ?? ''),
        cashReceived: p['cash_received'] == null ? null : Number(p['cash_received']), byCourier: !!p['by_courier'], settled: !!p['settlement_id'],
      })),
      items: parseItems(r['items_json']),
    }));
    const subtotal = tabSubtotal(mine);
    const remaining = tabRemaining(subtotal, receipts);
    const table = String(t['table_number']);
    return {
      id, table, zone: zoneOf(zones, table), status: t['status'] as TabStatus,
      openedAt: iso(t['opened_at'] as string)!, billAt: iso(t['bill_at'] as string), closedAt: iso(t['closed_at'] as string),
      waiterId: (t['waiter_id'] as string | null) ?? null, waiter: shortName(t['waiter_email'] as string), guests: t['guests'] == null ? null : Number(t['guests']),
      rounds: mine, subtotal, paid: subtotal - remaining, remaining, receipts,
      clientTip: mine.filter((r) => r.status !== 'cancelled' && r.tipBy === 'client').reduce((s, r) => s + r.tip, 0),
    };
  });
}
async function oneTab(conn: Conn, id: string, lock = false): Promise<PosTab> {
  if (lock) await q(conn, 'SELECT id FROM table_tabs WHERE id=? FOR UPDATE', [id]);
  const [t] = await loadTabs(conn, 't.id=?', [id]);
  if (!t) fail('No se encontró la cuenta de la mesa');
  return t!;
}
const isOpen = (t: PosTab) => t.status === 'open' || t.status === 'bill';

/** Open tables plus the ones closed in the last hours (to reprint or void their parts). */
export const activeTabs = (conn: Conn, pos?: PosSettings) =>
  loadTabs(conn, `t.status IN ('open','bill') OR (t.status='closed' AND t.closed_at >= UTC_TIMESTAMP() - INTERVAL 18 HOUR)`, [], pos);

/** The waiter's map: zones and open tables. */
export async function board() {
  const db = database();
  await needMesero(db);
  const [pos, modules] = await Promise.all([getPos(db), getModules(db)]);
  const tabs = await loadTabs(db, `t.status IN ('open','bill')`, [], pos);
  return { now: new Date().toISOString(), zones: pos.tableZones, tabs, screen: modules.cocina && pos.kitchenScreen };
}

export async function openTab(actor: Actor, table: string, guests: number | null) {
  const db = database();
  await needMesero(db);
  const pos = await getPos(db);
  const n = canonical(table);
  if (!isTable(pos.tableZones, n)) fail('Esa mesa no está en el mapa. Revísalo en Ajustes de caja.');
  const id = randomUUID();
  try {
    await run(db, 'INSERT INTO table_tabs(id,table_number,open_key,waiter_id,guests,status,opened_at) VALUES (?,?,?,?,?,\'open\',UTC_TIMESTAMP(3))', [id, n, n, actor.id, guests]);
  } catch (e) {
    if (e && typeof e === 'object' && 'code' in e && e.code === 'ER_DUP_ENTRY') fail(`La mesa ${n} ya tiene una cuenta abierta`);
    throw e;
  }
  return oneTab(db, id);
}

/** A round goes straight to the kitchen: it is confirmed (no WhatsApp) and gets its own #HW code. */
export async function sendRound(actor: Actor, tabId: string, token: string, lines: LineInput[], notes: string) {
  const db = database();
  await needMesero(db);
  const checked = await validateLines(db, lines);
  if (!checked.ok) fail(checked.error.replace('Quítalo del carrito para continuar.', 'Quítalo de la ronda.').replace('revisa tu carrito', 'revisa la ronda'));
  const ok = checked as Extract<typeof checked, { ok: true }>;
  return tx(async (c) => {
    const tab = await oneTab(c, tabId, true);
    if (!isOpen(tab)) fail('Esta mesa ya se cerró. Ábrela de nuevo.');
    const [dup] = await q<{ id: string }>(c, 'SELECT id FROM orders WHERE client_token=?', [token]);
    if (dup) return oneTab(c, tabId); // the same round sent twice (double tap or retry)
    const orderId = randomUUID();
    const code = orderCode(await nextCounter(c, 'order'));
    await run(c, `INSERT INTO orders
      (id,client_token,code,customer_name,customer_phone,delivery,table_number,address,payment,cash_with,notes,status,total,tip,tip_by,
       created_at,updated_at,confirmed_at,wa_received_at,kitchen,kitchen_sent_at,tab_id,round_no,source,waiter_id)
      VALUES (?,?,?,?,'','mesa',?,'','Efectivo','',?,'confirmed',?,0,'none',
       UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),'pending',UTC_TIMESTAMP(3),?,?,'mesero',?)`, [
      orderId, token, code, `Mesa ${tab.table}`, tab.table, notes.trim().slice(0, 200), ok.total, tabId, nextRound(tab.rounds), actor.id,
    ]);
    await insertLines(c, orderId, ok.lines, randomUUID);
    if (tab.status === 'bill') await run(c, "UPDATE table_tabs SET status='open', bill_at=NULL WHERE id=?", [tabId]);
    return oneTab(c, tabId);
  });
}

export async function requestBill(tabId: string) {
  return tx(async (c) => {
    await needMesero(c);
    const tab = await oneTab(c, tabId, true);
    if (!isOpen(tab)) fail('Esta mesa ya se cerró');
    if (!tab.subtotal) fail('La mesa todavía no tiene platos');
    await run(c, "UPDATE table_tabs SET status='bill', bill_at=COALESCE(bill_at,UTC_TIMESTAMP(3)) WHERE id=?", [tabId]);
    return oneTab(c, tabId);
  });
}

/** The waiter took a finished round to the table: the "plato listo" alert goes away. */
export async function served(orderId: string) {
  return tx(async (c) => {
    await needMesero(c);
    const o = await oneOrder(c, orderId, true);
    if (!o.tabId) fail('Ese pedido no es de una mesa');
    await run(c, 'UPDATE orders SET served_at=COALESCE(served_at,UTC_TIMESTAMP(3)), updated_at=UTC_TIMESTAMP(3) WHERE id=?', [orderId]);
    return oneTab(c, o.tabId!);
  });
}

/** Moves the account to a free table, or joins it with the account already open there. */
export async function moveTab(tabId: string, table: string) {
  const db = database();
  await needMesero(db);
  const pos = await getPos(db);
  const n = canonical(table);
  if (!isTable(pos.tableZones, n)) fail('Esa mesa no está en el mapa');
  return tx(async (c) => {
    const tab = await oneTab(c, tabId, true);
    if (!isOpen(tab)) fail('Esta mesa ya se cerró');
    if (tab.table === n) fail('La cuenta ya está en esa mesa');
    const [other] = await q<{ id: string }>(c, 'SELECT id FROM table_tabs WHERE open_key=? FOR UPDATE', [n]);
    if (!other) {
      await run(c, 'UPDATE table_tabs SET table_number=?, open_key=? WHERE id=?', [n, n, tabId]);
      await run(c, "UPDATE orders SET table_number=?, customer_name=?, updated_at=UTC_TIMESTAMP(3) WHERE tab_id=?", [n, `Mesa ${n}`, tabId]);
      return { tab: await oneTab(c, tabId), merged: false };
    }
    const target = await oneTab(c, other.id, true);
    if (tab.receipts.some((r) => !r.voided) || target.receipts.some((r) => !r.voided)) fail('Una de las dos cuentas ya tiene pagos: no se pueden unir');
    let round = nextRound(target.rounds);
    for (const r of tab.rounds) {
      await run(c, 'UPDATE orders SET tab_id=?, round_no=?, table_number=?, customer_name=?, updated_at=UTC_TIMESTAMP(3) WHERE id=?', [target.id, round++, n, `Mesa ${n}`, r.id]);
    }
    await run(c, "UPDATE table_tabs SET status='merged', open_key=NULL, closed_at=UTC_TIMESTAMP(3) WHERE id=?", [tabId]);
    if (target.status === 'bill' && tab.rounds.some((r) => r.status !== 'cancelled')) await run(c, "UPDATE table_tabs SET status='open', bill_at=NULL WHERE id=?", [target.id]);
    return { tab: await oneTab(c, target.id), merged: true };
  });
}

/** Frees a table opened by mistake (no dishes, or every round cancelled). */
export async function releaseTab(tabId: string) {
  return tx(async (c) => {
    await needMesero(c);
    const tab = await oneTab(c, tabId, true);
    if (!isOpen(tab)) fail('Esta mesa ya se cerró');
    if (tab.subtotal > 0 || tab.receipts.some((r) => !r.voided)) fail('La mesa tiene platos o pagos: cóbrala en caja o cancela sus rondas');
    await run(c, "UPDATE table_tabs SET status='cancelled', open_key=NULL, closed_at=UTC_TIMESTAMP(3) WHERE id=?", [tabId]);
    return { ok: true as const };
  });
}

/** Caja: a web order for a table (QR + WhatsApp) joins the account already open at that table. */
export async function attachToTab(orderId: string) {
  return tx(async (c) => {
    await needMesero(c);
    const o = await oneOrder(c, orderId, true);
    if (o.delivery !== 'mesa' || !o.table) fail('Solo los pedidos para mesa se suman a una cuenta');
    if (o.status === 'cancelled') fail('El pedido está cancelado');
    if (!o.receivedAt) fail('Primero confirma que el pedido llegó por WhatsApp');
    if (o.tabId) fail('El pedido ya está en una cuenta de mesa');
    if (activeReceipt(o)) fail('El pedido ya tiene comprobante');
    const [t] = await q<{ id: string }>(c, 'SELECT id FROM table_tabs WHERE open_key=? FOR UPDATE', [canonical(o.table)]);
    if (!t) fail(`La mesa ${o.table} no tiene una cuenta abierta`);
    const tab = await oneTab(c, t!.id);
    await run(c, 'UPDATE orders SET tab_id=?, round_no=?, table_number=?, updated_at=UTC_TIMESTAMP(3) WHERE id=?', [tab.id, nextRound(tab.rounds), tab.table, orderId]);
    if (tab.status === 'bill') await run(c, "UPDATE table_tabs SET status='open', bill_at=NULL WHERE id=?", [tab.id]);
    return oneTab(c, tab.id);
  });
}

/** One caja computer claims a waiter's round to print its comanda, so it never prints twice. */
export async function claimComanda(orderId: string): Promise<PosOrder | null> {
  const r = await run(database(), 'UPDATE orders SET comanda_printed_at=UTC_TIMESTAMP(3) WHERE id=? AND tab_id IS NOT NULL AND comanda_printed_at IS NULL AND status<>\'cancelled\'', [orderId]);
  return r.affectedRows === 1 ? oneOrder(database(), orderId) : null;
}

/**
 * Charges the whole bill or one part of it: a number of dishes (split by dishes) or an amount (equal parts).
 * When nothing is left to pay, the table is closed and freed.
 */
export async function chargeTab(actor: Actor, tabId: string, part: { items?: PartItem[] | undefined; amount?: number | undefined }, tipIn: number, payments: PaymentInput[]) {
  return tx(async (c) => {
    await needMesero(c);
    const pos = await getPos(c);
    const session = await openSession(c);
    if (!session) fail('Abre la caja antes de cobrar');
    const tab = await oneTab(c, tabId, true);
    if (!isOpen(tab)) fail('Esta cuenta ya está cerrada');
    if (!tab.remaining) fail('Esta mesa no tiene saldo por cobrar');
    let subtotal: number;
    let items: PartItem[] | null = null;
    if (part.items?.length) {
      const all: TabItem[] = tab.rounds.filter((r) => r.status !== 'cancelled').flatMap((r) => r.items.map((i) => ({ id: i.id, name: i.name, qty: i.qty, unit: i.unit })));
      const err = selectionError(all, paidUnits(tab.receipts), part.items);
      if (err) fail(err);
      items = part.items;
      subtotal = selectionSubtotal(all, part.items);
    } else subtotal = part.amount ?? tab.remaining;
    if (!Number.isInteger(subtotal) || subtotal <= 0) fail('El valor a cobrar no es válido');
    if (subtotal > tab.remaining) fail(`El saldo de la mesa es ${tab.remaining.toLocaleString('es-CO')}`);
    const tip = Math.max(0, Math.round(tipIn));
    if (!validTip(subtotal, tip)) fail('La propina no es válida');
    const total = subtotal + tip;
    const error = paymentError(total, payments);
    if (error) fail(error);
    if (payments.some((p) => p.byCourier)) fail('En mesa no hay pagos contra entrega');
    const number = await nextCounter(c, 'receipt');
    const receiptId = randomUUID();
    await run(c, `INSERT INTO receipts(id,prefix,number,order_id,session_id,subtotal,tip,total,cashier_id,created_at,tab_id,items_json) VALUES (?,?,?,NULL,?,?,?,?,?,UTC_TIMESTAMP(3),?,?)`,
      [receiptId, pos.prefix.slice(0, 10), number, session!.id, subtotal, tip, total, actor.id, tabId, items ? JSON.stringify(items) : null]);
    for (const p of payments) {
      await run(c, 'INSERT INTO receipt_payments(id,receipt_id,method,amount,reference,cash_received,by_courier,courier_id) VALUES (?,?,?,?,?,?,0,NULL)', [
        randomUUID(), receiptId, p.method, p.amount, (p.reference ?? '').slice(0, 40), p.method === 'efectivo' ? p.cashReceived ?? null : null,
      ]);
    }
    if (subtotal === tab.remaining) {
      await run(c, "UPDATE table_tabs SET status='closed', open_key=NULL, closed_at=UTC_TIMESTAMP(3) WHERE id=?", [tabId]);
      // Each round counts as delivered once the table is paid.
      await run(c, "UPDATE orders SET delivered_at=COALESCE(delivered_at,UTC_TIMESTAMP(3)), updated_at=UTC_TIMESTAMP(3) WHERE tab_id=? AND status<>'cancelled'", [tabId]);
    }
    const updated = await oneTab(c, tabId);
    return { tab: updated, receipt: updated.receipts.find((r) => r.id === receiptId)! };
  });
}

/** Voids one part of a table bill. A closed table opens again (on its table if it is still free). */
export async function voidTabReceipt(actor: Actor, receiptId: string, reason: string) {
  if (reason.trim().length < 3) fail('Escribe el motivo de la anulación');
  return tx(async (c) => {
    const [r] = await q<{ tab_id: string | null; voided_at: unknown }>(c, 'SELECT tab_id,voided_at FROM receipts WHERE id=? FOR UPDATE', [receiptId]);
    if (!r?.tab_id) fail('Ese comprobante no es de una mesa');
    if (r!.voided_at) fail('Ese comprobante ya está anulado');
    const tab = await oneTab(c, r!.tab_id!, true);
    await run(c, 'UPDATE receipts SET voided_at=UTC_TIMESTAMP(3), voided_by=?, void_reason=? WHERE id=?', [actor.id, reason.trim().slice(0, 160), receiptId]);
    if (tab.status === 'closed') {
      const [busy] = await q<{ id: string }>(c, 'SELECT id FROM table_tabs WHERE open_key=? FOR UPDATE', [tab.table]);
      await run(c, "UPDATE table_tabs SET status='bill', open_key=?, closed_at=NULL WHERE id=?", [busy ? null : tab.table, tab.id]);
      await run(c, 'UPDATE orders SET delivered_at=NULL, updated_at=UTC_TIMESTAMP(3) WHERE tab_id=?', [tab.id]);
    }
    return oneTab(c, tab.id);
  });
}
