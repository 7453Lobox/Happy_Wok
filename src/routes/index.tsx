import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import fotoFuego from "@/assets/photos/paso-01-fuego.webp";
import { useQuery } from "@tanstack/react-query";
import { publicMenu } from "@/lib/menu-merge";
import { menuRowsQuery } from "@/lib/menu-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowRight, Clock3, Flame, Instagram, MapPin, MessageCircle, Plus } from "lucide-react";
import fotoQueso from "@/assets/photos/queso.webp";
import fotoCombo from "@/assets/photos/combo.webp";
import fotoBowl from "@/assets/photos/lomito.webp";
import fotoFachada from "@/assets/photos/fachada.webp";
import {
  MENU as BASE_MENU, PROTEIN_OPTIONS, RICE_OPTIONS, SIDE_OPTIONS, SIZES,
  fmt, priceFor, sideLabel, type Category, type MenuItem, type Size,
} from "@/data/menu";
import { brandFrom, brandInfo, brandLogoUrl, sloganLines, type Brand } from "@/lib/brand";
import { useBrand } from "@/lib/brand-context";
import { CartProvider, useCart } from "@/lib/cart";
import { Reveal } from "@/components/site/Reveal";
import { ItemSheet } from "@/components/site/ItemSheet";
import { CartDrawer } from "@/components/site/CartDrawer";
import { playAddToCartSound, playClickSound } from "@/lib/sfx";
import { ItemRow } from "@/components/site/Carta";
import { FloatCart, SiteFooter, Topbar } from "@/components/site/SiteChrome";
import { useScrollFx } from "@/lib/scroll-fx";


const SITE = "https://happywok.xatrix.co/";

const DAY_EN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const jsonLd = (b: Brand) => {
  const info = brandInfo(b);
  return {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: b.name,
    slogan: b.slogan,
    servesCuisine: ["Arroces al wok", "Asados", "Chop suey", "Comida china-costeña"],
    priceRange: "$$",
    telephone: info.phone.startsWith("+") ? info.phone : `+57 ${info.phone}`,
    url: SITE,
    hasMenu: SITE,
    image: `${SITE}${brandLogoUrl(b, "/favicon.png").slice(1)}`,
    sameAs: [info.instagram, info.facebook, info.tiktok].filter(Boolean),
    openingHoursSpecification: [{ "@type": "OpeningHoursSpecification", dayOfWeek: b.days.map((d) => DAY_EN[d]), opens: b.open, closes: b.close }],
    address: { "@type": "PostalAddress", streetAddress: b.address, addressLocality: b.city, addressRegion: b.region, addressCountry: "CO" },
  };
};

export const Route = createFileRoute("/")({
  loader: async ({ context }) => {
    const d = await context.queryClient.ensureQueryData(menuRowsQuery).catch(() => ({ rows: [], stock: {}, siteMode: "full" as const, pos: { tips: false, tipOptions: [5, 10] } }));
    // "Solo menú": the home page is the menu itself.
    if (d.siteMode === "menu") throw redirect({ to: "/carta" });
    return d;
  },
  head: ({ matches }) => {
    const b = brandFrom(matches), info = brandInfo(b);
    return {
    meta: [
      { title: info.title },
      { name: "description", content: `Arroces al wok en tamaño Medio o Grande, ejecutivos, chop suey, asados y sopas. ${b.address}, ${b.city}. Pide por WhatsApp al ${info.phone}.` },
      { property: "og:title", content: `${b.name} · "${b.slogan}"` },
      { property: "og:description", content: `Mira la carta de ${b.name} y haz tu pedido por WhatsApp.` },
      { property: "og:type", content: "website" },
      { property: "og:url", content: SITE },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: SITE }],
    scripts: [{ type: "application/ld+json", children: JSON.stringify(jsonLd(b)).replace(/</g, "\\u003c") }],
    };
  },
  component: Page,
});

