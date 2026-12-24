import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { access } from "@/lib/access.functions";
import { checkoutSchema, lineSchema } from "@/lib/order";
import { canSeeAllPeriods, canSeeDashboard, type TeamRole } from "@/lib/team-rules";
import type { DashboardOrder, DashboardOrderItem, Delivery, OrderStatus } from "@/lib/dashboard";

const submissionSchema = z.object({
  clientToken: z.string().uuid(),
  checkout: checkoutSchema,
  lines: z.array(lineSchema).min(1).max(50),
  /** The customer ticked the personal data authorization (required while the legal pages are on). */
  consent: z.literal(true).optional(),
  /** Voluntary tip chosen in the cart (only when the Caja module is on). */
  tip: z.object({ percent: z.number().int().min(1).max(30).nullable(), amount: z.number().int().nonnegative().max(10_000_000) }).optional(),
});

/** Validates live prices and saves the order before the browser opens WhatsApp. */
export const submitOrder = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => submissionSchema.parse(d))
  .handler(async ({ data }) => {
    const { database, rows } = await import("@/lib/db.server");
    const { randomUUID } = await import("node:crypto");
    const { validateLines, insertLines } = await import("@/lib/order-lines.server");
    const db = database();
    try {
      const { readService } = await import("@/lib/site.server");
      const { panelLocked, publicState } = await import("@/lib/service");
      const service = await readService(db);
      if (publicState(service) !== "open") return { ok: false as const, error: "La página no está recibiendo pedidos en este momento." };
      const existing = await rows<{ id: string; code: string | null; tip: number }>(db, "SELECT id,code,tip FROM orders WHERE client_token=?", [data.clientToken]);
      if (existing.length) return { ok: true as const, duplicate: true, code: existing[0]!.code ?? "", tip: Number(existing[0]!.tip ?? 0) };

      const { readLegal } = await import("@/lib/legal.server");
      const legal = await readLegal(db);
      if (legal.on && !data.consent) return { ok: false as const, error: "Falta autorizar el tratamiento de tus datos. Recarga la página e inténtalo de nuevo." };

      const checked = await validateLines(db, data.lines);
      if (!checked.ok) return { ok: false as const, error: checked.error };
      const { lines: normalized, total } = checked;

      const c = data.checkout;
      const { getModules, getPos, nextOrderCode } = await import("@/lib/pos.server");
      const { tipFor, validTip } = await import("@/lib/pos");
      const [modules, posSettings] = await Promise.all([getModules(db), getPos(db)]);
      let tip = 0, tipPercent: number | null = null;
      if (modules.caja && !panelLocked(service) && data.tip && data.tip.amount > 0) {
        tipPercent = data.tip.percent;
        if (tipPercent != null ? !posSettings.tipOptions.includes(tipPercent) || data.tip.amount !== tipFor(total, tipPercent) : !validTip(total, data.tip.amount)) {
          return { ok: false as const, error: "La propina cambió. Revísala e inténtalo de nuevo." };
        }
        tip = data.tip.amount;
      }
      const orderId = randomUUID();
      const conn = await db.getConnection();
      let savedCode = "";
      try {
        await conn.beginTransaction();
        const code = await nextOrderCode(conn);
        await conn.execute(`INSERT INTO orders
          (id,client_token,code,customer_name,customer_phone,delivery,table_number,address,payment,cash_with,notes,status,total,tip,tip_percent,tip_by,privacy_version,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,'pending',?,?,?,?,?,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`, [
          orderId, data.clientToken, code, c.name, c.phone, c.delivery,
          c.delivery === "mesa" ? c.table : "", c.delivery === "domicilio" ? c.address : "",
          c.payment, c.payment === "Efectivo" ? c.cashWith : "", c.notes, total, tip, tip ? tipPercent : null, tip ? "client" : "none", data.consent ? legal.since : null,
        ]);
        savedCode = code;
        await insertLines(conn, orderId, normalized, randomUUID);
        await conn.commit();
        return { ok: true as const, duplicate: false, total, code: savedCode, tip };
      } catch (error) {
        await conn.rollback();
        if (error && typeof error === "object" && "code" in error && error.code === "ER_DUP_ENTRY") {
          const again = await rows<{ code: string | null; tip: number }>(db, "SELECT code,tip FROM orders WHERE client_token=?", [data.clientToken]);
          if (again.length) return { ok: true as const, duplicate: true, code: again[0]!.code ?? "", tip: Number(again[0]!.tip ?? 0) };
          throw error;
        }
        throw error;
      } finally {
        conn.release();
      }
    } catch (error) {
      console.error("No se pudo registrar el pedido", error instanceof Error ? error.name : "Error");
      return { ok: false as const, error: "No pudimos registrar el pedido. Inténtalo de nuevo." };
    }
  });

const rangeSchema = z.object({ from: z.string().datetime(), to: z.string().datetime() }).refine((d) => {
  const from = Date.parse(d.from), to = Date.parse(d.to);
  return to > from && to - from <= 367 * 24 * 60 * 60 * 1000;
}, "El rango máximo es de un año");

async function requireDashboardRole(): Promise<TeamRole> {
  const me = await access({ data: { action: "me" } });
  const role = "role" in me ? me.role : null;
  if (!role || !canSeeDashboard(role)) throw new Error("Sin permiso");
  return role;
}

