import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { access } from "@/lib/access.functions";
import { COMBOS, MENU, PROTEIN_OPTIONS, RICE_OPTIONS, SIDE_OPTIONS, priceFor, sideLabel } from "@/data/menu";
import { checkoutSchema, lineKey, lineName } from "@/lib/order";
import { publicMenu, type MenuRow, type Stock } from "@/lib/menu-merge";
import { canSeeDashboard, type TeamRole } from "@/lib/team-rules";
import type { DashboardOrder, DashboardOrderItem, Delivery, OrderStatus } from "@/lib/dashboard";

const submissionSchema = z.object({
  clientToken: z.string().uuid(),
  checkout: checkoutSchema,
  lines: z.array(z.object({
    itemId: z.string().trim().min(1).max(100),
    name: z.string().max(80),
    size: z.enum(["", "Medio", "Grande"]).optional().default(""),
    basePrice: z.number().int().nonnegative(),
    qty: z.number().int().min(1).max(30),
    addons: z.array(z.object({ id: z.string().max(60), name: z.string().max(100), price: z.number().int().nonnegative() })).max(0).optional().default([]),
    sauces: z.array(z.string().max(60)).max(1).optional().default([]),
    friesSauces: z.array(z.string().max(60)).max(1).optional().default([]),
    note: z.string().max(120).optional().default(""),
  })).min(1).max(50),
  /** Voluntary tip chosen in the cart (only when the Caja module is on). */
  tip: z.object({ percent: z.number().int().min(1).max(30).nullable(), amount: z.number().int().nonnegative().max(10_000_000) }).optional(),
});

const menuFields = "id,category_id,name,price,price_large,cost,cost_large,description,tag,serves,img,visible,sold_out,deleted,is_custom,sort";
const normalizeMenu = (r: MenuRow): MenuRow => ({
  ...r,
  price: Number(r.price),
  price_large: r.price_large === null || r.price_large === undefined ? null : Number(r.price_large),
  cost: r.cost === null || r.cost === undefined ? null : Number(r.cost),
  cost_large: r.cost_large === null || r.cost_large === undefined ? null : Number(r.cost_large),
  visible: !!r.visible,
  sold_out: !!r.sold_out,
  deleted: !!r.deleted,
  is_custom: !!r.is_custom,
});

