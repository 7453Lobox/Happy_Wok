import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, MapPin, MessageCircle, Phone, Wallet } from "lucide-react";
import { fmt } from "@/data/menu";
import { PAY_LABEL, type PaymentInput } from "@/lib/pos";
import type { PosOrder } from "@/lib/pos.server";
import { ChargeDialog } from "./ChargeDialog";
import { Pill, ago, beep, clock, useNewIds, usePosCall, useTick } from "./shared";

const KEY = ["pos-courier"] as const;
const maps = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${address}, Barranquilla, Atlántico`)}`;

/** Rider's phone view: assigned deliveries, how much to collect, and "Entregado". */
export function CourierPanel() {
  useTick(20_000);
  const call = usePosCall();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: KEY,
    queryFn: async () => { const r = await call({ action: "courierMine" }); if (r?.kind !== "courier") throw new Error("Sin datos"); return r; },
    refetchInterval: 6000,
  });
  const [changing, setChanging] = useState<PosOrder | null>(null);
  const deliver = useMutation({
    mutationFn: async (v: { o: PosOrder; payments: PaymentInput[] | null }) => call({ action: "deliver", id: v.o.id, payments: v.payments }),
    onSuccess: (_r, v) => { setChanging(null); toast.success(`#${v.o.code} entregado`); },
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });
  const orders = q.data?.orders ?? [];
  const pending = orders.filter((o) => !o.deliveredAt);
  const done = orders.filter((o) => o.deliveredAt);
  useNewIds(pending.map((o) => o.id), () => beep(2));

  if (q.isLoading) return <section className="pos-wrap"><p className="py-10 text-center text-muted-foreground">Cargando tus entregas…</p></section>;
  if (q.isError) return <section className="pos-wrap"><p className="py-10 text-center text-destructive">{q.error instanceof Error ? q.error.message : "No se pudo cargar."}</p></section>;

  const collect = (o: PosOrder) => {
    const r = o.receipt && !o.receipt.voided ? o.receipt : null;
    return r ? r.payments.filter((p) => p.byCourier).reduce((s, p) => s + p.amount, 0) : o.subtotal + o.tip;
  };
  return (
    <section className="pos-wrap space-y-4">
      <div className="pos-card pos-session">
        <div className="pos-stat"><small>Por entregar</small><b>{pending.length}</b><span>domicilios asignados</span></div>
        <div className="pos-stat"><small>Efectivo para entregar en caja</small><b>{fmt(q.data?.pendingCash ?? 0)}</b><span>se liquida al volver</span></div>
      </div>
      {pending.length === 0 && <p className="pos-empty">No tienes domicilios pendientes. Cuando la caja te asigne uno, aparecerá aquí.</p>}
      {pending.map((o) => {
        const r = o.receipt && !o.receipt.voided ? o.receipt : null;
        const amount = collect(o);
        return (
          <article key={o.id} className="pos-card courier-card">
            <header><b className="pos-code-big">#{o.code}</b><span>Salió {clock(o.dispatchedAt)} · {ago(o.dispatchedAt)}</span></header>
            <h4>{o.customerName}</h4>
            <p className="courier-address">{o.address}</p>
            {o.notes && <p className="text-sm text-muted-foreground">Notas: {o.notes}</p>}
            <div className="courier-links">
              <a className="pos-btn" href={maps(o.address)} target="_blank" rel="noopener noreferrer"><MapPin size={14} /> Mapa</a>
              <a className="pos-btn" href={`tel:${o.phone}`}><Phone size={14} /> Llamar</a>
              <a className="pos-btn" href={`https://wa.me/57${o.phone}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={14} /> WhatsApp</a>
            </div>
            <div className="courier-pay">
              {r && amount === 0 ? <Pill tone="green">Pagado · no cobrar</Pill> : <><span>Cobrar</span><b>{fmt(amount)}</b></>}
              {r && <small>{r.payments.map((p) => `${PAY_LABEL[p.method]} ${fmt(p.amount)}`).join(" + ")}</small>}
              {!r && <small>Aún sin comprobante · pago elegido: {o.payment}{o.cashWith ? ` (paga con ${o.cashWith})` : ""}</small>}
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn-fire !py-2.5 flex-1" disabled={deliver.isPending} onClick={() => deliver.mutate({ o, payments: null })}><CheckCircle2 size={16} /> Entregado</button>
              {r && <button className="pos-btn" onClick={() => setChanging(o)}><Wallet size={14} /> Pagó diferente</button>}
            </div>
          </article>
        );
      })}
      {done.length > 0 && (
        <div>
          <h3 className="pos-h">Entregados hoy <span>{done.length}</span></h3>
          <div className="pos-list">{done.map((o) => (
            <div key={o.id} className="pos-closed"><b>#{o.code}</b><span>{o.customerName}</span><Pill tone="green">{clock(o.deliveredAt)}</Pill><b>{fmt(o.subtotal + o.tip)}</b></div>
          ))}</div>
        </div>
      )}
      <ChargeDialog order={changing} open={!!changing} onClose={() => setChanging(null)} busy={deliver.isPending} tipOptions={[]} courierAllowed={false}
        title="¿Cómo pagó?" fixedTotal={changing?.receipt?.total ?? 0}
        onCharge={(_tip, payments) => changing && deliver.mutate({ o: changing, payments })} />
    </section>
  );
}
