import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Minus, Plus, ShoppingBag, Sparkles, Trash2, X } from "lucide-react";
import { uid } from "@/lib/uid";
import { MENU as BASE_MENU, fmt, type MenuItem } from "@/data/menu";
import { publicMenu } from "@/lib/menu-merge";
import { tipFor } from "@/lib/pos";
import { menuRowsQuery } from "@/lib/menu-query";
import { useBrand } from "@/lib/brand-context";
import { useCart } from "@/lib/cart";
import { buildMessage, checkoutSchema, lineName, lineTotal, type Checkout } from "@/lib/order";
import { playCartToggleSound, playClickSound, playOrderSuccessSound } from "@/lib/sfx";
import { submitOrder } from "@/lib/dashboard.functions";
import { allowed } from "@/lib/consent";
import { useLegalFlags } from "@/lib/site-context";
import { appLink, handoff, SENT_EVENT, SENT_KEY, type SentOrder } from "@/lib/wa-handoff";
import { tableFromParam } from "@/lib/qr-url";

type Form = { name: string; phone: string; delivery: "mesa" | "domicilio" | "recoger"; table: string; address: string; payment: "Nequi" | "Bancolombia" | "Efectivo"; cashWith: string; notes: string };
const EMPTY: Form = { name: "", phone: "", delivery: "domicilio", table: "", address: "", payment: "Nequi", cashWith: "", notes: "" };

/** Categories offered as a suggestion in the cart: drinks, and desserts if the menu ever has them. */
const SUGGEST_CATS = /^(bebidas|postres?)$/;
const SUGGEST_DELAY = 2000;

