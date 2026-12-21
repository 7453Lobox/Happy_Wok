import type { Category, MenuItem } from "@/data/menu";

/** Row stored in the application database: an override of a menu.ts dish or a dish created in the admin panel. */
export type MenuRow = {
  id: string;
  category_id: string;
  name: string;
  price: number;
  price_large?: number | null;
  cost?: number | null;
  cost_large?: number | null;
  description: string | null;
  tag: string | null;
  serves: string | null;
  img: string | null;
  visible: boolean;
  sold_out: boolean;
  deleted: boolean;
  is_custom: boolean;
  sort: number;
};

export type AdminItem = MenuItem & { categoryId: string; visible: boolean; soldOut: boolean; isCustom: boolean; sort: number; cost?: number | undefined; costLarge?: number | undefined };

const fromRow = (r: MenuRow, fallbackImg?: string): AdminItem => ({
  id: r.id,
  name: r.name,
  price: r.price,
  priceLarge: r.price_large ?? undefined,
  cost: r.cost ?? undefined,
  costLarge: r.cost_large ?? undefined,
  desc: r.description ?? undefined,
  tag: r.tag ?? undefined,
  serves: r.serves ?? undefined,
  img: r.img || fallbackImg,
  categoryId: r.category_id,
  visible: r.visible,
  soldOut: r.sold_out,
  isCustom: r.is_custom,
  sort: r.sort,
});

export type Stock = Record<string, boolean>;

/** Every non-deleted dish (hidden ones included), in menu order. `stock` (sold-out flags) wins over the row's own flag. */
export function allItems(menu: Category[], rows: MenuRow[], stock: Stock = {}): AdminItem[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const out: AdminItem[] = [];
  let n = 0;
  for (const c of menu)
    for (const i of c.items) {
      const r = byId.get(i.id);
      const sort = n++;
      if (r?.deleted) continue;
      out.push(r ? { ...fromRow(r, i.img), sort } : { ...i, categoryId: c.id, visible: true, soldOut: false, isCustom: false, sort });
    }
  for (const r of rows) if (r.is_custom && !r.deleted) out.push(fromRow(r));
  const order = new Map(menu.map((c, k) => [c.id, k]));
  for (const i of out) if (i.id in stock) i.soldOut = stock[i.id]!;
  return out.sort((a, b) => (order.get(a.categoryId) ?? 99) - (order.get(b.categoryId) ?? 99) || a.sort - b.sort);
}

/** What customers see: visible dishes only, sold-out ones flagged. */
export function publicMenu(menu: Category[], rows: MenuRow[], stock: Stock = {}): Category[] {
  const items = allItems(menu, rows, stock).filter((i) => i.visible);
  return menu.map((c) => ({
    ...c,
    items: items.filter((i) => i.categoryId === c.id).map(({ categoryId: _c, visible: _v, isCustom: _i, sort: _s, cost: _cost, costLarge: _costL, ...i }) => i),
  }));
}

export function toRow(i: AdminItem): MenuRow {
  return {
    id: i.id,
    category_id: i.categoryId,
    name: i.name,
    price: i.price,
    price_large: i.priceLarge ?? null,
    cost: i.cost ?? null,
    cost_large: i.priceLarge ? i.costLarge ?? null : null,
    description: i.desc ?? null,
    tag: i.tag ?? null,
    serves: i.serves ?? null,
    img: i.img && /^(https?:\/\/|data:image\/|\/assets\/)/.test(i.img) ? i.img : null,
    visible: i.visible,
    sold_out: i.soldOut,
    deleted: false,
    is_custom: i.isCustom,
    sort: i.sort,
  };
}