type Theme = "happy" | "dark" | "light";
type Sel = { item: MenuItem; cat: Category; size?: Size | undefined } | null;

function Page() {
  return (
    <CartProvider>
      <Site />
    </CartProvider>
  );
}

const priceLabel = (i: MenuItem) => (i.priceLarge ? `${fmt(i.price)} · ${fmt(i.priceLarge)}` : fmt(i.price));

function Site() {
  const initialMenu = Route.useLoaderData();
  const { data: menuData } = useQuery({ ...menuRowsQuery, initialData: initialMenu });
  const MENU = useMemo(() => publicMenu(BASE_MENU, menuData?.rows ?? [], menuData?.stock), [menuData]);
  const [sel, setSel] = useState<Sel>(null);
  useScrollFx();

  useEffect(() => {
    try { history.scrollRestoration = "manual"; } catch { /* ignore */ }
    if (!location.hash) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    else setTimeout(() => document.getElementById(location.hash.slice(1))?.scrollIntoView(), 300);
  }, []);

  const arroces = MENU.find((c) => c.id === "arroces");
  const ejecutivos = MENU.find((c) => c.id === "ejecutivos");
  // "Solo landing": the page presents the restaurant; orders go through WhatsApp, with no cart or menu page.
  const ordering = menuData?.siteMode !== "landing";
  const openItem = (cat: Category, item: MenuItem, size?: Size) => { if (ordering && !item.soldOut) { playClickSound(); setSel({ item, cat, size }); } };

  return (
    <>
      <Topbar page="home" ordering={ordering} />
      <Hero ordering={ordering} />
      <Marquee />
      {/* Pinned sections sit in a wrapper so the scroll library's extra pin container never confuses React when leaving the page. */}
      <div className="pin-host"><Steps /></div>
      <Expand onOrder={() => document.getElementById("arroces")?.scrollIntoView({ behavior: "smooth" })} />
      {arroces && <div className="pin-host"><RiceRail cat={arroces} onOpen={openItem} ordering={ordering} /></div>}
      {ejecutivos && <Ejecutivos cat={ejecutivos} onOpen={openItem} ordering={ordering} />}
      <Visit />
      <SiteFooter />
      {ordering && <FloatCart />}
      {ordering && <ItemSheet item={sel?.item ?? null} cat={sel?.cat ?? null} size={sel?.size} onClose={() => setSel(null)} />}
      {ordering && <CartDrawer />}
    </>
  );
}

