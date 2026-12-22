/**
 * Checks dish lines against the live menu (prices, sizes, sold out, Ejecutivo choices).
 * Shared by the public order (cart) and the waiter's rounds, so both follow the same rules.
 */
import type { z } from "zod";
import type { Pool, PoolConnection } from "mysql2/promise";
import { COMBOS, MENU, PROTEIN_OPTIONS, RICE_OPTIONS, SIDE_OPTIONS, priceFor, sideLabel } from "@/data/menu";
import { lineKey, lineName, lineSchema } from "@/lib/order";
import { publicMenu, type MenuRow, type Stock } from "@/lib/menu-merge";
import { rows } from "@/lib/db.server";

export type LineInput = z.infer<typeof lineSchema>;

export type NormalizedLine = {
  itemId: string; categoryId: string; name: string; unitBasePrice: number; unitCost: number | null; quantity: number;
  unitAddonsTotal: number; lineTotal: number; addons: never[]; sauces: string[]; friesSauces: string[]; note: string; key: string;
};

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

/** Validates every line with the live menu. Messages reach the customer or the waiter as written. */
export async function validateLines(db: Pool | PoolConnection, lines: LineInput[]): Promise<{ ok: true; lines: NormalizedLine[]; total: number } | { ok: false; error: string }> {
  const list = (await rows<MenuRow>(db, `SELECT ${menuFields} FROM menu_items`)).map(normalizeMenu);
  const stockRows = await rows<{ item_id: string; sold_out: boolean }>(db, "SELECT item_id,sold_out FROM menu_stock");
  const stock: Stock = Object.fromEntries(stockRows.map((s) => [s.item_id, !!s.sold_out]));
  const visible = publicMenu(MENU, list, stock);
  const catalog = new Map(visible.flatMap((c) => c.items.map((i) => [i.id, { item: i, category: c }] as const)));
  const costById = new Map(list.map((r) => [r.id, { medio: r.cost ?? null, grande: r.cost_large ?? null }]));
  const sides = new Set<string>(SIDE_OPTIONS.flatMap((s) => PROTEIN_OPTIONS.map((p) => sideLabel(s, p))));
  const normalized: NormalizedLine[] = [];
  let total = 0;
  let totalQuantity = 0;

  for (const line of lines) {
    totalQuantity += line.qty;
    if (totalQuantity > 200) return { ok: false, error: "El pedido supera el máximo de 200 unidades" };
    const found = catalog.get(line.itemId);
    if (!found) return { ok: false, error: "Un plato ya no está disponible. Actualiza la carta y revisa tu carrito." };
    const { item, category } = found;
    if (item.soldOut) return { ok: false, error: `${item.name} está agotado. Quítalo del carrito para continuar.` };
    const sized = !!item.priceLarge;
    if (sized ? !line.size : !!line.size) return { ok: false, error: `Elige un tamaño válido para ${item.name}` };
    const combo = COMBOS[item.id];
    const rice = line.sauces[0] ?? "";
    const side = line.friesSauces[0] ?? "";
    if (combo) {
      if (!(RICE_OPTIONS as readonly string[]).includes(rice)) return { ok: false, error: `Elige el arroz de ${item.name}` };
      if (combo.side ? !sides.has(side) : !!side) return { ok: false, error: `Elige el acompañante de ${item.name}` };
    } else if (rice || side) return { ok: false, error: `El plato ${item.name} no admite esas opciones` };
    if (line.addons.length) return { ok: false, error: "Esta carta no tiene adicionales" };
    const price = priceFor(item, line.size);
    if (line.name !== item.name || line.basePrice !== price) return { ok: false, error: "Algunos precios o nombres cambiaron. Actualiza la carta y revisa tu carrito." };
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
  return { ok: true, lines: normalized, total };
}

/** Inserts the validated lines of one order (inside the caller's transaction). */
export async function insertLines(conn: PoolConnection, orderId: string, lines: NormalizedLine[], uuid: () => string) {
  for (const line of lines) {
    await conn.execute(`INSERT INTO order_items
      (id,order_id,item_id,category_id,name,unit_base_price,unit_cost,quantity,unit_addons_total,line_total,addons,sauces,fries_sauces,note)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [
      uuid(), orderId, line.itemId, line.categoryId, line.name, line.unitBasePrice, line.unitCost,
      line.quantity, line.unitAddonsTotal, line.lineTotal, JSON.stringify(line.addons),
      JSON.stringify(line.sauces), JSON.stringify(line.friesSauces), line.note,
    ]);
  }
}
