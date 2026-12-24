import { Clock3, MapPin, MessageCircle } from "lucide-react";
import { useBrand } from "@/lib/brand-context";
import type { PublicState } from "@/lib/service";

function Wok({ cold }: { cold: boolean }) {
  return (
    <svg className={`cl-wok ${cold ? "cold" : ""}`} viewBox="0 0 240 190" aria-hidden>
      <g fill="none" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round">
        {!cold && <g className="cl-steam"><path d="M86 72c-13-17 13-23 0-44" /><path d="M118 66c-13-17 13-23 0-44" /><path d="M150 72c-13-17 13-23 0-44" /></g>}
        {cold && <path d="M48 88c10-34 130-34 140 0M112 58c0-9 12-9 12 0" />}
        <path d="M30 94h176a88 66 0 0 1-176 0z" /><path d="M206 96l28-17" />
        {!cold && <g className="cl-fire"><path d="M92 184c-9-11 7-15 3-25 12 8 13 16 9 25" /><path d="M130 184c-9-11 7-15 3-25 12 8 13 16 9 25" /></g>}
      </g>
    </svg>
  );
}

/** Whole-page notice: the site is in maintenance, or it was closed for good. `preview` draws it inside the panel. */
export function ClosedPage({ state, title, text, preview = false }: { state: Exclude<PublicState, "open">; title: string; text: string; preview?: boolean }) {
  const { name, logoSrc, address, city, info } = useBrand();
  const closed = state === "closed";
  const Tag = preview ? "div" : "main";
  return (
    <Tag className={`cl-page pattern ${preview ? "preview" : ""}`}>
      <div className="cl-card">
        <img className="cl-logo" src={logoSrc} alt={name} width={104} height={104} />
        <Wok cold={closed} />
        <span className="eyebrow">{closed ? "Página cerrada" : "Sitio en mantenimiento"}</span>
        <h1>{closed ? "Esta cocina digital ya cerró" : title}</h1>
        <p>{closed ? `La página de ${name} ya no está disponible. Gracias por habernos acompañado a la mesa.` : text}</p>
        {!closed && <>
          <a className="btn-wa" href={info.wa()} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} /> Pedir por WhatsApp</a>
          <ul><li><Clock3 size={15} /> {info.hours}</li><li><MapPin size={15} /> {address}, {city}</li></ul>
        </>}
      </div>
    </Tag>
  );
}