/* ---------------- HERO · parallax ---------------- */
/** The Happy Wok logo smile (traced from the brand artwork), drawn in the theme's red. */
function Smile() {
  return (
    <svg className="hw-smile" viewBox="0 0 780 230" aria-hidden>
      <path d="M366 224 C362 223 358 223 356 223 C354 222 350 222 349 222 C347 222 344 222 343 221 C334 220 332 220 329 220 C328 219 325 219 323 218 C321 218 319 218 318 218 C317 217 315 217 315 217 C314 217 313 217 312 216 C311 216 309 216 307 216 C306 215 304 215 302 214 C301 214 299 214 298 214 C297 213 295 213 294 212 C293 212 292 212 292 212 C291 212 290 212 290 212 C289 211 287 211 286 210 C284 210 283 210 279 208 C277 208 276 208 272 206 C271 206 269 206 269 206 C268 205 265 204 262 203 C255 201 254 201 251 200 C250 199 249 199 248 198 C248 198 246 198 246 198 C242 196 239 195 238 194 C237 194 236 194 234 193 C230 192 219 187 216 185 C206 181 199 177 192 173 C187 170 186 170 184 169 C182 168 181 167 180 167 C180 167 179 166 179 166 C179 166 164 157 161 155 C158 153 156 152 150 148 C146 145 141 142 140 141 C138 140 136 138 134 137 C128 133 116 124 111 120 C110 118 108 117 108 117 C107 116 105 115 104 114 C103 113 101 111 100 110 C99 110 98 109 98 109 C98 108 97 107 95 106 C94 106 93 104 92 104 C88 100 83 95 82 95 C82 94 79 92 76 89 C66 80 54 67 47 59 C46 57 44 56 44 56 C44 56 38 49 36 46 C35 45 34 45 32 47 C30 50 26 55 24 60 C24 61 24 62 24 62 C23 63 23 64 23 64 C21 71 18 74 13 73 C6 72 4 57 9 42 C10 40 10 38 11 37 C11 37 11 36 12 35 C12 34 13 33 13 33 C13 32 14 32 14 31 C17 26 26 17 31 14 C32 14 32 13 33 13 C37 10 46 8 52 7 C69 5 82 11 78 19 C77 22 75 23 69 24 C65 25 58 28 56 29 C55 29 54 29 54 30 C53 30 52 31 51 31 C51 31 50 32 50 32 C48 33 47 34 47 34 C47 35 58 46 68 55 C70 57 72 59 73 60 C74 61 83 68 86 71 C87 71 90 74 94 77 C97 80 100 82 101 82 C102 84 120 97 123 99 C124 99 126 101 127 102 C130 104 139 110 140 110 C140 110 141 111 142 111 C143 112 144 113 144 113 C148 116 164 125 164 125 C165 125 165 126 166 126 C166 126 167 127 168 127 C170 128 171 129 175 131 C182 135 198 143 206 146 C206 147 208 147 209 148 C210 148 213 150 217 151 C221 153 224 154 224 154 C225 155 226 155 227 156 C228 156 229 156 230 156 C231 157 235 159 237 160 C238 160 239 160 239 160 C240 161 241 161 241 161 C242 161 243 162 244 162 C245 162 248 163 250 164 C252 164 254 165 254 166 C255 166 256 166 256 166 C256 166 257 166 257 166 C258 167 259 167 260 168 C262 168 263 168 264 168 C265 169 266 169 267 170 C268 170 270 170 270 170 C272 171 275 172 278 172 C279 173 281 173 282 174 C283 174 284 174 285 174 C285 175 286 175 287 175 C288 175 289 175 290 176 C297 177 304 179 313 180 C356 188 397 189 440 184 C448 184 451 183 461 181 C466 181 473 179 476 178 C478 178 480 178 481 178 C487 176 494 174 498 174 C499 173 501 173 502 172 C503 172 505 172 506 172 C507 171 508 171 509 170 C512 170 514 169 516 168 C517 168 518 168 519 168 C520 167 522 167 522 166 C523 166 524 166 525 166 C526 165 528 165 528 164 C529 164 530 164 531 164 C533 163 535 162 537 162 C538 161 538 161 538 161 C539 161 540 161 540 160 C541 160 543 159 546 158 C546 158 547 158 548 158 C548 157 550 157 550 156 C551 156 552 156 553 156 C553 155 555 155 556 154 C558 153 560 153 560 152 C561 152 562 152 562 152 C563 151 564 151 565 150 C566 150 567 150 567 150 C570 148 576 146 582 143 C593 138 600 134 610 128 C613 127 613 127 614 126 C615 126 615 125 616 125 C616 125 624 120 625 120 C627 118 635 113 636 113 C637 112 655 100 659 97 C660 96 662 95 664 94 C669 91 688 76 689 75 C689 74 691 73 694 71 C696 69 710 57 710 57 C710 57 712 55 714 53 C716 51 721 46 725 42 C729 38 732 35 733 35 C733 35 733 34 731 32 C729 31 723 28 722 28 C722 28 722 28 721 28 C721 27 721 27 720 27 C719 27 718 27 718 26 C716 26 708 24 708 24 C705 24 701 20 701 17 C701 10 709 6 722 6 C742 6 759 18 768 36 C775 49 776 66 770 71 C766 76 759 73 757 65 C757 64 756 63 756 62 C756 61 755 60 755 59 C754 55 747 45 745 45 C745 45 743 48 740 51 C735 56 732 60 727 66 C725 68 702 91 700 93 C697 96 690 101 690 102 C689 103 686 105 684 106 C683 108 682 109 682 109 C682 109 681 110 680 110 C679 111 677 113 676 114 C675 115 671 118 667 121 C664 124 661 126 660 127 C658 128 642 140 639 142 C638 142 637 144 636 144 C632 147 628 150 625 152 C624 152 622 154 621 154 C620 154 620 155 619 155 C619 155 618 156 618 156 C617 157 604 164 603 165 C602 165 602 166 601 166 C601 166 600 167 600 167 C599 167 598 168 597 168 C596 169 594 170 593 170 C592 171 590 172 588 173 C584 176 568 183 562 186 C559 187 558 188 556 189 C555 189 553 190 552 190 C551 191 550 191 550 192 C549 192 547 192 546 193 C544 194 543 194 542 194 C542 195 540 195 540 196 C539 196 538 196 537 196 C537 197 536 197 536 197 C535 197 534 198 533 198 C532 198 530 199 529 200 C528 200 525 201 523 202 C521 202 519 203 519 203 C518 203 517 204 516 204 C515 204 513 205 513 205 C512 205 511 205 511 206 C510 206 509 206 508 206 C507 207 505 207 504 208 C502 208 496 210 490 212 C489 212 487 212 486 212 C485 213 484 213 484 213 C484 213 482 213 482 214 C481 214 479 214 477 214 C476 215 474 215 472 216 C469 216 466 217 462 218 C461 218 458 218 456 218 C455 219 452 219 450 220 C449 220 446 220 444 220 C442 221 440 221 440 221 C439 221 437 221 435 222 C430 222 423 223 414 224 C405 224 374 224 366 224 Z" />
    </svg>
  );
}

