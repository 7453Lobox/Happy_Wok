/** Subscription plans and payment math. Pure so UI, server and tests share it. */
export type PlanId = "esencial" | "pro" | "multi" | "ar";
/**
 * `setup` is the yearly price WITHOUT the landing page; `landingAddon` is what the landing adds on Pro and Multi.
 * Digital Esencial includes one of the two (menu or landing), chosen per client.
 */
export type Plan = { id: PlanId; name: string; fullName?: string; setup: number; landingAddon: number; monthly: number; note: string; features: string[]; soon?: boolean };

/** What the public site shows: landing + menu, only the menu, or only the landing (no ordering). */
export type SiteMode = "full" | "menu" | "landing";
export const SITE_MODE_LABEL: Record<SiteMode, string> = { full: "Menú + Landing", menu: "Solo menú", landing: "Solo landing" };
export const LANDING_FEATURE = "Landing principal con animaciones de scroll";

export const PLANS: Plan[] = [
  { id: "esencial", name: "Digital Esencial", setup: 1150000, landingAddon: 0, monthly: 0, note: "Pago anual · Menú o Landing, a elección",
    features: ["Carta web interactiva o landing principal", "Alojado en el servidor de Xatrix por 12 meses", "Carrito con pedidos a WhatsApp (0% comisión)", "Opciones por plato y formas de pago", "3 temas visuales", "QR en PDF y JPG", "Soporte y 3 actualizaciones al mes"] },
  { id: "pro", name: "Pro Autogestionable", fullName: "Pro Autogestionable Full", setup: 1500000, landingAddon: 650000, monthly: 70000, note: "+ $70.000/mes servidor y mantenimiento · Incluye landing",
    features: ["Todo lo de Digital Esencial", "Landing principal con animaciones de scroll", "Panel de administración completo", "Hasta 4 cuentas con roles", "Fotos desde el celular", "Disponible / Agotado al instante", "Vista de tarjetas y clásica", "Menú Digital QR con logo", "Acceso seguro sin registro público"] },
  { id: "multi", name: "Multi-Sedes & Cadenas", setup: 2150000, landingAddon: 500000, monthly: 90000, note: "+ $650.000 y $90.000/mes por sede adicional · Incluye landing",
    features: ["Todo lo de Pro Autogestionable", "Landing principal con animaciones de scroll", "Sedes ilimitadas", "WhatsApp por sede", "QR independiente por sede", "Cuentas por punto de venta", "Facturación consolidada"] },
  { id: "ar", name: "Menú 3D & Realidad Aumentada", setup: 0, landingAddon: 0, monthly: 0, note: "Próximamente", soon: true,
    features: ["Platos en 3D 360°", "Realidad aumentada en la mesa", "Sin descargar apps", "Add-on para Pro y Multi-Sedes"] },
];
export const EXTRA_BRANCH_SETUP = 650000;
export const EXTRA_BRANCH_MONTHLY = 90000;
export const REMINDER_DAYS = 5;

export const planById = (id: string) => PLANS.find((p) => p.id === id) ?? PLANS[1]!;
/** Modes each plan allows: Esencial is menu OR landing; Pro and Multi are full (with landing) or menu only. */
export const allowedModes = (plan: string): SiteMode[] => (plan === "esencial" ? ["menu", "landing"] : ["full", "menu"]);
export const normalizeMode = (plan: string, mode: string | null | undefined): SiteMode => {
  const allowed = allowedModes(plan);
  return (allowed as string[]).includes(mode ?? "") ? (mode as SiteMode) : allowed[0]!;
};
/** Price shown in the plan catalogue: Pro and Multi with the landing included. */
export const listPrice = (p: Plan) => p.setup + p.landingAddon;
export const listName = (p: Plan) => p.fullName ?? p.name;
/** Yearly price this client pays: the landing is charged unless it was given as a bonus. */
export const annualPrice = (plan: string, mode: SiteMode, landingBonus = false) => {
  const p = planById(plan);
  return p.setup + (mode === "full" && !landingBonus ? p.landingAddon : 0);
};
/** Plan name as the client has it, e.g. "Pro Autogestionable Full" when the landing is active. */
export const planLabel = (plan: string, mode: SiteMode) => {
  const p = planById(plan);
  return mode === "full" && p.fullName ? p.fullName : p.name;
};
/** Features of the plan as contracted: without the landing line when the client has only the menu. */
export const planFeatures = (plan: string, mode: SiteMode) => {
  const p = planById(plan);
  if (p.id === "esencial") return p.features.map((f) => (f === "Carta web interactiva o landing principal" ? (mode === "landing" ? LANDING_FEATURE : "Carta web interactiva") : f))
    .filter((f) => mode !== "landing" || !/Carrito|Opciones por plato/.test(f));
  return mode === "full" ? p.features : p.features.filter((f) => f !== LANDING_FEATURE);
};
export const nextPlan = (id: string) => { const i = PLANS.findIndex((p) => p.id === id); return PLANS[i + 1] ?? null; };

const day = (d: string | Date) => { const x = new Date(d); return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()); };
export const daysLeft = (paidUntil: string, today: Date = new Date()) => Math.round((day(paidUntil) - day(today)) / 86400000);
export const needsReminder = (paidUntil: string, today: Date = new Date()) => daysLeft(paidUntil, today) <= REMINDER_DAYS;

export function addMonths(iso: string, n: number): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}
/** Whole months still unpaid until the end of the yearly cycle. */
export function monthsToCycleEnd(paidUntil: string, cycleEnd: string): number {
  let m = 0;
  while (addMonths(paidUntil, m + 1) <= cycleEnd) m++;
  return m;
}
/** Monthly fee of each contracted module. With Caja, Pantalla de cocina, Mesero and Domicilios it is the $100.000 "Restaurante Completo" pack. */
export const MODULE_PRICES = { caja: 33300, cocina: 26700, mesero: 22900, domicilios: 17100, facturacion: 25000 } as const;
export const PACK_PRICE = 100000;
export const modulesMonthly = (m: Partial<Record<keyof typeof MODULE_PRICES, boolean>> | null | undefined) =>
  m ? (Object.keys(MODULE_PRICES) as (keyof typeof MODULE_PRICES)[]).reduce((s, k) => s + (m[k] ? MODULE_PRICES[k] : 0), 0) : 0;
export const monthlyAmount = (plan: string, extraBranches = 0, modulesFee = 0) => planById(plan).monthly + (plan === "multi" ? extraBranches * EXTRA_BRANCH_MONTHLY : 0) + modulesFee;
/** Prepaid periods: 6 months with 10 % off, 12 months with 15 % off. */
export const PERIODS = { month: { months: 1, discount: 0 }, semester: { months: 6, discount: 10 }, year: { months: 12, discount: 15 } } as const;
export type PeriodKind = keyof typeof PERIODS;
export const periodAmount = (kind: PeriodKind, monthly: number) => Math.round((monthly * PERIODS[kind].months * (100 - PERIODS[kind].discount)) / 100 / 100) * 100;
export const restOfYearAmount = (plan: string, paidUntil: string, cycleEnd: string) => monthsToCycleEnd(paidUntil, cycleEnd) * monthlyAmount(plan);

/** New paid-until date: months are added from today if the plan already expired. */
export function extendPaidUntil(paidUntil: string, months: number, today: Date = new Date()): string {
  const t = new Date(today).toISOString().slice(0, 10);
  return addMonths(paidUntil < t ? t : paidUntil, months);
}
