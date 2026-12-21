import catEntradas from "@/assets/cat-photo/entradas.webp";
import catArroces from "@/assets/cat-photo/arroces.webp";
import catEjecutivos from "@/assets/cat-photo/ejecutivos.webp";
import catChopSuey from "@/assets/cat-photo/chop-suey.webp";
import catEspaguetis from "@/assets/cat-photo/espaguetis.webp";
import catAsados from "@/assets/cat-photo/asados.webp";
import catSopas from "@/assets/cat-photo/sopas.webp";
import catInfantil from "@/assets/cat-photo/infantil.webp";
import catBebidas from "@/assets/cat-photo/bebidas.webp";
import fotoFull from "@/assets/photos/queso.webp";
import fotoEjecutivo from "@/assets/photos/combo.webp";
import d_monedas_queso from "@/assets/dish/monedas-queso.webp";
import d_monedas_salchichon from "@/assets/dish/monedas-salchichon.webp";
import d_arroz_costeno from "@/assets/dish/arroz-costeno.webp";
import d_arroz_antioqueno from "@/assets/dish/arroz-antioqueno.webp";
import d_personal from "@/assets/dish/personal.webp";
import d_chop_suey_especial from "@/assets/dish/chop-suey-especial.webp";
import d_chop_suey_vegetales from "@/assets/dish/chop-suey-vegetales.webp";
import d_espaguetis_costeno from "@/assets/dish/espaguetis-costeno.webp";
import d_espaguetis_chino from "@/assets/dish/espaguetis-chino.webp";
import d_asado_lomo_cerdo from "@/assets/dish/asado-lomo-cerdo.webp";
import d_sopa_pollo from "@/assets/dish/sopa-pollo.webp";
import d_sopa_carne from "@/assets/dish/sopa-carne.webp";
import d_infantil_nuggets from "@/assets/dish/infantil-nuggets.webp";
import d_jugo_corozo from "@/assets/dish/jugo-corozo.webp";
import d_jugo_fresa from "@/assets/dish/jugo-fresa.webp";
import d_asado_pechuga from "@/assets/dish/asado-pechuga.webp";
import d_infantil_pechuga from "@/assets/dish/infantil-pechuga.webp";

export type MenuItem = {
  id: string;
  name: string;
  /** Single price, or the "Medio" price when the dish also has `priceLarge`. */
  price: number;
  /** "Grande" price. When set the dish is sold in two sizes. */
  priceLarge?: number | undefined;
  desc?: string | undefined;
  tag?: string | undefined;
  serves?: string | undefined;
  img?: string | undefined;
  soldOut?: boolean | undefined;
};

export type Category = {
  id: string;
  name: string;
  img: string;
  note?: string;
  items: MenuItem[];
};

export const SIZES = ["Medio", "Grande"] as const;
export type Size = (typeof SIZES)[number];

/** Rice choices printed in the menu for Ejecutivos and Personales. */
export const RICE_OPTIONS = ["Costeño", "Antioqueño", "Chino Vegetal", "Chino Especial (pollo, cerdo y jamón)"] as const;
/** Side dishes for the Ejecutivo; each one comes with chicken or pork. */
export const SIDE_OPTIONS = ["Lo Mein", "Chop Suey", "Mielmostaza", "A la naranja", "Crocante", "Al ajillo", "Agridulce"] as const;
export const PROTEIN_OPTIONS = ["Pollo", "Cerdo"] as const;

const slug = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

type Raw = Omit<MenuItem, "id">;
const mk = (cat: string, items: Raw[]): MenuItem[] => items.map((i) => ({ ...i, id: `${cat}-${slug(i.name)}` }));

/** Dishes that ask the customer to choose rice (and side) before adding them. */
export const COMBOS: Record<string, { side: boolean }> = {
  "ejecutivos-ejecutivo-happy-de-la-casa": { side: true },
  "ejecutivos-personal-happy-de-la-casa": { side: false },
};

/** Text shown for a side choice, e.g. "Pollo Mielmostaza", "Lo Mein de Cerdo". */
export const sideLabel = (side: string, protein: string) =>
  side === "Lo Mein" || side === "Chop Suey" ? `${side} de ${protein}` : side === "A la naranja" || side === "Al ajillo" ? `${protein} ${side.toLowerCase()}` : `${protein} ${side}`;

const ASADO_ACOMP = "Acompañado de ensalada de la casa y papas a la francesa.";
const INFANTIL = "Acompañado de papas a la francesa y juguito de cajita.";

