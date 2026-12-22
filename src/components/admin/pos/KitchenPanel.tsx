import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Maximize2, Undo2 } from "lucide-react";
import { nextKitchen, prevKitchen, type KitchenState } from "@/lib/pos";
import type { PosOrder } from "@/lib/pos.server";
import { beep, deliveryText, minutesSince, useNewIds, usePosCall, useTick } from "./shared";

const BOARD_KEY = ["pos-kitchen"] as const;
const COLUMNS: { state: KitchenState; title: string; action: string }[] = [
  { state: "pending", title: "Pendiente", action: "Empezar" },
  { state: "preparing", title: "En preparación", action: "Terminar" },
  { state: "done", title: "Terminado", action: "" },
];

/** Kitchen screen (tablet or TV): three columns, a timer per comanda and a sound for new ones. */
export function KitchenPanel() {
  useTick(10_000);
  const call = usePosCall();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: BOARD_KEY,
    queryFn: async () => { const r = await call({ action: "kitchenBoard" }); if (r?.kind !== "board") throw new Error("Sin datos"); return r; },
    refetchInterval: 4000,
    refetchIntervalInBackground: true,
  });
  const orders = q.data?.orders ?? [];
  useNewIds(orders.filter((o) => o.kitchen === "pending").map((o) => o.id), () => beep(3));
  const move = useMutation({
    mutationFn: async (v: { o: PosOrder; state: KitchenState }) => call({ action: "setKitchen", id: v.o.id, state: v.state as "pending" | "preparing" | "done" }),
    onSettled: () => qc.invalidateQueries({ queryKey: BOARD_KEY }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo actualizar"),
  });
  const full = () => { const el = document.querySelector(".kds"); if (el && !document.fullscreenElement) void el.requestFullscreen?.(); else void document.exitFullscreen?.(); };

  if (q.isLoading) return <section className="pos-wrap"><p className="py-10 text-center text-muted-foreground">Cargando la cocina…</p></section>;
  if (q.isError) return <section className="pos-wrap"><p className="py-10 text-center text-destructive">{q.error instanceof Error ? q.error.message : "No se pudo cargar la cocina."}</p></section>;

  return (
    <section className="kds">
      <div className="kds-top">
        <h3>Cocina <span>{orders.filter((o) => o.kitchen !== "done").length} en curso</span></h3>
        <button className="pos-btn" onClick={full}><Maximize2 size={14} /> Pantalla completa</button>
      </div>
      <div className="kds-cols">
        {COLUMNS.map((col) => {
          const list = orders.filter((o) => o.kitchen === col.state);
          return (
            <div key={col.state} className={`kds-col ${col.state}`}>
              <h4>{col.title} <span>{list.length}</span></h4>
              {list.length === 0 && <p className="kds-empty">—</p>}
              {list.map((o) => {
                const since = minutesSince(col.state === "done" ? o.kitchenDoneAt : o.kitchenSentAt);
                const late = col.state !== "done" && since >= 20 ? "late" : col.state !== "done" && since >= 10 ? "warn" : "";
                const next = nextKitchen(o.kitchen), prev = prevKitchen(o.kitchen);
                return (
                  <article key={o.id} className={`kds-card ${late}`}>
                    <header>
                      <b>#{o.code}</b>
                      <span className={`kds-type ${o.delivery}`}>{deliveryText(o).toUpperCase()}{o.round ? ` · R${o.round}` : ""}</span>
                      <span className="kds-time">{since} min</span>
                    </header>
                    <ul>
                      {o.items.map((i, k) => (
                        <li key={k}><b>{i.qty}×</b> {i.name}
                          {i.rice && <small>Arroz: {i.rice}</small>}
                          {i.side && <small>Acompañante: {i.side}</small>}
                          {i.note && <small className="note">Nota: {i.note}</small>}
                        </li>
                      ))}
                    </ul>
                    {o.notes && <p className="kds-notes">{o.notes}</p>}
                    <footer>
                      {prev && <button className="pos-btn" aria-label="Volver al estado anterior" onClick={() => move.mutate({ o, state: prev })}><Undo2 size={14} /></button>}
                      {next && <button className={`kds-go ${col.state}`} onClick={() => move.mutate({ o, state: next })}>{col.action}</button>}
                    </footer>
                  </article>
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}
