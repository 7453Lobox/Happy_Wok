import { COMBOS, PROTEIN_OPTIONS, RICE_OPTIONS, SIDE_OPTIONS, sideLabel, type Category, type MenuItem } from "@/data/menu";

/**
 * Sample orders for showing the Dashboard before the restaurant has real sales.
 * Pure and seeded, so the same call always gives the same data (and can be tested).
 * They are saved with is_demo = 1 and can be removed without touching real orders.
 */
export type DemoLine = {
  itemId: string; categoryId: string; name: string; unitBasePrice: number; unitCost: number;
  quantity: number; lineTotal: number; sauces: string[]; friesSauces: string[];
};
export type DemoOrder = {
  createdAt: Date; status: "pending" | "confirmed" | "cancelled"; delivery: "mesa" | "domicilio" | "recoger";
  table: string; address: string; payment: "Nequi" | "Bancolombia" | "Efectivo"; cashWith: string;
  name: string; phone: string; total: number; lines: DemoLine[];
};

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/** How often each dish is ordered (relative). Unknown dishes get a middle weight. */
const POPULAR: Record<string, number> = {
  "ejecutivos-ejecutivo-happy-de-la-casa": 16, "ejecutivos-personal-happy-de-la-casa": 7, "ejecutivos-valenciana-personal": 3,
  "arroces-costeno": 11, "arroces-arroz-happy-wok-full": 10, "arroces-antioqueno": 8, "arroces-chino-especial-happy": 8,
  "arroces-pollo-cerdo": 6, "arroces-chino-pollo-cerdo": 5, "arroces-pollo-camaron": 5, "arroces-chino-con-pollo": 4,
  "arroces-chino-lomito": 4, "arroces-chino-con-camaron": 3, "arroces-chino-pollo-camaron": 3, "arroces-arroz-a-la-valenciana": 3,
  "arroces-chino-de-vegetales": 1.5, "chop-suey-chop-suey-especial": 3, "chop-suey-chop-suey-de-vegetales": 1,
  "espaguetis-espaguetis-costeno": 2.5, "espaguetis-espaguetis-chino-especial": 1.5,
  "asados-pechuga-de-pollo": 3, "asados-lomo-de-cerdo": 2, "asados-churrasco-de-res": 3,
  "sopas-sopa-de-pollo": 2.5, "sopas-sopa-de-carne": 2, "infantil-pechuga-de-pollo": 1.5, "infantil-nuggets-de-pollo": 2.5,
  "entradas-monedas-de-platano-con-queso": 3, "entradas-monedas-de-platano-con-salchichon-cervecero": 2, "entradas-picada-de-chorizo": 2,
};
const DRINKS: Record<string, number> = {
  "bebidas-limonada-cerezada": 6, "bebidas-limonada": 4, "bebidas-gaseosa-personal": 4, "bebidas-gaseosa-1-5-l": 4,
  "bebidas-jugo-natural-de-maracuya": 3, "bebidas-jugo-natural-de-mora": 3, "bebidas-jugo-natural-de-corozo": 2,
  "bebidas-jugo-natural-de-lulo": 2, "bebidas-jugo-natural-de-fresa": 2, "bebidas-cerveza-aguila-negra": 3,
  "bebidas-cerveza-coronita": 3, "bebidas-agua": 2, "bebidas-soda": 1, "bebidas-soda-frutal-frutos-rojos": 1.5,
  "bebidas-soda-frutal-frutos-amarillos": 1, "bebidas-vaso-michelado": 1,
};
const HOUR_WEIGHT: Record<number, number> = { 10: 1, 11: 4, 12: 9, 13: 8, 14: 3, 15: 1, 16: 1, 17: 2, 18: 5, 19: 6 };
const LUNCH = new Set([11, 12, 13, 14]);
const NAMES = ["María", "Laura", "Andrés", "Carlos", "Valentina", "Daniela", "José", "Luis", "Camila", "Sofía", "Jorge", "Paola", "Kevin", "Natalia", "Juan", "Diana", "Miguel", "Andrea", "Sebastián", "Carolina"];
const SURNAMES = ["Pérez", "Gómez", "Rodríguez", "Martínez", "Herrera", "Castro", "Mendoza", "Rojas", "Díaz", "Barrios", "Torres", "Ospina"];
const BARRIOS = ["El Prado", "Alto Prado", "Riomar", "Villa Country", "Boston", "La Concepción", "Los Alpes", "El Recreo", "Montecristo", "Bellavista", "Las Delicias", "Ciudad Jardín"];

/** Ingredient cost as a share of the price, fixed per dish so the menu-engineering chart is stable. */
export const demoCost = (itemId: string, price: number) => Math.round((price * (0.34 + (hash(itemId) % 15) / 100)) / 100) * 100;