/** Validates live prices and saves the order before the browser opens WhatsApp. */
export const submitOrder = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => submissionSchema.parse(d))
  .handler(async ({ data }) => {
    const { database, rows } = await import("@/lib/db.server");
    const { randomUUID } = await import("node:crypto");
    const db = database();
    try {
      const existing = await rows<{ id: string; code: string | null; tip: number }>(db, "SELECT id,code,tip FROM orders WHERE client_token=?", [data.clientToken]);
      if (existing.length) return { ok: true as const, duplicate: true, code: existing[0]!.code ?? "", tip: Number(existing[0]!.tip ?? 0) };

      const list = (await rows<MenuRow>(db, `SELECT ${menuFields} FROM menu_items`)).map(normalizeMenu);
      const stockRows = await rows<{ item_id: string; sold_out: boolean }>(db, "SELECT item_id,sold_out FROM menu_stock");
      const stock: Stock = Object.fromEntries(stockRows.map((s) => [s.item_id, !!s.sold_out]));
      const visible = publicMenu(MENU, list, stock);
      const catalog = new Map(visible.flatMap((c) => c.items.map((i) => [i.id, { item: i, category: c }] as const)));
      const costById = new Map(list.map((r) => [r.id, { medio: r.cost ?? null, grande: r.cost_large ?? null }]));
      const sides = new Set<string>(SIDE_OPTIONS.flatMap((s) => PROTEIN_OPTIONS.map((p) => sideLabel(s, p))));
      const normalized = [];
      let total = 0;
      let totalQuantity = 0;

      for (const line of data.lines) {
        totalQuantity += line.qty;
        if (totalQuantity > 200) return { ok: false as const, error: "El pedido supera el máximo de 200 unidades" };
        const found = catalog.get(line.itemId);
        if (!found) return { ok: false as const, error: "Un plato ya no está disponible. Actualiza la carta y revisa tu carrito." };
        const { item, category } = found;
        if (item.soldOut) return { ok: false as const, error: `${item.name} está agotado. Quítalo del carrito para continuar.` };
        const sized = !!item.priceLarge;
        if (sized ? !line.size : !!line.size) return { ok: false as const, error: `Elige un tamaño válido para ${item.name}` };
        const combo = COMBOS[item.id];
        const rice = line.sauces[0] ?? "";
        const side = line.friesSauces[0] ?? "";
        if (combo) {
          if (!(RICE_OPTIONS as readonly string[]).includes(rice)) return { ok: false as const, error: `Elige el arroz de ${item.name}` };
          if (combo.side ? !sides.has(side) : !!side) return { ok: false as const, error: `Elige el acompañante de ${item.name}` };
        } else if (rice || side) return { ok: false as const, error: `El plato ${item.name} no admite esas opciones` };
        if (line.addons.length) return { ok: false as const, error: "Esta carta no tiene adicionales" };
        const price = priceFor(item, line.size);
        if (line.name !== item.name || line.basePrice !== price) return { ok: false as const, error: "Algunos precios o nombres cambiaron. Actualiza la carta y revisa tu carrito." };
        const lineTotal = price * line.qty;
        total += lineTotal;
        const costs = costById.get(item.id);
        const grande = line.size === "Grande";
        normalized.push({
          // Each size is its own dish for sales stats and menu engineering.
          itemId: grande ? `${item.id}@grande` : item.id,
          categoryId: category.id,
          name: lineName({ name: item.name, size: line.size }),
          unitBasePrice: price,
          unitCost: (grande ? costs?.grande : costs?.medio) ?? null,
          quantity: line.qty,
          unitAddonsTotal: 0,
          lineTotal,
          addons: [] as never[],
          sauces: rice ? [rice] : [],
          friesSauces: side ? [side] : [],
          note: line.note.trim(),
          key: lineKey(item.id, [], line.sauces, line.friesSauces, line.note, line.size),
        });
      }

      const c = data.checkout;
      const { getModules, getPos, nextCounter } = await import("@/lib/pos.server");
      const { orderCode, tipFor, validTip } = await import("@/lib/pos");
      const [modules, posSettings] = await Promise.all([getModules(db), getPos(db)]);
      let tip = 0, tipPercent: number | null = null;
      if (modules.caja && data.tip && data.tip.amount > 0) {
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
        const code = orderCode(await nextCounter(conn, "order"));
        await conn.execute(`INSERT INTO orders
          (id,client_token,code,customer_name,customer_phone,delivery,table_number,address,payment,cash_with,notes,status,total,tip,tip_percent,tip_by,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,'pending',?,?,?,?,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`, [
          orderId, data.clientToken, code, c.name, c.phone, c.delivery,
          c.delivery === "mesa" ? c.table : "", c.delivery === "domicilio" ? c.address : "",
          c.payment, c.payment === "Efectivo" ? c.cashWith : "", c.notes, total, tip, tip ? tipPercent : null, tip ? "client" : "none",
        ]);
        savedCode = code;
        for (const line of normalized) {
          await conn.execute(`INSERT INTO order_items
            (id,order_id,item_id,category_id,name,unit_base_price,unit_cost,quantity,unit_addons_total,line_total,addons,sauces,fries_sauces,note)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [
            randomUUID(), orderId, line.itemId, line.categoryId, line.name, line.unitBasePrice, line.unitCost,
            line.quantity, line.unitAddonsTotal, line.lineTotal, JSON.stringify(line.addons),
            JSON.stringify(line.sauces), JSON.stringify(line.friesSauces), line.note,
          ]);
        }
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
    await requireDashboardRole();
    const { database, rows } = await import("@/lib/db.server");
    const db = database();
    try {
      // With the Caja module, an order counts only once the till confirmed it arrived by WhatsApp.
      const { getModules } = await import("@/lib/pos.server");
      const onlySent = (await getModules(db).catch(() => ({ caja: false }))).caja ? " AND (code IS NULL OR wa_received_at IS NOT NULL)" : "";
      const orderRows = await rows<OrderRow>(db, `SELECT id,customer_name,customer_phone,delivery,table_number,address,payment,cash_with,notes,status,total,created_at,confirmed_at,is_demo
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
