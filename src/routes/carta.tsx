import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Clock3, MapPin, MessageCircle } from "lucide-react";
import { HOURS, MENU as BASE_MENU, SEDES, waLink, type Category, type MenuItem } from "@/data/menu";
import { publicMenu } from "@/lib/menu-merge";
import { menuRowsQuery } from "@/lib/menu-query";
import { CartProvider } from "@/lib/cart";
import { playClickSound } from "@/lib/sfx";
import { Carta } from "@/components/site/Carta";
import { ItemSheet } from "@/components/site/ItemSheet";
import { CartDrawer } from "@/components/site/CartDrawer";
import { FloatCart, SiteFooter, Topbar } from "@/components/site/SiteChrome";

const SITE = "https://happywok.xatrix.co/carta";
const SEDE = SEDES[0];

export const Route = createFileRoute("/carta")({
  head: () => ({
    meta: [
      { title: "Carta · Happy Wok · Arroces al wok y asados en Barranquilla" },
      { name: "description", content: "Carta completa de Happy Wok: entradas, 13 arroces al wok en tamaño Medio o Grande, ejecutivos, chop suey, espaguetis, asados, sopas, menú infantil y bebidas. Pide por WhatsApp." },
      { property: "og:title", content: "Carta de Happy Wok" },
      { property: "og:description", content: "Mira la carta completa y arma tu pedido por WhatsApp." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: SITE },
    ],
    links: [{ rel: "canonical", href: SITE }],
  }),
  loader: async ({ context }) => {
    const d = await context.queryClient.ensureQueryData(menuRowsQuery).catch(() => ({ rows: [], stock: {}, siteMode: "full" as const, pos: { tips: false, tipOptions: [5, 10] } }));
    // "Solo landing": there is no menu page, send visitors to the landing.
    if (d.siteMode === "landing") throw redirect({ to: "/" });
    return d;
  },
  component: Page,
});

function Page() {
  return (
    <CartProvider>
      <MenuPage />
    </CartProvider>
  );
}

function MenuPage() {
  const initialMenu = Route.useLoaderData();
  const { data: menuData } = useQuery({ ...menuRowsQuery, initialData: initialMenu });
  const MENU = useMemo(() => publicMenu(BASE_MENU, menuData?.rows ?? [], menuData?.stock), [menuData]);
  const [sel, setSel] = useState<{ item: MenuItem; cat: Category } | null>(null);

  useEffect(() => { if (!location.hash) window.scrollTo({ top: 0, left: 0, behavior: "instant" }); }, []);

  return (
    <>
      <Topbar page="carta" menuOnly={menuData?.siteMode === "menu"} />
      <main className="carta-page pattern">
        <header className="carta-hero">
          <div className="hw-wrap">
            <h1 className="hw-h2">Menú Happy Wok</h1>
            <ul className="carta-facts">
              <li><Clock3 size={15} /> {HOURS}</li>
              <li><MapPin size={15} /> {SEDE.address}, {SEDE.name}</li>
              <li><a href={waLink(SEDE.whatsapp)} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} /> {SEDE.phoneLabel}</a></li>
            </ul>
          </div>
        </header>
        <Carta menu={MENU} onOpen={(cat, item) => { if (!item.soldOut) { playClickSound(); setSel({ item, cat }); } }} />
      </main>
      <SiteFooter />
      <FloatCart />
      <ItemSheet item={sel?.item ?? null} cat={sel?.cat ?? null} onClose={() => setSel(null)} />
      <CartDrawer />
    </>
  );
}
