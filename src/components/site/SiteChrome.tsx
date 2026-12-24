import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CookingPot, Facebook, Instagram, MessageCircle, Moon, Music2, ShoppingBag, Sun, Volume2, VolumeX } from "lucide-react";
import { fmt } from "@/data/menu";
import { useBrand } from "@/lib/brand-context";
import { useCart } from "@/lib/cart";
import { allowed, CONSENT_EVENT, openConsent } from "@/lib/consent";
import { LEGAL_DOCS, LEGAL_SLUGS } from "@/lib/legal";
import { useLegalFlags } from "@/lib/site-context";
import { WhatsAppIcon } from "@/components/site/WhatsAppIcon";
import { loadMuted, playCartToggleSound, setMuted } from "@/lib/sfx";

type Theme = "happy" | "dark" | "light";

/** Theme (brand, dark, light) remembered in this browser and shared with the admin panel. */
export function useSiteTheme() {
  const [theme, setTheme] = useState<Theme>("happy");
  useEffect(() => {
    try { const t = localStorage.getItem("hw-theme"); if (t === "happy" || t === "dark" || t === "light") setTheme(t); } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    document.documentElement.dataset["theme"] = theme;
    // Remembered only with permission; also when the permission is given after choosing the theme.
    const keep = () => { if (allowed("prefs")) try { localStorage.setItem("hw-theme", theme); } catch { /* ignore */ } };
    keep();
    window.addEventListener(CONSENT_EVENT, keep);
    return () => window.removeEventListener(CONSENT_EVENT, keep);
  }, [theme]);
  return [theme, setTheme] as const;
}

export function Topbar({ page, ordering = true, menuOnly = false }: { page: "home" | "carta" | "legal"; ordering?: boolean; menuOnly?: boolean }) {
  const [theme, setTheme] = useSiteTheme();
  const [muted, setMute] = useState(false);
  const { count, setOpen } = useCart();
  useEffect(() => { setMute(loadMuted()); }, []);
  const home = page === "home";
  const { name, logoSrc, info } = useBrand();
  return (
    <div className="topbar">
      {home
        ? <a href="#top" className="top-logo" aria-label={`${name}, inicio`}><img src={logoSrc} alt={name} width={44} height={44} /><span>{info.upper}</span></a>
        : <Link to="/" className="top-logo" aria-label={`${name}, inicio`}><img src={logoSrc} alt={name} width={44} height={44} /><span>{info.upper}</span></Link>}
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
          <button className={theme === "happy" ? "on" : ""} onClick={() => setTheme("happy")} title={`Tema ${name}`} aria-label={`Tema ${name}`}><CookingPot size={15} /></button>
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
          : <a className="cart-pill" href={info.wa()} target="_blank" rel="noopener noreferrer" aria-label="Pedir por WhatsApp">
              <MessageCircle size={17} /><span className="hide-xs">Pedir</span>
            </a>}
      </div>
    </div>
  );
}

export function SiteFooter() {
  const { name, tagline, slogan, logoSrc, info } = useBrand();
  const legal = useLegalFlags();
  return (
    <footer className="hw-foot">
      <div className="hw-wrap hw-foot-row">
        <div className="hw-foot-brand"><img src={logoSrc} alt={name} width={64} height={64} loading="lazy" /><div><b>{info.upper}</b><span>{tagline}</span></div></div>
        <p className="hw-foot-slogan">“{slogan}”</p>
        <div className="social">
          {info.instagram && <a href={info.instagram} target="_blank" rel="noopener noreferrer" aria-label={`Instagram de ${name}`}><Instagram /></a>}
          {info.facebook && <a href={info.facebook} target="_blank" rel="noopener noreferrer" aria-label={`Facebook de ${name}`}><Facebook /></a>}
          {info.tiktok && <a href={info.tiktok} target="_blank" rel="noopener noreferrer" aria-label={`TikTok de ${name}`}><Music2 /></a>}
          <a href={info.wa()} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp de ${name}`}><WhatsAppIcon /></a>
        </div>
      </div>
      {legal.on && (
        <nav className="hw-wrap hw-foot-docs" aria-label="Información legal">
          {LEGAL_SLUGS.map((s) => <Link key={s} to="/legal/$doc" params={{ doc: s }}>{LEGAL_DOCS[s]}</Link>)}
          <button type="button" onClick={openConsent}>Configurar cookies</button>
          <a href="https://www.sic.gov.co" target="_blank" rel="noopener noreferrer">Superintendencia de Industria y Comercio</a>
        </nav>
      )}
      <div className="hw-wrap hw-foot-legal">
        {legal.on && legal.alcohol && <p>Prohíbese el expendio de bebidas embriagantes a menores de edad (Ley 124 de 1994).</p>}
        <p>Precios en pesos colombianos · Carta vigente · El domicilio se confirma por WhatsApp</p>
        <p>© 2026 {[name, info.tagShort].filter(Boolean).join(" · ")} - Todos los derechos reservados. · Sitio desarrollado por <a className="foot-link" href="https://www.xatrix.co/" target="_blank" rel="noopener noreferrer">Xatrix.co</a></p>
      </div>
      <div className="hw-foot-big" aria-hidden>{info.upper} · {info.upper}</div>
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
