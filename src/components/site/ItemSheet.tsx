import { useEffect, useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { COMBOS, PROTEIN_OPTIONS, RICE_OPTIONS, SIDE_OPTIONS, SIZES, fmt, priceFor, sideLabel, type Category, type MenuItem, type Size } from "@/data/menu";
import { useCart } from "@/lib/cart";
import { playAddToCartSound, playClickSound } from "@/lib/sfx";

export function ItemSheet({ item, cat, size: initialSize, onClose }: { item: MenuItem | null; cat: Category | null; size?: Size | undefined; onClose: () => void }) {
  const { add } = useCart();
  const [qty, setQty] = useState(1);
  const [size, setSize] = useState<Size>("Medio");
  const [rice, setRice] = useState("");
  const [side, setSide] = useState("");
  const [protein, setProtein] = useState<string>(PROTEIN_OPTIONS[0]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!item) return;
    setQty(1); setSize(initialSize ?? "Medio"); setRice(""); setSide(""); setProtein(PROTEIN_OPTIONS[0]); setNote(""); setError("");
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.body.style.overflow = "hidden";
    addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = ""; removeEventListener("keydown", onKey); };
  }, [item, initialSize, onClose]);

  if (!item || !cat) return null;
  const sized = !!item.priceLarge;
  const combo = COMBOS[item.id];
  const unit = priceFor(item, sized ? size : "");
  const pick = (fn: () => void) => { playClickSound(); setError(""); fn(); };

  const confirm = () => {
    if (item.soldOut) return;
    if (combo && !rice) { setError("Elige tu arroz para continuar."); return; }
    if (combo?.side && !side) { setError("Elige tu acompañante para continuar."); return; }
    add({
      itemId: item.id, name: item.name, size: sized ? size : "", basePrice: unit, qty,
      addons: [],
      sauces: combo ? [rice] : [],
      friesSauces: combo?.side ? [sideLabel(side, protein)] : [],
      note: note.slice(0, 120),
    });
    playAddToCartSound();
    onClose();
  };

  return (
    <div className="overlay" onClick={onClose} role="presentation">
      <div className="sheet" role="dialog" aria-modal="true" aria-label={item.name} onClick={(e) => e.stopPropagation()}>
        <button className="sheet-x" onClick={onClose} aria-label="Cerrar"><X size={18} /></button>
        <div className="sheet-img"><img src={item.img ?? cat.img} alt={item.name} /></div>
        <div className="sheet-body">
          <div className="sheet-cat">{cat.name}{item.serves ? ` · ${item.serves}` : ""}</div>
          <h3 className="sheet-title">{item.name}</h3>
          {item.desc && <p className="sheet-desc">{item.desc}</p>}

          {sized && (
            <fieldset className="opt">
              <legend>Tamaño</legend>
              <div className="seg">
                {SIZES.map((s) => (
                  <button key={s} type="button" className={size === s ? "on" : ""} aria-pressed={size === s} onClick={() => pick(() => setSize(s))}>
                    {s} · {fmt(priceFor(item, s))}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          {combo && (
            <fieldset className="opt">
              <legend>1 · Elige tu arroz <span>obligatorio</span></legend>
              <div className="chips">
                {RICE_OPTIONS.map((r) => (
                  <button key={r} type="button" className={`chip ${rice === r ? "on" : ""}`} aria-pressed={rice === r} onClick={() => pick(() => setRice(r))}>{r}</button>
                ))}
              </div>
            </fieldset>
          )}

          {combo?.side && (
            <>
              <fieldset className="opt">
                <legend>2 · Elige tu acompañante <span>obligatorio</span></legend>
                <div className="chips">
                  {SIDE_OPTIONS.map((s) => (
                    <button key={s} type="button" className={`chip ${side === s ? "on" : ""}`} aria-pressed={side === s} onClick={() => pick(() => setSide(s))}>{s}</button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="opt">
                <legend>3 · ¿Pollo o cerdo?</legend>
                <div className="seg">
                  {PROTEIN_OPTIONS.map((p) => (
                    <button key={p} type="button" className={protein === p ? "on" : ""} aria-pressed={protein === p} onClick={() => pick(() => setProtein(p))}>{p}</button>
                  ))}
                </div>
              </fieldset>
            </>
          )}

          <fieldset className="opt">
            <legend>Nota para la cocina <span>opcional</span></legend>
            <textarea className="field" rows={2} maxLength={120} placeholder="Ej: sin cebollín, poco picante…" value={note} onChange={(e) => setNote(e.target.value)} />
          </fieldset>
          {combo && (rice || side) && (
            <p className="sheet-summary">Tu elección: <b>{[rice && `Arroz ${rice}`, combo.side && side && sideLabel(side, protein)].filter(Boolean).join(" + ")}</b></p>
          )}
          {error && <p className="sheet-error" role="alert">{error}</p>}
        </div>
        <div className="sheet-foot">
          <div className="qty">
            <button onClick={() => { playClickSound(); setQty((q) => Math.max(1, q - 1)); }} aria-label="Menos"><Minus size={16} /></button>
            <span>{qty}</span>
            <button onClick={() => { playClickSound(); setQty((q) => Math.min(30, q + 1)); }} aria-label="Más"><Plus size={16} /></button>
          </div>
          <button className="btn-fire grow" onClick={confirm} disabled={item.soldOut}>{item.soldOut ? "Agotado" : `Agregar · ${fmt(unit * qty)}`}</button>
        </div>
      </div>
    </div>
  );
}
