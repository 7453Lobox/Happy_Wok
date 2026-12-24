import { useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { WhatsAppIcon } from "@/components/site/WhatsAppIcon";
import { parseSent, SENT_EVENT, SENT_KEY, type SentOrder } from "@/lib/wa-handoff";

/** After an order: the shop is back at the start with an empty cart, and this says what is left to do in WhatsApp. */
export function OrderSent() {
  const [sent, setSent] = useState<SentOrder | null>(null);
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const read = () => { try { setSent(parseSent(sessionStorage.getItem(SENT_KEY))); } catch { /* ignore */ } };
    read();
    window.addEventListener(SENT_EVENT, read);
    return () => window.removeEventListener(SENT_EVENT, read);
  }, []);
  const close = () => { try { sessionStorage.removeItem(SENT_KEY); } catch { /* ignore */ } setSent(null); };
  useEffect(() => {
    if (!sent) return;
    ok.current?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [sent]);
  if (!sent) return null;
  return (
    <div className="overlay ck-center" onClick={close}>
      <div className="ck-dialog os-card" role="dialog" aria-modal="true" aria-labelledby="os-title" onClick={(e) => e.stopPropagation()}>
        <CheckCircle2 size={46} className="os-check" aria-hidden />
        <h2 id="os-title">Pedido #{sent.code} registrado</h2>
        <p>Falta un paso: <b>envía el mensaje en WhatsApp</b> para que el restaurante lo confirme.</p>
        <a className="btn-wa" href={sent.url} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={18} /> Abrir WhatsApp</a>
        <button ref={ok} type="button" className="btn-ghost" onClick={close}>Ya lo envié</button>
      </div>
    </div>
  );
}
