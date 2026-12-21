import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CookingPot, Instagram, MessageCircle, Moon, ShoppingBag, Sun, Volume2, VolumeX } from "lucide-react";
import logo from "@/assets/logo.png";
import { LINKS, SEDES, SLOGAN, fmt, waLink } from "@/data/menu";
import { useCart } from "@/lib/cart";
import { loadMuted, playCartToggleSound, setMuted } from "@/lib/sfx";

type Theme = "happy" | "dark" | "light";
const SEDE = SEDES[0];

/** Theme (Happy Wok, dark, light) remembered in this browser and shared with the admin panel. */
export function useSiteTheme() {
  const [theme, setTheme] = useState<Theme>("happy");
  useEffect(() => {
    try { const t = localStorage.getItem("hw-theme"); if (t === "happy" || t === "dark" || t === "light") setTheme(t); } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    document.documentElement.dataset["theme"] = theme;
    try { localStorage.setItem("hw-theme", theme); } catch { /* ignore */ }
  }, [theme]);
  return [theme, setTheme] as const;
}

export function Topbar({ page, ordering = true, menuOnly = false }: { page: "home" | "carta"; ordering?: boolean; menuOnly?: boolean }) {
  const [theme, setTheme] = useSiteTheme();
  const [muted, setMute] = useState(false);
  const { count, setOpen } = useCart();
  useEffect(() => { setMute(loadMuted()); }, []);
  const home = page === "home";
  return (
    <div className="topbar">
      {home
        ? <a href="#top" className="top-logo" aria-label="Happy Wok, inicio"><img src={logo} alt="Happy Wok" width={44} height={44} /><span>HAPPY WOK</span></a>
        : <Link to="/" className="top-logo" aria-label="Happy Wok, inicio"><img src={logo} alt="Happy Wok" width={44} height={44} /><span>HAPPY WOK</span></Link>}
      {!menuOnly && (
        <nav className="top-links" aria-label="Secciones">
          <a href={home ? "#arroces" : "/#arroces"}>Arroces</a>
          <a href={home ? "#ejecutivos" : "/#ejecutivos"}>Ejecutivos</a>
          {ordering && <Link to="/carta" className={page === "carta" ? "on" : ""}>Carta</Link>}
          <a href={home ? "#visitanos" : "/#visitanos"}>Ubicación</a>
        </nav>
      )}
      <div className="top-actions">
        <div className="theme-seg" role="group" aria-label="Tema">
          <button className={theme === "happy" ? "on" : ""} onClick={() => setTheme("happy")} title="Tema Happy Wok" aria-label="Tema Happy Wok"><CookingPot size={15} /></button>
          <button className={theme === "dark" ? "on" : ""} onClick={() => setTheme("dark")} title="Tema oscuro" aria-label="Tema oscuro"><Moon size={15} /></button>
          <button className={theme === "light" ? "on" : ""} onClick={() => setTheme("light")} title="Tema claro" aria-label="Tema claro"><Sun size={15} /></button>
        </div>
        <button className="icon-btn ghost hide-xs" onClick={() => { setMuted(!muted); setMute(!muted); }} aria-label={muted ? "Activar sonidos" : "Silenciar sonidos"}>
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        {ordering
          ? <button className="cart-pill" onClick={() => { playCartToggleSound(); setOpen(true); }} aria-label="Ver mi pedido">
              <ShoppingBag size={17} /><span className="hide-xs">Mi pedido</span><em>{count}</em>
            </button>
          : <a className="cart-pill" href={waLink(SEDE.whatsapp)} target="_blank" rel="noopener noreferrer" aria-label="Pedir por WhatsApp">
              <MessageCircle size={17} /><span className="hide-xs">Pedir</span>
            </a>}
      </div>
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="hw-foot">
      <div className="hw-wrap hw-foot-row">
        <div className="hw-foot-brand"><img src={logo} alt="Happy Wok" width={64} height={64} loading="lazy" /><div><b>HAPPY WOK</b><span>Arroces y Wok · Asados</span></div></div>
        <p className="hw-foot-slogan">“{SLOGAN}”</p>
        <div className="social">
          <a href={LINKS.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram de Happy Wok"><Instagram /></a>
          <a href={waLink(SEDE.whatsapp)} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp de Happy Wok"><MessageCircle /></a>
        </div>
      </div>
      <div className="hw-wrap hw-foot-legal">
        <p>Precios en pesos colombianos · Carta vigente · El domicilio se confirma por WhatsApp</p>
        <p>© 2026 Happy Wok · Arroces y Wok - Todos los derechos reservados. · Sitio desarrollado por <a className="foot-link" href="https://www.xatrix.co/" target="_blank" rel="noopener noreferrer">Xatrix.co</a></p>
      </div>
      <div className="hw-foot-big" aria-hidden>HAPPY WOK · HAPPY WOK</div>
    </footer>
  );
}

export function FloatCart() {
  const { count, total, setOpen } = useCart();
  if (count === 0) return null;
  return (
    <button className="floatcart" onClick={() => { playCartToggleSound(); setOpen(true); }}>
      <ShoppingBag size={18} /> Ver pedido ({count}) · {fmt(total)}
    </button>
  );
}
