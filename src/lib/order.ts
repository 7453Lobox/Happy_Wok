import { z } from "zod";
import { fmt, type Size } from "@/data/menu";
import { DEFAULT_BRAND, type Brand } from "./brand";

/** Kept for compatibility with stored orders; this menu has no paid add-ons. */
export type CartAddon = { id: string; name: string; price: number };
export type CartLine = {
  key: string;
  itemId: string;
  name: string;
  /** "Medio" / "Grande" for dishes sold in two sizes, otherwise empty. */
  size?: Size | "" | undefined;
  basePrice: number;
  qty: number;
  addons: CartAddon[];
  /** Ejecutivo / Personal: chosen rice (one entry). */
  sauces?: string[] | undefined;
  /** Ejecutivo: chosen side with its protein (one entry), e.g. "Pollo Mielmostaza". */
  friesSauces?: string[] | undefined;
  note?: string | undefined;
};

export const unitPrice = (l: Pick<CartLine, "basePrice" | "addons">) =>
  l.basePrice + l.addons.reduce((s, a) => s + a.price, 0);
export const lineTotal = (l: CartLine) => unitPrice(l) * l.qty;
export const cartTotal = (lines: CartLine[]) => lines.reduce((s, l) => s + lineTotal(l), 0);

export const lineKey = (itemId: string, addons: CartAddon[], sauces: string[] = [], friesSauces: string[] = [], note?: string, size: string = "") =>
  [itemId, size, addons.map((a) => a.id).sort().join("+"), [...sauces].sort().join("+"), [...friesSauces].sort().join("+"), (note ?? "").trim().toLowerCase()].join("|");

/** Name shown in the cart, WhatsApp and Dashboard: "Costeño · Grande". */
export const lineName = (l: Pick<CartLine, "name" | "size">) => (l.size ? `${l.name} · ${l.size}` : l.name);

/** Short description of the Ejecutivo / Personal choices. */
export const lineChoices = (l: Pick<CartLine, "sauces" | "friesSauces">) =>
  [l.sauces?.[0] ? `Arroz ${l.sauces[0]}` : "", l.friesSauces?.[0] ?? ""].filter(Boolean).join(" + ");

const clean = (s: string) => s.replace(/[<>*_~`]/g, "").trim();

/** One dish line as the browser sends it (cart or waiter); the server re-checks it against the live menu. */
export const lineSchema = z.object({
  itemId: z.string().trim().min(1).max(100),
  name: z.string().max(80),
  size: z.enum(["", "Medio", "Grande"]).optional().default(""),
  basePrice: z.number().int().nonnegative(),
  qty: z.number().int().min(1).max(30),
  addons: z.array(z.object({ id: z.string().max(60), name: z.string().max(100), price: z.number().int().nonnegative() })).max(0).optional().default([]),
  sauces: z.array(z.string().max(60)).max(1).optional().default([]),
  friesSauces: z.array(z.string().max(60)).max(1).optional().default([]),
  note: z.string().max(120).optional().default(""),
});
export const checkoutSchema = z
  .object({
    name: z.string().trim().min(2, "Escribe tu nombre").max(60),
    phone: z.string().trim().regex(/^3\d{9}$/, "Celular de 10 dígitos que empiece por 3"),
    delivery: z.enum(["mesa", "domicilio", "recoger"]),
    table: z.string().trim().max(10).optional().default(""),
    address: z.string().trim().max(140).optional().default(""),
    payment: z.enum(["Nequi", "Bancolombia", "Efectivo"]),
    cashWith: z.string().trim().max(12).optional().default(""),
    notes: z.string().trim().max(200).optional().default(""),
  })
  .refine((d) => d.delivery !== "domicilio" || d.address.length >= 6, {
    path: ["address"],
    message: "Escribe la dirección de entrega",
  })
  .refine((d) => d.delivery !== "mesa" || d.table.length >= 1, {
    path: ["table"],
    message: "Escribe el número de mesa",
  });

export type Checkout = z.infer<typeof checkoutSchema>;

const SEP = "===========================";

export type OrderExtras = { code?: string; tip?: number; tipPercent?: number | null; brand?: Pick<Brand, "name" | "slogan"> };

export function buildMessage(lines: CartLine[], c: Checkout, sedeLabel: string, now: Date = new Date(), extras: OrderExtras = {}) {
  const hora = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const brand = extras.brand ?? DEFAULT_BRAND;
  const out: string[] = [];
  out.push(`¡Hola ${clean(brand.name)}! 🥘`, `Soy *${clean(c.name)}*`, "Quiero hacer este pedido:", "");
  if (extras.code) out.push(`*Pedido #${extras.code}*`, "");
  out.push("*PEDIDO DETALLADO", SEP, "");
  for (const l of lines) {
    out.push(`* ${l.qty}x ${lineName(l)} (${fmt(l.basePrice)})`);
    if (l.addons.length) {
      out.push("   - Adicional:");
      for (const a of l.addons) out.push(`     ${a.name} (+${fmt(a.price)})`);
    }
    if (l.sauces?.length) out.push(`   - Arroz: ${l.sauces.join(", ")}`);
    if (l.friesSauces?.length) out.push(`   - Acompañante: ${l.friesSauces.join(", ")}`);
    if (l.note) out.push(`   - Nota: ${clean(l.note)}`);
    out.push(`   Subtotal: ${fmt(lineTotal(l))}`);
  }
  const tip = extras.tip ?? 0;
  if (tip > 0) {
    out.push("", SEP, `Subtotal: ${fmt(cartTotal(lines))}`, `Propina voluntaria${extras.tipPercent ? ` (${extras.tipPercent}%)` : ""}: ${fmt(tip)}`, `TOTAL: ${fmt(cartTotal(lines) + tip)}*`);
  } else out.push("", SEP, `TOTAL: ${fmt(cartTotal(lines))}*`);
  out.push("", "📋 DATOS DEL CLIENTE:");
  out.push(`Nombre: ${clean(c.name)}`, `Teléfono: ${c.phone}`);
  out.push(c.delivery === "domicilio" ? `Dirección: ${clean(c.address)}` : c.delivery === "mesa" ? `Mesa: ${clean(c.table)}` : "Dirección: Recoge en el local");
  // Single-branch restaurant: no "Sede:" line (sedeLabel kept in the signature for multi-branch clients).
  out.push(`Hora: ${hora}`);
  out.push(`Forma de pago: ${c.payment.toUpperCase()}${c.payment === "Efectivo" && c.cashWith ? ` (paga con ${clean(c.cashWith)})` : ""}`);
  if (c.notes) out.push(`Notas: ${clean(c.notes)}`);
  out.push("", "¡Gracias por elegir a", `*${clean(brand.name)}*! ${clean(brand.slogan)} 😉`);
  return out.join("\n");
}