const sqlDate = (iso: string) => new Date(iso).toISOString().slice(0, 23).replace("T", " ");
const isoDate = (value: string | Date | null): string | null => {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`).toISOString();
};
const jsonValue = (value: unknown): unknown => {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return null; }
};
function stringList(value: unknown): string[] {
  const parsed = jsonValue(value);
  return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string").slice(0, 20) : [];
}
function addonList(value: unknown): { id: string; name: string; price: number }[] {
  const parsed = jsonValue(value);
  if (!Array.isArray(parsed)) return [];
  return parsed.flatMap((x) => {
    if (!x || typeof x !== "object" || Array.isArray(x)) return [];
    const row = x as Record<string, unknown>;
    return typeof row["id"] === "string" && typeof row["name"] === "string" && typeof row["price"] === "number"
      ? [{ id: row["id"].slice(0, 60), name: row["name"].slice(0, 100), price: row["price"] }] : [];
  });
}

type OrderRow = {
  id: string; customer_name: string; customer_phone: string; delivery: Delivery;
  table_number: string; address: string; payment: DashboardOrder["payment"]; cash_with: string;
  notes: string; status: OrderStatus; total: number; created_at: string | Date; confirmed_at: string | Date | null; is_demo?: number | boolean;
};
type ItemRow = {
  id: string; order_id: string; item_id: string; category_id: string; name: string;
  unit_base_price: number; unit_cost: number | null; quantity: number; unit_addons_total: number;
  line_total: number; addons: unknown; sauces: unknown; fries_sauces: unknown; note: string;
};

/** Staff-only feed. Customer details are never returned by the public menu function. */
export const getDashboardOrders = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => rangeSchema.parse(d))
  .handler(async ({ data }) => {
    const role = await requireDashboardRole();
    // Cashiers only get today (Bogotá); the range is clamped on the server, not just hidden in the panel.
    if (!canSeeAllPeriods(role)) {
      const { periodRange } = await import("@/lib/dashboard");
      const t = periodRange("today");
      if (Date.parse(data.from) < Date.parse(t.from) || Date.parse(data.to) > Date.parse(t.to)) throw new Error("Sin permiso");
    }
    const { database, rows } = await import("@/lib/db.server");
    const db = database();
    try {
      // With the Caja module, an order counts only once the till confirmed it arrived by WhatsApp.
      const { getModules } = await import("@/lib/pos.server");
      const onlySent = (await getModules(db).catch(() => ({ caja: false }))).caja ? " AND (code IS NULL OR wa_received_at IS NOT NULL)" : "";
      const orderRows = await rows<OrderRow>(db, `SELECT id,customer_name,customer_phone,delivery,table_number,address,IF(source='mesero','Mesa (cobro en caja)',payment) AS payment,cash_with,notes,status,total,created_at,confirmed_at,is_demo
        FROM orders WHERE created_at>=? AND created_at<?${onlySent} ORDER BY created_at DESC LIMIT 1000`, [sqlDate(data.from), sqlDate(data.to)]);
      const itemRows = orderRows.length ? await rows<ItemRow>(db, `SELECT i.id,i.order_id,i.item_id,i.category_id,i.name,i.unit_base_price,i.unit_cost,i.quantity,i.unit_addons_total,i.line_total,i.addons,i.sauces,i.fries_sauces,i.note
        FROM order_items i JOIN (
          SELECT id FROM orders WHERE created_at>=? AND created_at<?${onlySent} ORDER BY created_at DESC LIMIT 1000
        ) selected ON selected.id=i.order_id`, [sqlDate(data.from), sqlDate(data.to)]) : [];
      const byOrder = new Map<string, ItemRow[]>();
      for (const item of itemRows) byOrder.set(item.order_id, [...(byOrder.get(item.order_id) ?? []), item]);
      const orders: DashboardOrder[] = orderRows.map((o) => ({
        id: o.id,
        customerName: o.customer_name,
        customerPhone: o.customer_phone,
        delivery: o.delivery,
        tableNumber: o.table_number,
        address: o.address,
        payment: o.payment,
        cashWith: o.cash_with,
        notes: o.notes,
        status: o.status,
        total: Number(o.total),
        createdAt: isoDate(o.created_at)!,
        confirmedAt: isoDate(o.confirmed_at),
        demo: !!o.is_demo,
        items: (byOrder.get(o.id) ?? []).map((i): DashboardOrderItem => ({
          id: i.id, itemId: i.item_id, categoryId: i.category_id, name: i.name,
          unitBasePrice: Number(i.unit_base_price), unitCost: i.unit_cost === null ? null : Number(i.unit_cost),
          quantity: Number(i.quantity), unitAddonsTotal: Number(i.unit_addons_total), lineTotal: Number(i.line_total),
          addons: addonList(i.addons), sauces: stringList(i.sauces), friesSauces: stringList(i.fries_sauces), note: i.note,
        })),
      }));
      return { orders, truncated: orders.length === 1000 };
    } catch {
      throw new Error("No se pudieron cargar los pedidos");
    }
  });

export const setOrderStatus = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), status: z.enum(["pending", "confirmed", "cancelled"]) }).parse(d))
  .handler(async ({ data }) => {
    await requireDashboardRole();
    const { database, rows } = await import("@/lib/db.server");
    const db = database();
    await db.execute("UPDATE orders SET status=?,confirmed_at=IF(?='confirmed',UTC_TIMESTAMP(3),NULL),updated_at=UTC_TIMESTAMP(3) WHERE id=?", [data.status, data.status, data.id]);
    const updated = await rows<{ id: string }>(db, "SELECT id FROM orders WHERE id=?", [data.id]);
    if (!updated.length) throw new Error("No se pudo actualizar el pedido");
    return { ok: true };
  });
