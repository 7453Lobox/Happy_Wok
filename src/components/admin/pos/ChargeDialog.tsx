import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { fmt } from "@/data/menu";
import { CART_TO_METHOD, PAY_LABEL, PAY_METHODS, changeFor, paymentError, tipFor, validTip, type PaymentInput, type PayMethod } from "@/lib/pos";
import type { PosOrder } from "@/lib/pos.server";
import { digits } from "./shared";

type Row = { method: PayMethod; amount: string; reference: string; received: string; byCourier: boolean };

/**
 * Split payment for one order. The tip the customer chose in the cart is shown as a fixed value;
 * otherwise the cashier can add one here.
 */
export function ChargeDialog({ order, open, onClose, onCharge, tipOptions, courierAllowed, busy, title = "Cobrar pedido", fixedTotal, heading, subheading }: {
  order: PosOrder | null; open: boolean; onClose: () => void; tipOptions: number[]; courierAllowed: boolean; busy: boolean;
  onCharge: (tip: number | null, payments: PaymentInput[]) => void;
  /** Rider mode: only change how the same total was paid. */
  title?: string; fixedTotal?: number;
  /** Table bills: own title and description instead of "Cobrar pedido #code". */
  heading?: string | undefined; subheading?: string | undefined;
}) {
  const clientTip = order?.tipBy === "client" ? order.tip : null;
  const [tipChoice, setTipChoice] = useState<"none" | number | "other">("none");
  const [tipOther, setTipOther] = useState("");
  const subtotal = order?.subtotal ?? 0;
  const tip = fixedTotal != null ? 0 : clientTip ?? (tipChoice === "none" ? 0 : tipChoice === "other" ? digits(tipOther) : tipFor(subtotal, tipChoice));
  const total = fixedTotal ?? subtotal + tip;
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    if (!open || !order) return;
    setTipChoice("none"); setTipOther("");
    // If the rider already charged it, bill it the way the customer paid.
    const first = (fixedTotal == null ? order.collected?.method : undefined) ?? CART_TO_METHOD[order.payment] ?? "efectivo";
    const amount = fixedTotal ?? order.subtotal + (order.tipBy === "client" ? order.tip : 0);
    setRows([{ method: first, amount: String(amount), reference: "", received: "", byCourier: courierAllowed && first === "efectivo" && fixedTotal == null && order.delivery === "domicilio" }]);
  }, [open, order?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep a single payment line in step with the total when the tip changes.
  useEffect(() => { setRows((r) => (r.length === 1 ? [{ ...r[0]!, amount: String(total) }] : r)); }, [total]);

  const payments: PaymentInput[] = useMemo(() => rows.map((r) => ({
    method: r.method, amount: digits(r.amount), reference: r.reference.trim() || undefined,
    cashReceived: r.method === "efectivo" && r.received.trim() && !r.byCourier ? digits(r.received) : null,
    byCourier: r.method === "efectivo" && r.byCourier,
  })), [rows]);
  const sum = payments.reduce((s, p) => s + p.amount, 0);
  const tipError = fixedTotal == null && clientTip == null && !validTip(subtotal, tip) ? `La propina no puede superar ${fmt(Math.floor(subtotal / 2))}` : null;
  const error = tipError ?? paymentError(total, payments);
  const set = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const addRow = () => {
    const rest = Math.max(0, total - sum);
    const used = new Set(rows.map((r) => r.method));
    const method = PAY_METHODS.find((m) => !used.has(m)) ?? "tarjeta";
    setRows((r) => [...r, { method, amount: String(rest), reference: "", received: "", byCourier: false }]);
  };

  if (!order) return null;
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto bg-card sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-[var(--amber)]">{heading ?? `${title} #${order.code}`}</DialogTitle>
          <DialogDescription>{subheading ?? `${order.customerName} · ${order.items.reduce((s, i) => s + i.qty, 0)} platos`}</DialogDescription>
        </DialogHeader>

        {fixedTotal == null && (
          <div className="space-y-2 rounded-xl border bg-[var(--card2)] p-3 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><b>{fmt(subtotal)}</b></div>
            {clientTip != null ? (
              <div className="flex justify-between"><span>Propina elegida por el cliente{order.tipPercent ? ` (${order.tipPercent}%)` : ""}</span><b>{fmt(clientTip)}</b></div>
            ) : (
              <div>
                <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Propina voluntaria (pregúntale al cliente)</p>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" className={`qr-seg ${tipChoice === "none" ? "on" : ""}`} onClick={() => setTipChoice("none")}>Sin propina</button>
                  {tipOptions.map((p) => <button key={p} type="button" className={`qr-seg ${tipChoice === p ? "on" : ""}`} onClick={() => setTipChoice(p)}>{p}% · {fmt(tipFor(subtotal, p))}</button>)}
                  <button type="button" className={`qr-seg ${tipChoice === "other" ? "on" : ""}`} onClick={() => setTipChoice("other")}>Otro</button>
                </div>
                {tipChoice === "other" && <input className="adm-field mt-2 !w-40" inputMode="numeric" placeholder="Valor" value={tipOther} onChange={(e) => setTipOther(e.target.value.replace(/\D/g, ""))} autoFocus />}
              </div>
            )}
            <div className="flex justify-between border-t pt-2 text-base"><span className="font-bold">Total a cobrar</span><b className="text-lg">{fmt(total)}</b></div>
          </div>
        )}
        {fixedTotal != null && <p className="rounded-xl border bg-[var(--card2)] p-3 text-sm">Total del pedido: <b>{fmt(fixedTotal)}</b>. Registra cómo pagó el cliente.</p>}

        <div className="space-y-2.5">
          {rows.map((r, i) => {
            const p = payments[i]!;
            return (
              <div key={i} className="space-y-2 rounded-xl border p-3">
                <div className="flex gap-2">
                  <select aria-label="Medio de pago" className="adm-field !w-auto flex-1" value={r.method} onChange={(e) => set(i, { method: e.target.value as PayMethod, byCourier: false, received: "" })}>
                    {PAY_METHODS.map((m) => <option key={m} value={m}>{PAY_LABEL[m]}</option>)}
                  </select>
                  <input aria-label="Valor" className="adm-field !w-32 text-right font-semibold" inputMode="numeric" value={r.amount ? Number(r.amount).toLocaleString("es-CO") : ""} onChange={(e) => set(i, { amount: e.target.value.replace(/\D/g, "") })} />
                  {rows.length > 1 && <button type="button" className="icon-btn" aria-label="Quitar pago" onClick={() => setRows((x) => x.filter((_, k) => k !== i))}><Trash2 size={16} /></button>}
                </div>
                {r.method === "efectivo" ? (
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    {courierAllowed && order.delivery === "domicilio" && fixedTotal == null && (
                      <label className="inline-flex items-center gap-2"><input type="checkbox" checked={r.byCourier} onChange={(e) => set(i, { byCourier: e.target.checked, received: "" })} /> Lo cobra el domiciliario</label>
                    )}
                    {!r.byCourier && fixedTotal == null && <>
                      <label className="inline-flex items-center gap-2">Recibido <input className="adm-field !w-28 text-right" inputMode="numeric" placeholder={order.cashWith || "0"} value={r.received ? Number(r.received).toLocaleString("es-CO") : ""} onChange={(e) => set(i, { received: e.target.value.replace(/\D/g, "") })} /></label>
                      {p.cashReceived != null && p.cashReceived >= p.amount && <b className="text-[var(--wa)]">Cambio {fmt(changeFor(p))}</b>}
                    </>}
                  </div>
                ) : (
                  <input className="adm-field" placeholder="Referencia o aprobación (opcional)" maxLength={40} value={r.reference} onChange={(e) => set(i, { reference: e.target.value })} />
                )}
              </div>
            );
          })}
          {rows.length < 6 && <button type="button" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary" onClick={addRow}><Plus size={15} /> Agregar otro medio de pago</button>}
        </div>

        <div className="flex items-center justify-between gap-3 border-t pt-3">
          <span className={`text-sm font-semibold ${error ? "text-destructive" : "text-[var(--wa)]"}`}>{error ?? `Pagos completos · ${fmt(sum)}`}</span>
          <button className="btn-fire !px-5 !py-3" disabled={!!error || busy} onClick={() => onCharge(fixedTotal == null && clientTip == null ? tip : null, payments)}>
            {busy ? "Guardando…" : fixedTotal == null ? "Cobrar e imprimir" : "Guardar entrega"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