export function CartDrawer() {
  const brand = useBrand();
  const { lines, total, count, setQty, remove, open, setOpen, add, clear } = useCart();
  // Same menu the visitor sees (admin photos, hidden and sold-out dishes), used for thumbnails and suggestions.
  const { data: menuData } = useQuery(menuRowsQuery);
  const menu = useMemo(() => publicMenu(BASE_MENU, menuData?.rows ?? [], menuData?.stock), [menuData]);
  const thumbs = useMemo(() => {
    const m = new Map<string, { img: string; photo: boolean }>();
    for (const c of menu) for (const i of c.items) m.set(i.id, { img: i.img || c.img, photo: !!i.img });
    return m;
  }, [menu]);
  // Voluntary tip (only when the restaurant uses the Caja module).
  const tipsOn = !!menuData?.pos?.tips;
  const tipOptions = menuData?.pos?.tipOptions ?? [5, 10];
  const [tipChoice, setTipChoice] = useState<"none" | number | "other">("none");
  const [tipOther, setTipOther] = useState("");
  const tipAmount = !tipsOn ? 0 : tipChoice === "none" ? 0 : tipChoice === "other" ? Math.min(Math.floor(total / 2), Number(tipOther.replace(/\D/g, "")) || 0) : tipFor(total, tipChoice);
  const tipPercent = tipsOn && typeof tipChoice === "number" ? tipChoice : null;
  const [suggestion, setSuggestion] = useState<(MenuItem & { cat: string }) | null>(null);
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(false);
  const hasDrink = lines.some((l) => SUGGEST_CATS.test(l.itemId.split("-")[0] ?? ""));
  const saveOrder = useServerFn(submitOrder);
  const token = useRef("");
  const [sending, setSending] = useState(false);
  const [step, setStep] = useState<"cart" | "data">("cart");
  const [f, setF] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});

  // Personal data: the customer authorizes it in every order; it is never ticked beforehand.
  const legal = useLegalFlags();
  const [agree, setAgree] = useState(false);
  const [agreeError, setAgreeError] = useState(false);

  useEffect(() => {
    try { const s = localStorage.getItem("hw-client"); if (s) setF((p) => ({ ...p, ...JSON.parse(s) })); } catch { /* ignore */ }
    // Table QR (/carta?mesa=5): the order opens with that table chosen, for this visit.
    try {
      const fromQr = tableFromParam(new URLSearchParams(window.location.search).get("mesa"));
      if (fromQr) sessionStorage.setItem("hw-mesa", fromQr);
      const mesa = tableFromParam(sessionStorage.getItem("hw-mesa"));
      if (mesa) setF((p) => ({ ...p, delivery: "mesa", table: mesa }));
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("keydown", k);
    return () => { document.body.style.overflow = ""; removeEventListener("keydown", k); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Two seconds after opening the cart, suggest any drink or dessert at random if none is in the order yet.
  useEffect(() => {
    if (!open) { setSuggestion(null); setDismissed(false); return; }
    if (step !== "cart" || lines.length === 0 || hasDrink || dismissed || suggestion) return;
    const t = setTimeout(() => {
      const list = menu.filter((c) => SUGGEST_CATS.test(c.id)).flatMap((c) => c.items.map((i) => ({ ...i, cat: c.id }))).filter((i) => !i.soldOut && i.price >= 3000); // cheaper items are extras, such as the michelado glass
      if (list.length) setSuggestion(list[Math.floor(Math.random() * list.length)]!);
    }, SUGGEST_DELAY);
    return () => clearTimeout(t);
  }, [open, step, lines.length, hasDrink, dismissed, suggestion, menu]);
  useEffect(() => { if (hasDrink) setSuggestion(null); }, [hasDrink]);
  const addSuggestion = () => {
    if (!suggestion) return;
    playClickSound();
    add({ itemId: suggestion.id, name: suggestion.name, basePrice: suggestion.price, qty: 1, addons: [] });
    toast.success(`${suggestion.name} agregado`);
    setSuggestion(null);
  };

  /** The suggestion also opens its category in the menu, to see all the drinks or desserts. */
  const goToSuggested = () => {
    if (!suggestion) return;
    const { cat } = suggestion;
    playClickSound(); setOpen(false); setStep("cart");
    if (window.location.pathname === "/carta") window.dispatchEvent(new CustomEvent("hw-open-cat", { detail: cat }));
    else void navigate({ to: "/carta", hash: `cat-${cat}` });
  };

  const close = () => { playCartToggleSound(); setOpen(false); setStep("cart"); };
  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setF((p) => ({ ...p, [k]: v })); setErrors((e) => ({ ...e, [k]: "" })); };

  useEffect(() => { token.current = ""; }, [lines, f, tipAmount]);

  const send = async () => {
    if (sending) return;
    const r = checkoutSchema.safeParse(f);
    const needsConsent = legal.on && !agree;
    setAgreeError(needsConsent);
    if (!r.success) {
      const e: Partial<Record<keyof Form, string>> = {};
      r.error.issues.forEach((i) => { e[String(i.path[0]) as keyof Form] = i.message; });
      setErrors(e);
      return;
    }
    const c: Checkout = r.data;
    if (lines.length === 0 || needsConsent) return;
    setSending(true);
    // Computers: the tab has to be opened during the click, or the browser blocks it.
    const how = handoff(navigator);
    const tab = how === "tab" ? window.open("", "_blank") : null;
    if (tab) { tab.document.title = "WhatsApp"; tab.document.body.textContent = "Registrando tu pedido…"; }
    let opened = false;
    try {
      token.current ||= uid();
      const saved = await saveOrder({ data: { clientToken: token.current, checkout: c, lines, ...(legal.on ? { consent: true } : {}), ...(tipAmount > 0 ? { tip: { percent: tipPercent, amount: tipAmount } } : {}) } });
      if (!saved.ok) { toast.error(saved.error); return; }
      // The order code goes in the message so the till can confirm it arrived by WhatsApp.
      const msg = buildMessage(lines, c, `${brand.city} - ${brand.region}`, new Date(), { brand, code: saved.code, tip: saved.tip ?? tipAmount, tipPercent });
      if (allowed("client")) try { localStorage.setItem("hw-client", JSON.stringify({ name: c.name, phone: c.phone, address: c.address })); } catch { /* ignore */ }
      playOrderSuccessSound();
      // Order registered: empty cart, back to the start, and a notice with the order number (OrderSent).
      const url = brand.info.wa(msg);
      clear(); setOpen(false); setStep("cart"); token.current = "";
      try { localStorage.setItem("hw-cart-v1", "[]"); sessionStorage.setItem(SENT_KEY, JSON.stringify({ code: saved.code, url, at: Date.now() } satisfies SentOrder)); } catch { /* ignore */ }
      if (tab) { opened = true; tab.opener = null; tab.location.replace(url); }
      // The shop goes to the start first: on phones it stays there while WhatsApp opens on top. Never wait long for it.
      await Promise.race([navigate({ to: "/" }), new Promise((r) => setTimeout(r, 1500))]);
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      window.dispatchEvent(new Event(SENT_EVENT));
      if (!tab) window.location.assign(how === "app" ? appLink(url) : url);
    } catch {
      toast.error("No pudimos registrar el pedido. Revisa tu conexión e inténtalo de nuevo.");
    } finally { setSending(false); if (tab && !opened) tab.close(); }
  };

  if (!open) return null;

  return (
    <div className="overlay right" onClick={close} role="presentation">
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Tu pedido" onClick={(e) => e.stopPropagation()}>
        <header className="drawer-head">
          {step === "data" ? (
            <button className="icon-btn" onClick={() => setStep("cart")} aria-label="Volver"><ArrowLeft size={18} /></button>
          ) : <ShoppingBag size={20} />}
          <h3>{step === "cart" ? `Tu pedido (${count})` : "Datos de entrega y pago"}</h3>
          <button className="icon-btn" onClick={close} aria-label="Cerrar"><X size={18} /></button>
        </header>

        {step === "cart" ? (
          <div className="drawer-body">
            {lines.length === 0 && <p className="empty">Tu carrito está vacío. ¡Agrega tu arroz favorito!</p>}
            {lines.map((l) => {
              const th = thumbs.get(l.itemId.replace(/@grande$/, ""));
              return (
                <div className="cline" key={l.key}>
                  <div className="cline-top">
                    <div className="cline-name">{lineName(l)}</div>
                    <button className="icon-btn" onClick={() => remove(l.key)} aria-label={`Quitar ${lineName(l)}`}><Trash2 size={16} /></button>
                  </div>
                  {l.addons.map((a) => <div className="cline-sub" key={a.id}>+ {a.name} ({fmt(a.price)})</div>)}
                  {!!l.sauces?.length && <div className="cline-sub">Arroz: {l.sauces.join(", ")}</div>}
                  {!!l.friesSauces?.length && <div className="cline-sub">Acompañante: {l.friesSauces.join(", ")}</div>}
                  {l.note && <div className="cline-sub">“{l.note}”</div>}
                  <div className="cline-row">
                    {th ? <img className={`cline-thumb ${th.photo ? "" : "cat"}`} src={th.img} alt="" loading="lazy" /> : <span className="cline-thumb" />}
                    <div className="qty sm">
                      <button onClick={() => { playClickSound(); setQty(l.key, l.qty - 1); }} aria-label="Menos"><Minus size={14} /></button>
                      <span>{l.qty}</span>
                      <button onClick={() => { playClickSound(); setQty(l.key, l.qty + 1); }} aria-label="Más"><Plus size={14} /></button>
                    </div>
                    <b className="cline-price">{fmt(lineTotal(l))}</b>
                  </div>
                </div>
              );
            })}
            {suggestion && !hasDrink && (
              <div className="suggest" role="status">
                <button className="suggest-x" onClick={() => { setSuggestion(null); setDismissed(true); }} aria-label="Cerrar sugerencia"><X size={14} /></button>
                <button type="button" className="suggest-go" onClick={goToSuggested} aria-label={`Ver ${menu.find((c) => c.id === suggestion.cat)?.name ?? "más opciones"} en la carta`} />
                {suggestion.img ? <img src={suggestion.img} alt="" className="suggest-img" /> : <span className="suggest-img ph"><Sparkles size={22} /></span>}
                <div className="suggest-txt">
                  <small><Sparkles size={12} /> ¿Lo acompañas con algo?</small>
                  <b>{suggestion.name}</b>
                  <span>{fmt(suggestion.price)}</span>
                </div>
                <button className="suggest-add" onClick={addSuggestion}><Plus size={15} /> Agregar</button>
              </div>
            )}
            {tipsOn && (
              <div className="tipbox">
                <p className="tip-title">Propina voluntaria <small>para el equipo de {brand.name}</small></p>
                <div className="tip-opts" role="group" aria-label="Propina voluntaria">
                  <button type="button" className={tipChoice === "none" ? "on" : ""} aria-pressed={tipChoice === "none"} onClick={() => setTipChoice("none")}>No, gracias</button>
                  {tipOptions.map((pct) => (
                    <button key={pct} type="button" className={tipChoice === pct ? "on" : ""} aria-pressed={tipChoice === pct} onClick={() => { playClickSound(); setTipChoice(pct); }}>
                      {pct}%<small>{fmt(tipFor(total, pct))}</small>
                    </button>
                  ))}
                  <button type="button" className={tipChoice === "other" ? "on" : ""} aria-pressed={tipChoice === "other"} onClick={() => setTipChoice("other")}>Otro valor</button>
                </div>
                {tipChoice === "other" && (
                  <label className="lbl tip-other">¿Cuánto quieres dejar?
                    <input className="field" inputMode="numeric" maxLength={9} value={tipOther} onChange={(e) => setTipOther(e.target.value.replace(/\D/g, ""))} placeholder="Ej: 5.000" autoFocus />
                    {Number(tipOther) > Math.floor(total / 2) && <small className="hint">Máximo {fmt(Math.floor(total / 2))}.</small>}
                  </label>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="drawer-body form">
            <label className="lbl">Nombre<input className="field" value={f.name} maxLength={60} onChange={(e) => set("name", e.target.value)} />{errors.name && <em>{errors.name}</em>}</label>
            <label className="lbl">Celular<input className="field" inputMode="numeric" value={f.phone} maxLength={10} onChange={(e) => set("phone", e.target.value.replace(/\D/g, ""))} placeholder="3001234567" />{errors.phone && <em>{errors.phone}</em>}</label>
            <div className="lbl">Entrega
              <div className="seg three">
                <button type="button" className={f.delivery === "mesa" ? "on" : ""} onClick={() => set("delivery", "mesa")}>🍽️ Mesa</button>
                <button type="button" className={f.delivery === "domicilio" ? "on" : ""} onClick={() => set("delivery", "domicilio")}>🛵 Domicilio</button>
                <button type="button" className={f.delivery === "recoger" ? "on" : ""} onClick={() => set("delivery", "recoger")}>🏠 Recoger</button>
              </div>
            </div>
            {f.delivery === "mesa" && (
              <label className="lbl">Número de mesa<input className="field" inputMode="numeric" value={f.table} maxLength={10} onChange={(e) => set("table", e.target.value)} placeholder="Ej: 4" />{errors.table && <em>{errors.table}</em>}</label>
            )}
            {f.delivery === "domicilio" && (
              <label className="lbl">Dirección y barrio<input className="field" value={f.address} maxLength={140} onChange={(e) => set("address", e.target.value)} placeholder="Calle, número, barrio, referencia" />{errors.address && <em>{errors.address}</em>}</label>
            )}
            <div className="lbl">Método de pago
              <div className="seg three">
                {(["Nequi", "Bancolombia", "Efectivo"] as const).map((p) => <button key={p} type="button" className={f.payment === p ? "on" : ""} onClick={() => set("payment", p)}>{p}</button>)}
              </div>
              {f.payment !== "Efectivo" && <small className="hint">Te enviaremos los datos de pago por WhatsApp al confirmar.</small>}
            </div>
            {f.payment === "Efectivo" && (
              <label className="lbl">¿Con cuánto pagas? <input className="field" inputMode="numeric" value={f.cashWith} maxLength={12} onChange={(e) => set("cashWith", e.target.value)} placeholder="Ej: 50.000" /></label>
            )}
            <label className="lbl">Notas del pedido<textarea className="field" rows={2} maxLength={200} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></label>
            {legal.on && (
              <div className="agree">
                <label><input type="checkbox" checked={agree} onChange={(e) => { setAgree(e.target.checked); setAgreeError(false); }} aria-invalid={agreeError} />
                  <span>Autorizo el <Link to="/legal/$doc" params={{ doc: "datos" }} target="_blank">tratamiento de mis datos</Link> para atender este pedido y acepto los <Link to="/legal/$doc" params={{ doc: "terminos" }} target="_blank">términos y condiciones</Link>.</span></label>
                {agreeError && <em role="alert">Marca la casilla para enviar el pedido</em>}
              </div>
            )}
          </div>
        )}

        {lines.length > 0 && (
          <footer className="drawer-foot">
            {tipAmount > 0 && <>
              <div className="totalrow sub"><span>Subtotal</span><span>{fmt(total)}</span></div>
              <div className="totalrow sub"><span>Propina voluntaria{tipPercent ? ` (${tipPercent}%)` : ""}</span><span>{fmt(tipAmount)}</span></div>
            </>}
            <div className="totalrow"><span>Total</span><b>{fmt(total + tipAmount)}</b></div>
            {f.delivery === "domicilio" && step === "data" && <small className="hint">El valor del domicilio se confirma por WhatsApp.</small>}
            {step === "cart"
              ? <button className="btn-fire" onClick={() => { playClickSound(); setStep("data"); }}>Continuar con mis datos</button>
              : <button className="btn-wa" onClick={send} disabled={sending}>{sending ? "Registrando pedido…" : "Enviar pedido por WhatsApp"}</button>}
          </footer>
        )}
      </aside>
    </div>
  );
}