function Hero({ ordering }: { ordering: boolean }) {
  const { name, slogan, address, city, logoSrc, info } = useBrand();
  const lines = sloganLines(slogan);
  return (
    <header className="hw-hero pattern" id="top" data-parallax>
      <span className="ing ing-cheese a" data-speed="0.55" aria-hidden />
      <span className="ing ing-cheese b" data-speed="0.25" aria-hidden />
      <span className="ing ing-ring a" data-speed="0.7" aria-hidden />
      <span className="ing ing-ring b" data-speed="0.35" aria-hidden />
      <span className="ing ing-chorizo" data-speed="0.45" aria-hidden />
      <span className="ing ing-rice a" data-speed="0.3" aria-hidden />
      <span className="ing ing-rice b" data-speed="0.6" aria-hidden />
      <div className="hw-wrap hw-hero-grid">
        <div className="hw-hero-copy">
          <a className="pill-loc" href={info.map} target="_blank" rel="noopener noreferrer"><MapPin size={13} /> {address.replace(/^Carrera\b/, "Cra.")} · {city}</a>
          <h1 className="hw-h1">
            {lines.slice(0, -1).map((l) => <span key={l} className="ln"><span>{l}</span></span>)}
            <span className="ln ln-smile"><span className="red">{lines.at(-1)}<Smile /></span></span>
          </h1>
          <p className="hw-lead">Especialistas en <b>arroces al wok</b> y <b>asados</b>. Porciones generosas, fuego alto y el sabor costeño de siempre, en el local o a domicilio.</p>
          <div className="hw-ctas">
            {ordering
              ? <Link to="/carta" className="btn-fire">Ver la carta <ArrowRight size={17} /></Link>
              : <a href={info.wa()} target="_blank" rel="noopener noreferrer" className="btn-fire">Pedir por WhatsApp <ArrowRight size={17} /></a>}
            <a href={info.wa()} target="_blank" rel="noopener noreferrer" className="btn-ghost"><MessageCircle size={17} /> {info.phone}</a>
          </div>
          <dl className="hw-stats">
            <div><dt>13</dt><dd>arroces al wok</dd></div>
            <div><dt>{info.hoursShort}</dt><dd>{info.days.toLowerCase()}</dd></div>
            <div><dt>Medio · Grande</dt><dd>para ti o para compartir</dd></div>
          </dl>
        </div>
        <div className="hw-plate-wrap" data-speed="-0.08">
          <div className="hw-plate">
            <svg className="hw-plate-text" viewBox="0 0 652 652" aria-hidden>
              <defs><path id="hw-circle" d="M326,326 m-300,0 a300,300 0 1,1 600,0 a300,300 0 1,1 -600,0" /></defs>
              <text><textPath href="#hw-circle">{`ARROCES AL WOK ✦ ASADOS ✦ CHOP SUEY ✦ DOMICILIOS ✦ ${slogan.toUpperCase()} ✦ `}</textPath></text>
            </svg>
            <div className="ring r1" /><div className="ring r2" />
            <div className="hw-plate-photo"><img src={fotoQueso} alt={`Arroz al wok con cubos de queso frito de ${name}`} /></div>
            <img className="hw-plate-logo" src={logoSrc} alt="" aria-hidden width={150} height={150} />
            <div className="hw-badge"><small>Ejecutivos</small><b>$22.000</b><small>con gaseosa</small></div>
          </div>
        </div>
      </div>
    </header>
  );
}