export const MENU: Category[] = [
  {
    id: "entradas", name: "Entradas", img: catEntradas,
    items: mk("entradas", [
      { name: "Monedas de plátano con queso", img: d_monedas_queso, price: 14000, desc: "Monedas de plátano verde con baño de queso costeño rallado." },
      { name: "Monedas de plátano con salchichón cervecero", img: d_monedas_salchichon, price: 16000, desc: "Monedas de plátano verde acompañadas con salchichón cervecero." },
      { name: "Picada de chorizo", price: 14000, desc: "Chorizo artesanal acompañado de papa a la francesa." },
    ]),
  },
  {
    id: "arroces", name: "Arroz Happy al Wok", img: catArroces, note: "Elige tamaño Medio o Grande.",
    items: mk("arroces", [
      { name: "Costeño", img: d_arroz_costeno, price: 35000, priceLarge: 48000, desc: "Arroz de la casa al wok con pollo, cerdo, chorizo artesanal, butifarra y cubos de queso frito." },
      { name: "Antioqueño", img: d_arroz_antioqueno, price: 35000, priceLarge: 48000, desc: "Arroz al wok con todo el sabor paisa: chorizo artesanal, pollo, chicharrón, platanito maduro y maíz tierno." },
      { name: "Pollo - Camarón", price: 37000, priceLarge: 49000, desc: "Arroz al wok con salsa de la casa, verduras salteadas, pollo y camarón al mejor estilo costeño." },
      { name: "Pollo - Cerdo", price: 32000, priceLarge: 45000, desc: "Arroz al wok con salsa de la casa, verduras salteadas, pollo y cerdo al mejor estilo costeño." },
      { name: "Arroz Happy Wok Full", price: 39000, priceLarge: 52000, img: fotoFull, desc: "Arroz al wok con queso frito, pollo, chorizo artesanal, plátano maduro, mix de verduras y salsa de la casa." },
      { name: "Chino Especial Happy", price: 34000, priceLarge: 47000, desc: "Arroz frito al wok con camarón, cerdo, pollo, jamón, raíces chinas, cebollín y salsa de la casa." },
      { name: "Chino con Pollo", price: 31000, priceLarge: 43000, desc: "Arroz frito al wok con pollo, raíces chinas, cebollín y salsa de la casa." },
      { name: "Chino Pollo - Cerdo", price: 33000, priceLarge: 46000, desc: "Arroz frito al wok con cerdo, pollo, raíces chinas, cebollín y salsa de la casa." },
      { name: "Chino Lomito", price: 39000, priceLarge: 52000, desc: "Arroz frito al wok con lomito, raíces chinas, cebollín, pimentón verde y rojo en juliana y salsa de la casa." },
      { name: "Chino con Camarón", price: 36000, priceLarge: 47000, desc: "Arroz frito al wok con camarón, raíces chinas, cebollín y salsa de la casa." },
      { name: "Chino de Vegetales", price: 31000, priceLarge: 42000, desc: "Arroz frito al wok con vegetales, raíces chinas, cebollín y salsa de la casa." },
      { name: "Chino Pollo - Camarón", price: 36000, priceLarge: 47000, desc: "Arroz frito al wok con pollo, camarón, raíces chinas, cebollín y salsa de la casa." },
      { name: "Arroz a la Valenciana", price: 30000, priceLarge: 41000, desc: "Arroz frito al wok con jamón, raíces chinas, cebollín, salsa de la casa y pollo apanado." },
    ]),
  },
  {
    id: "ejecutivos", name: "Ejecutivos y Personales", img: catEjecutivos, note: "Con papas a la francesa y gaseosa.",
    items: mk("ejecutivos", [
      { name: "Ejecutivo Happy de la Casa", price: 22000, img: fotoEjecutivo, desc: "Arroz de tu preferencia + un acompañante + papas a la francesa + gaseosa." },
      { name: "Personal Happy de la Casa", img: d_personal, price: 18000, desc: "Arroz de tu preferencia + papas a la francesa + gaseosa." },
      { name: "Valenciana Personal", price: 15000, desc: "Porción personal de Arroz a la Valenciana." },
    ]),
  },
  {
    id: "chop-suey", name: "Chop Suey", img: catChopSuey, note: "Elige tamaño Medio o Grande.",
    items: mk("chop-suey", [
      { name: "Chop Suey Especial", img: d_chop_suey_especial, price: 35000, priceLarge: 47000, desc: "Mix de vegetales salteados al wok con pollo, cerdo y camarones en salsa de ostras y soya." },
      { name: "Chop Suey de Vegetales", img: d_chop_suey_vegetales, price: 29000, priceLarge: 41000, desc: "Mix de vegetales salteados al wok en salsa de ostras y salsa de soya." },
    ]),
  },
  {
    id: "espaguetis", name: "Espaguetis", img: catEspaguetis, note: "Elige tamaño Medio o Grande.",
    items: mk("espaguetis", [
      { name: "Espaguetis Costeño", img: d_espaguetis_costeno, price: 30000, priceLarge: 41000, desc: "Espaguetis con pollo, salchicha ranchera, queso costeño rallado y salsa de la casa." },
      { name: "Espaguetis Chino Especial", img: d_espaguetis_chino, price: 30000, priceLarge: 41000, desc: "Espaguetis con camarón, cerdo, pollo, jamón, raíces chinas, cebollín y salsa de la casa." },
    ]),
  },
  {
    id: "asados", name: "Asados Happy", img: catAsados,
    items: mk("asados", [
      { name: "Pechuga de pollo", img: d_asado_pechuga, price: 29000, desc: "Acompañada de ensalada de la casa y papas a la francesa." },
      { name: "Lomo de cerdo", img: d_asado_lomo_cerdo, price: 32000, desc: ASADO_ACOMP },
      { name: "Churrasco de res", price: 36000, desc: ASADO_ACOMP },
    ]),
  },
  {
    id: "sopas", name: "Sopas Happy", img: catSopas,
    items: mk("sopas", [
      { name: "Sopa de pollo", img: d_sopa_pollo, price: 18000, desc: "Deliciosa sopa de la casa con porción de pollo y arroz." },
      { name: "Sopa de carne", img: d_sopa_carne, price: 18000, desc: "Deliciosa sopa de la casa con porción de carne y arroz." },
    ]),
  },
  {
    id: "infantil", name: "Menú Infantil", img: catInfantil, note: "Con papas a la francesa y juguito de cajita.",
    items: mk("infantil", [
      { name: "Pechuga de pollo", img: d_infantil_pechuga, price: 19000, desc: INFANTIL },
      { name: "Nuggets de pollo", img: d_infantil_nuggets, price: 19000, desc: INFANTIL },
    ]),
  },
  {
    id: "bebidas", name: "Bebidas", img: catBebidas,
    items: mk("bebidas", [
      { name: "Jugo natural de corozo", img: d_jugo_corozo, price: 7000 },
      { name: "Jugo natural de fresa", img: d_jugo_fresa, price: 7000 },
      { name: "Jugo natural de maracuyá", price: 7000 },
      { name: "Jugo natural de lulo", price: 7000 },
      { name: "Jugo natural de mora", price: 7000 },
      { name: "Limonada cerezada", price: 8000 },
      { name: "Limonada", price: 7000 },
      { name: "Gaseosa personal", price: 4500 },
      { name: "Gaseosa 1.5 L", price: 8000 },
      { name: "Agua", price: 3000 },
      { name: "Soda", price: 4500 },
      { name: "Soda frutal frutos rojos", price: 15000 },
      { name: "Soda frutal frutos amarillos", price: 15000 },
      { name: "Cerveza Águila Negra", price: 6000 },
      { name: "Cerveza Coronita", price: 6000 },
      { name: "Vaso michelado", price: 2000, desc: "Adición para tu cerveza." },
    ]),
  },
];

export const SEDES = [
  {
    id: "barranquilla",
    name: "Barranquilla",
    region: "Atlántico",
    address: "Carrera 27 # 46-20",
    whatsapp: "573203056948",
    phoneLabel: "320 305 6948",
    principal: true,
    map: "https://www.google.com/maps/search/?api=1&query=Carrera+27+%2346-20+Barranquilla+Atl%C3%A1ntico",
  },
] as const;

export const HOURS = "Todos los días · 10:00 a. m. – 8:00 p. m.";
export const SLOGAN = "Sabemos lo que te hará feliz";

export const WA_GREETING = "¡Hola Happy Wok! 🥘 Quiero hacer un pedido. ¿Me ayudan?";
export const waLink = (num: string) => `https://api.whatsapp.com/send?phone=${num}&text=${encodeURIComponent(WA_GREETING)}`;

export const LINKS = {
  instagram: "https://www.instagram.com/happywokcol/",
};

export const fmt = (n: number) => "$" + n.toLocaleString("es-CO").replace(/,/g, ".");

/** Price for a size; dishes without sizes always use `price`. */
export const priceFor = (i: Pick<MenuItem, "price" | "priceLarge">, size?: Size | "") => (size === "Grande" && i.priceLarge ? i.priceLarge : i.price);
