import { useEffect, useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { fmt, type Category, type MenuItem } from "@/data/menu";
import { Reveal } from "@/components/site/Reveal";

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/* ---------------- CARTA ---------------- */
export function ItemRow({ item, onClick }: { item: MenuItem; onClick: () => void }) {
  return (
    <button className={`item ${item.soldOut ? "sold" : ""}`} disabled={item.soldOut} onClick={onClick}>
      {item.img && <img className="item-thumb" src={item.img} alt="" loading="lazy" />}
      <div className="item-main">
        <div className="item-head">
          <span className="item-name">{item.name}</span>
          {item.soldOut ? <span className="item-tag sold-tag">Agotado</span> : item.tag && <span className="item-tag">{item.tag}</span>}
        </div>
        {item.desc && <p className="item-desc">{item.desc}</p>}
        {item.priceLarge && <p className="item-sizes">Medio {fmt(item.price)} · Grande {fmt(item.priceLarge)}</p>}
      </div>
      <div className="item-side">
        <span className="item-price">{item.priceLarge ? `desde ${fmt(item.price)}` : fmt(item.price)}</span>
        {!item.soldOut && <span className="item-add" aria-hidden><Plus size={16} /></span>}
      </div>
    </button>
  );
}

export function Carta({ menu, onOpen }: { menu: Category[]; onOpen: (c: Category, i: MenuItem) => void }) {
  const [q, setQ] = useState("");
  const [openCat, setOpenCat] = useState<string | null>(null);
  const [active, setActive] = useState(menu[0]?.id ?? "");
  const [tick, setTick] = useState(0);
  const searching = q.trim() !== "";
  const isOpen = (id: string) => searching || openCat === id;
  const toggle = (id: string) => setOpenCat((p) => (p === id ? null : id));
  const openAndShow = (id: string) => { setOpenCat(id); setActive(id); setTick((n) => n + 1); };

  // A link such as /carta#cat-arroces opens that category directly.
  useEffect(() => {
    const id = location.hash.startsWith("#cat-") ? location.hash.slice(5) : "";
    if (id && menu.some((c) => c.id === id)) openAndShow(id);
    // "Tu pedido" sends here the category of its suggestion.
    const show = (e: Event) => { setQ(""); openAndShow((e as CustomEvent<string>).detail); };
    addEventListener("hw-open-cat", show);
    return () => removeEventListener("hw-open-cat", show);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const t = norm(q.trim());
    const withItems = menu.filter((c) => c.items.length);
    if (!t) return withItems;
    return withItems.map((c) => ({ ...c, items: c.items.filter((i) => norm(`${i.name} ${i.desc ?? ""} ${c.name}`).includes(t)) })).filter((c) => c.items.length);
  }, [q, menu]);

  // Bring an opened category to the top of the screen, below the sticky bars.
  useEffect(() => {
    if (!openCat || searching) return;
    const go = () => {
      const el = document.getElementById(`cat-${openCat}`);
      if (!el) return;
      const top = (document.querySelector<HTMLElement>(".topbar")?.offsetHeight ?? 60) + 14;
      const tools = document.querySelector<HTMLElement>(".sticky-tools")?.offsetHeight ?? 0;
      scrollTo({ top: el.getBoundingClientRect().top + scrollY - top - tools - 4, behavior: "smooth" });
    };
    const t = [setTimeout(go, 520), setTimeout(go, 1300)];
    return () => t.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCat, tick]);

  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id.replace("cat-", ""))), { rootMargin: "-45% 0px -50% 0px" });
    filtered.forEach((c) => { const el = document.getElementById(`cat-${c.id}`); if (el) io.observe(el); });
    return () => io.disconnect();
  }, [filtered]);

  useEffect(() => {
    const nav = document.querySelector<HTMLElement>(".catnav");
    const a = nav?.querySelector<HTMLElement>(`button[data-id="${active}"]`);
    if (nav && a) nav.scrollTo({ left: a.offsetLeft - nav.clientWidth / 2 + a.clientWidth / 2, behavior: "smooth" });
  }, [active]);

  return (
    <section id="carta" className="carta">
      <div className="sticky-tools">
        <label className="searchbox">
          <Search size={16} />
          <input type="search" placeholder="Busca: costeño, chop suey, limonada…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar en la carta" />
        </label>
        <nav className="catnav" aria-label="Categorías">
          {filtered.map((c) => <button key={c.id} data-id={c.id} onClick={() => openAndShow(c.id)} className={active === c.id ? "active" : ""}>{c.name}</button>)}
        </nav>
      </div>

      {filtered.length === 0 && <p className="empty">No encontramos ese plato. Prueba con otra palabra.</p>}

      {filtered.map((c) => (
        <section key={c.id} id={`cat-${c.id}`} className="cat">
          <Reveal kind="photo" className="cat-banner">
            <div className="cat-banner-hit" role="button" tabIndex={0} aria-label={`Ver ${c.name}`} onClick={() => toggle(c.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(c.id); } }} />
            <img src={c.img} alt="" loading="lazy" />
            <div className="cat-banner-txt">
              <h3>{c.name}</h3>
              {c.note && <p>{c.note}</p>}
            </div>
            <div className="cat-pills">
              <span className="pill">{c.items.length} {c.id === "bebidas" ? (c.items.length === 1 ? "bebida" : "bebidas") : c.items.length === 1 ? "plato" : "platos"}</span>
              <button type="button" className="pill pill-btn" aria-expanded={isOpen(c.id)} aria-controls={`items-${c.id}`} onClick={() => toggle(c.id)}>{isOpen(c.id) ? "Cerrar ↑" : "Ver menú →"}</button>
            </div>
          </Reveal>
          <div className={`items-wrap ${isOpen(c.id) ? "open" : ""}`} id={`items-${c.id}`}>
            <div className="items-inner">
              <div className="items">
                {c.items.map((it) => <ItemRow key={it.id} item={it} onClick={() => onOpen(c, it)} />)}
              </div>
            </div>
          </div>
        </section>
      ))}
    </section>
  );
}