function Marquee() {
  const { info } = useBrand();
  const words = ["Arroces al wok", "Asados", "Chop Suey", "Ejecutivos $22.000", `Domicilios ${info.phone}`];
  return (
    // The clip keeps the tilted strip from making the page wider than the phone screen.
    <div className="hw-marq-clip" aria-hidden>
      <div className="hw-marq">
        <div data-marquee>
          <div className="hw-marq-run">
            {[0, 1, 2].map((k) => words.map((w) => <span key={`${k}-${w}`}>{w}<i>✦</i></span>))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- PINNED · steps ---------------- */
const STEPS = [
  { n: "01", t: "Fuego alto", d: "El wok se calienta al máximo para sellar cada grano y darle ese toque ahumado.", img: fotoFuego as string | null },
  { n: "02", t: "Salteado al momento", d: "Chorizo artesanal, pollo, cerdo, plátano maduro y la salsa de la casa, todo junto en el wok.", img: fotoCombo },
  { n: "03", t: "Servido generoso", d: "Medio para ti, Grande para compartir. Siempre bien cargado.", img: fotoQueso },
];

function Steps() {
  const { name } = useBrand();
  return (
    <section className="hw-steps" data-steps data-count={STEPS.length} data-step="0" aria-labelledby="steps-title">
      <div className="hw-wrap hw-steps-grid">
        <div>
          <Reveal><span className="eyebrow">Así nace un {name}</span></Reveal>
          <Reveal delay={80}><h2 className="hw-h2" id="steps-title">Fuego alto,<br />sabor de casa.</h2></Reveal>
          <ol className="hw-step-list">
            {STEPS.map((s, i) => (
              <li key={s.n} className="hw-step" data-i={i}>
                <b>{s.n}</b>
                <div>
                  <h3>{s.t}</h3>
                  <p>{s.d}</p>
                  <div className="hw-step-photo-m">{s.img ? <img src={s.img} alt="" loading="lazy" /> : <FlameArt />}</div>
                </div>
              </li>
            ))}
          </ol>
          <div className="hw-step-progress" aria-hidden><i /></div>
        </div>
        <div className="hw-stage" aria-hidden>
          {STEPS.map((s, i) => (
            <div key={s.n} className="hw-stage-slide" data-i={i}>
              {s.img ? <img src={s.img} alt="" loading="lazy" /> : <FlameArt />}
              <div className="hw-stage-cap"><span>{s.n}</span><h3>{s.t}</h3></div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FlameArt() {
  return (
    <div className="flame-art">
      <svg viewBox="0 0 400 300" aria-hidden>
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M90 150h220a110 80 0 0 1-220 0z" stroke="#FAF6EF" strokeWidth="9" />
          <path d="M310 154l66-34" stroke="#FAF6EF" strokeWidth="9" />
          <path d="M150 262c-10-26 14-30 6-52 22 14 24 32 18 46M200 270c-14-34 18-42 6-74 30 20 34 46 24 66M252 262c-8-22 12-26 6-44 18 12 20 28 14 40" stroke="#D4A017" strokeWidth="8" />
          <path d="M160 120c-14-18 14-24 0-46M200 116c-14-18 14-24 0-46M240 120c-14-18 14-24 0-46" stroke="#FAF6EF" strokeOpacity=".55" strokeWidth="7" />
        </g>
      </svg>
    </div>
  );
}

/* ---------------- EXPAND ---------------- */
function Expand({ onOrder }: { onOrder: () => void }) {
  return (
    <section className="hw-expand" aria-labelledby="expand-title">
      <div className="hw-expand-frame" data-expand>
        <img data-expand-img src={fotoBowl} alt="Bowl de arroz al wok con carne, queso frito y plátano maduro" loading="lazy" />
        <div className="hw-expand-txt">
          <span className="eyebrow gold">Para compartir</span>
          <h2 id="expand-title">Porciones que<br />se <em>comparten.</em></h2>
          <p>Arroces bien cargados de carne, queso frito y plátano maduro, salteados al momento. En tamaño Grande alcanzan para toda la mesa.</p>
          <button className="btn-fire" onClick={onOrder}>Ver arroces al wok <ArrowRight size={17} /></button>
        </div>
      </div>
    </section>
  );
}

/* ---------------- HORIZONTAL · rice rail ---------------- */
const ART = ["red", "gold", "ink"] as const;

function RiceRail({ cat, onOpen, ordering }: { cat: Category; onOpen: (c: Category, i: MenuItem, s?: Size) => void; ordering: boolean }) {
  return (
    <section className="hw-rail" id="arroces" data-rail aria-labelledby="rail-title">
      <div className="hw-wrap hw-rail-head">
        <div>
          <span className="eyebrow gold">La especialidad</span>
          <h2 className="hw-h2" id="rail-title">Arroz Happy al Wok</h2>
          <p className="hw-rail-sub">{cat.items.length} arroces · elige Medio o Grande</p>
        </div>
        <div className="hw-rail-hint" aria-hidden><span data-rail-count>01</span> / {String(cat.items.length).padStart(2, "0")}<i><b data-rail-bar /></i></div>
      </div>
      <div className="hw-track" data-track>
        {cat.items.map((it, k) => <RiceCard key={it.id} item={it} n={k + 1} art={ART[k % 3]!} ordering={ordering} onOpen={(s) => onOpen(cat, it, s)} />)}
      </div>
    </section>
  );
}

function RiceCard({ item, n, art, onOpen, ordering }: { item: MenuItem; n: number; art: (typeof ART)[number]; onOpen: (s?: Size) => void; ordering: boolean }) {
  const [size, setSize] = useState<Size>("Medio");
  const sized = !!item.priceLarge;
  return (
    <article className={`rcard ${item.soldOut ? "sold" : ""}`}>
      <button className={`rcard-top ${item.img ? "photo" : `art-${art}`}`} onClick={() => onOpen(sized ? size : undefined)} disabled={item.soldOut || !ordering} aria-label={`Ver ${item.name}`}>
        {item.img ? <img src={item.img} alt="" loading="lazy" /> : <WokIcon />}
        <span className="rcard-n">{String(n).padStart(2, "0")}</span>
        {item.soldOut ? <span className="rcard-chip sold">Agotado hoy</span> : item.tag && <span className="rcard-chip">{item.tag}</span>}
      </button>
      <div className="rcard-body">
        <h3>{item.name}</h3>
        {item.desc && <p>{item.desc}</p>}
        {sized && (
          <div className="sz" role="group" aria-label={`Tamaño de ${item.name}`}>
            {SIZES.map((s) => <button key={s} className={size === s ? "on" : ""} aria-pressed={size === s} onClick={() => { playClickSound(); setSize(s); }}>{s}</button>)}
          </div>
        )}
        <div className="rcard-foot">
          <b>{fmt(priceFor(item, sized ? size : ""))}</b>
          {ordering && <button className="add" onClick={() => onOpen(sized ? size : undefined)} disabled={item.soldOut} aria-label={`Agregar ${item.name}`}><Plus size={20} /></button>}
        </div>
      </div>
    </article>
  );
}

function WokIcon() {
  return (
    <svg className="wok-ico" viewBox="0 0 190 150" aria-hidden>
      <g fill="none" strokeWidth="6" strokeLinecap="round"><path d="M20 70h130a65 50 0 0 1-130 0z" /><path d="M150 72l34-18" /><path d="M70 52c-8-12 8-16 0-30M95 52c-8-12 8-16 0-30M120 52c-8-12 8-16 0-30" /></g>
    </svg>
  );
}

/* ---------------- EJECUTIVOS · reveal + inline configurator ---------------- */
function Ejecutivos({ cat, onOpen, ordering }: { cat: Category; onOpen: (c: Category, i: MenuItem) => void; ordering: boolean }) {
  const exec = cat.items.find((i) => i.id === "ejecutivos-ejecutivo-happy-de-la-casa");
  const personal = cat.items.find((i) => i.id === "ejecutivos-personal-happy-de-la-casa");
  const valenciana = cat.items.find((i) => i.id === "ejecutivos-valenciana-personal");
  const others = cat.items.filter((i) => i !== exec && i !== personal && i !== valenciana);
  return (
    <section className="hw-sec" id="ejecutivos" aria-labelledby="exec-title">
      <div className="hw-wrap">
        <Reveal><span className="eyebrow">Almuerzo resuelto</span></Reveal>
        <Reveal delay={80}><h2 className="hw-h2" id="exec-title">Arma tu ejecutivo.</h2></Reveal>
        <div className="hw-exec">
          {exec && <Reveal kind="card"><ComboCard item={exec} withSide tone="red" ordering={ordering} /></Reveal>}
          {personal && (
            <Reveal kind="card" delay={120}>
              <ComboCard item={personal} tone="white" ordering={ordering}>
                {valenciana && (
                  <button className="exec-extra" onClick={() => onOpen(cat, valenciana)} disabled={valenciana.soldOut || !ordering}>
                    <div><span className="eyebrow">También</span><b>{valenciana.name}</b><small>{valenciana.soldOut ? "Agotado hoy" : valenciana.desc}</small></div>
                    <strong>{fmt(valenciana.price)}</strong>
                  </button>
                )}
              </ComboCard>
            </Reveal>
          )}
        </div>
        {others.length > 0 && (
          <div className="items mt-4">{others.map((it) => <ItemRow key={it.id} item={it} onClick={() => onOpen(cat, it)} />)}</div>
        )}
      </div>
    </section>
  );
}

function ComboCard({ item, withSide = false, tone, ordering, children }: { item: MenuItem; withSide?: boolean; tone: "red" | "white"; ordering: boolean; children?: React.ReactNode }) {
  const { add } = useCart();
  const { name, info } = useBrand();
  const [rice, setRice] = useState("");
  const [side, setSide] = useState("");
  const [protein, setProtein] = useState<string>(PROTEIN_OPTIONS[0]);
  const pick = (fn: () => void) => { playClickSound(); fn(); };
  const summary = [rice && `Arroz ${rice}`, withSide && side && sideLabel(side, protein)].filter(Boolean).join(" + ");
  const submit = () => {
    if (item.soldOut) return;
    if (!rice) { toast.error("Elige tu arroz"); return; }
    if (withSide && !side) { toast.error("Elige tu acompañante"); return; }
    add({ itemId: item.id, name: item.name, size: "", basePrice: item.price, qty: 1, addons: [], sauces: [rice], friesSauces: withSide ? [sideLabel(side, protein)] : [] });
    playAddToCartSound();
    toast.success(`${item.name} agregado`, { description: summary });
    setRice(""); setSide("");
  };
  return (
    <div className={`exec-card ${tone} ${item.soldOut ? "sold" : ""}`}>
      {tone === "red" && <WokIcon />}
      <span className="exec-price">{fmt(item.price)}</span>
      <h3>{item.name}</h3>
      <p className="exec-sub">{item.desc}</p>
      <div className="exec-lbl">{withSide ? "1 · " : ""}Elige tu arroz</div>
      <div className="exec-chips">
        {RICE_OPTIONS.map((r) => <button key={r} className={rice === r ? "on" : ""} aria-pressed={rice === r} onClick={() => pick(() => setRice(r))}>{r}</button>)}
      </div>
      {withSide && (
        <>
          <div className="exec-lbl">2 · Elige tu acompañante</div>
          <div className="exec-chips">
            {SIDE_OPTIONS.map((s) => <button key={s} className={side === s ? "on" : ""} aria-pressed={side === s} onClick={() => pick(() => setSide(s))}>{s}</button>)}
          </div>
          <div className="exec-chips mt-3">
            {PROTEIN_OPTIONS.map((p) => <button key={p} className={protein === p ? "on" : ""} aria-pressed={protein === p} onClick={() => pick(() => setProtein(p))}>{p}</button>)}
          </div>
        </>
      )}
      {children}
      <div className="exec-cta">
        <div className="exec-sum"><b>{summary || (withSide ? "Elige arroz y acompañante" : "Elige tu arroz")}</b><span>con papas y gaseosa</span></div>
        {ordering
          ? <button className="exec-add" onClick={submit} disabled={item.soldOut}>{item.soldOut ? "Agotado hoy" : `Agregar · ${fmt(item.price)}`}</button>
          : <a className="exec-add" href={info.wa(`¡Hola ${name}! 🥘 Quiero pedir un ${item.name}${summary ? `: ${summary}` : ""}.`)} target="_blank" rel="noopener noreferrer">Pedir por WhatsApp</a>}
      </div>
    </div>
  );
}

/* ---------------- VISIT ---------------- */
function Visit() {
  const { name, address, city, region, instagram, info } = useBrand();
  return (
    <section className="hw-sec hw-visit" id="visitanos" aria-labelledby="visit-title">
      <div className="hw-wrap">
        <Reveal><span className="eyebrow">Visítanos</span></Reveal>
        <Reveal delay={80}><h2 className="hw-h2" id="visit-title">Te esperamos en {city}.</h2></Reveal>
        <div className="hw-visit-grid">
          <Reveal kind="photo" className="hw-facade">
            <img data-drift src={fotoFachada} alt={`Fachada de ${name} en ${address}, ${city}`} loading="lazy" />
          </Reveal>
          <Reveal kind="card" delay={120} className="hw-info">
            <ul>
              <li><i><MapPin size={20} /></i><div><small>Dirección</small><p>{[address, city, region].filter(Boolean).join(", ")}</p></div></li>
              <li><i><Clock3 size={20} /></i><div><small>Horario</small><p>{info.hours}</p></div></li>
              <li><i><MessageCircle size={20} /></i><div><small>Domicilios · WhatsApp</small><p>{info.phone}</p></div></li>
              {instagram && <li><i><Instagram size={20} /></i><div><small>Instagram</small><p>@{instagram}</p></div></li>}
            </ul>
            <div className="hw-info-actions">
              <a className="btn-fire" href={info.map} target="_blank" rel="noopener noreferrer"><MapPin size={17} /> Cómo llegar</a>
              <a className="btn-wa" href={info.wa()} target="_blank" rel="noopener noreferrer"><Flame size={17} /> Pedir por WhatsApp</a>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