export function demoOrders(menu: Category[], opts: { days?: number; end?: Date; seed?: number } = {}): DemoOrder[] {
  const days = opts.days ?? 60;
  const end = opts.end ?? new Date();
  const rnd = mulberry32(opts.seed ?? 20261218);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)]!;
  const weighted = (entries: [MenuItem & { cat: Category }, number][]) => {
    const total = entries.reduce((s, [, w]) => s + w, 0);
    let r = rnd() * total;
    for (const [v, w] of entries) { r -= w; if (r <= 0) return v; }
    return entries[entries.length - 1]![0];
  };
  const available = menu.flatMap((cat) => cat.items.filter((i) => !i.soldOut).map((i) => ({ ...i, cat })));
  const dishes = available.filter((i) => i.cat.id !== "bebidas");
  const drinks = available.filter((i) => i.cat.id === "bebidas");
  if (!dishes.length) return [];
  const dishW = (lunch: boolean) => dishes.map((d): [typeof d, number] => {
    const base = POPULAR[d.id] ?? 2.5;
    const isCombo = d.cat.id === "ejecutivos" || d.cat.id === "sopas";
    return [d, isCombo ? (lunch ? base * 1.6 : base * 0.25) : base];
  });
  const drinkW = drinks.map((d): [typeof d, number] => [d, DRINKS[d.id] ?? 2]);
  const hours = Object.entries(HOUR_WEIGHT).flatMap(([h, w]) => Array<number>(w).fill(Number(h)));

  // Bogotá is UTC-5 all year.
  const bogotaToday = new Date(end.getTime() - 5 * 3600_000);
  const out: DemoOrder[] = [];
  for (let d = days - 1; d >= 0; d--) {
    const day = new Date(Date.UTC(bogotaToday.getUTCFullYear(), bogotaToday.getUTCMonth(), bogotaToday.getUTCDate() - d));
    const dow = day.getUTCDay();
    const base = dow === 5 ? 15 : dow === 6 ? 18 : dow === 0 ? 16 : dow === 1 ? 8 : 10;
    const growth = 1 + ((days - d) / days) * 0.25;
    const count = Math.max(3, Math.round(base * growth * (0.8 + rnd() * 0.4)));
    for (let n = 0; n < count; n++) {
      const hour = pick(hours);
      const minute = Math.floor(rnd() * 60);
      const createdAt = new Date(day.getTime() + (hour + 5) * 3600_000 + minute * 60_000);
      if (createdAt > end) continue;
      const lunch = LUNCH.has(hour);
      const lines: DemoLine[] = [];
      const dishCount = 1 + (rnd() < 0.45 ? 1 : 0) + (rnd() < 0.18 ? 1 : 0);
      for (let k = 0; k < dishCount; k++) {
        const it = weighted(dishW(lunch));
        const grande = !!it.priceLarge && rnd() < 0.42;
        const price = grande && it.priceLarge ? it.priceLarge : it.price;
        const combo = COMBOS[it.id];
        const rice = combo ? pick(RICE_OPTIONS) : "";
        const side = combo?.side ? sideLabel(pick(SIDE_OPTIONS), pick(PROTEIN_OPTIONS)) : "";
        const id = grande ? `${it.id}@grande` : it.id;
        const qty = rnd() < 0.15 ? 2 : 1;
        const existing = lines.find((l) => l.itemId === id && l.sauces[0] === (rice || undefined) && l.friesSauces[0] === (side || undefined));
        if (existing) { existing.quantity += qty; existing.lineTotal = existing.unitBasePrice * existing.quantity; continue; }
        lines.push({
          itemId: id, categoryId: it.cat.id, name: it.priceLarge ? `${it.name} · ${grande ? "Grande" : "Medio"}` : it.name,
          unitBasePrice: price, unitCost: demoCost(id, price), quantity: qty, lineTotal: price * qty,
          sauces: rice ? [rice] : [], friesSauces: side ? [side] : [],
        });
      }
      const drinkCount = drinks.length ? (rnd() < 0.55 ? 1 : 0) + (rnd() < 0.12 ? 1 : 0) : 0;
      for (let k = 0; k < drinkCount; k++) {
        const it = weighted(drinkW);
        const qty = 1 + (rnd() < 0.15 ? 1 : 0);
        const existing = lines.find((l) => l.itemId === it.id);
        if (existing) { existing.quantity += qty; existing.lineTotal = existing.unitBasePrice * existing.quantity; continue; }
        lines.push({ itemId: it.id, categoryId: it.cat.id, name: it.name, unitBasePrice: it.price, unitCost: demoCost(it.id, it.price), quantity: qty, lineTotal: it.price * qty, sauces: [], friesSauces: [] });
      }
      const r = rnd();
      const delivery = r < 0.55 ? "domicilio" : r < 0.85 ? "mesa" : "recoger";
      const p = rnd();
      const payment = p < 0.45 ? "Nequi" : p < 0.8 ? "Efectivo" : "Bancolombia";
      const total = lines.reduce((s, l) => s + l.lineTotal, 0);
      const recent = end.getTime() - createdAt.getTime() < 3 * 3600_000;
      const status = recent && rnd() < 0.6 ? "pending" : rnd() < 0.07 ? "cancelled" : "confirmed";
      out.push({
        createdAt, status, delivery,
        table: delivery === "mesa" ? String(1 + Math.floor(rnd() * 12)) : "",
        address: delivery === "domicilio" ? `Cra ${20 + Math.floor(rnd() * 40)} # ${30 + Math.floor(rnd() * 50)}-${10 + Math.floor(rnd() * 80)}, ${pick(BARRIOS)}` : "",
        payment, cashWith: payment === "Efectivo" ? String(Math.ceil(total / 10000) * 10000) : "",
        name: `${pick(NAMES)} ${pick(SURNAMES)}`, phone: `3${String(Math.floor(rnd() * 1e9)).padStart(9, "0")}`,
        total, lines,
      });
    }
  }
  return out;
}
