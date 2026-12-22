import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, Database, FlaskConical, ShieldAlert, Trash2 } from "lucide-react";
import { CLEAR_ALL_PHRASE, demoAdmin } from "@/lib/demo.functions";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { PlanModePanel } from "@/components/admin/PlanModePanel";
import { ModulesPanel } from "@/components/admin/pos/ModulesPanel";
import { RoleLimitsPanel } from "@/components/admin/RoleLimitsPanel";
import { EInvoiceSetup } from "@/components/admin/pos/EInvoiceSetup";
import { PricingPanel } from "@/components/admin/PricingPanel";

/** SuperAdmin only: sample data for the Dashboard and the full reset of orders. */
export function SuperAdminPanel() {
  const qc = useQueryClient();
  const call = useServerFn(demoAdmin);
  const status = useQuery({ queryKey: ["demo-status"], queryFn: () => call({ data: { action: "status" } }) });
  const [ask, setAsk] = useState<"seed" | "clearDemo" | null>(null);
  const [password, setPassword] = useState("");
  const [phrase, setPhrase] = useState("");
  const done = (msg: string) => (r: { demo: number; real: number }) => {
    qc.setQueryData(["demo-status"], r);
    qc.invalidateQueries({ queryKey: ["dashboard-orders"] });
    toast.success(msg);
  };
  const fail = (e: Error) => toast.error(e.message || "No se pudo completar");
  const seed = useMutation({ mutationFn: () => call({ data: { action: "seed", days: 60 } }), onSuccess: done("Datos de prueba cargados en el Dashboard"), onError: fail });
  const clearDemo = useMutation({ mutationFn: () => call({ data: { action: "clearDemo" } }), onSuccess: done("Datos de prueba borrados"), onError: fail });
  const clearAll = useMutation({
    mutationFn: () => call({ data: { action: "clearAll", password, phrase: CLEAR_ALL_PHRASE } }),
    onSuccess: (r) => { done("Se borraron todos los pedidos")(r); setPassword(""); setPhrase(""); },
    onError: fail,
  });
  const busy = seed.isPending || clearDemo.isPending || clearAll.isPending;
  const s = status.data;

  return (
    <section className="adm-sa space-y-5 rounded-b-2xl rounded-tr-2xl border bg-card p-4 sm:p-6">
      <div>
        <h2 className="text-2xl text-[var(--amber)]">Super Admin</h2>
        <p className="text-sm text-muted-foreground">Herramientas visibles solo para la cuenta SuperAdmin. Ningún otro rol puede ver esta pestaña ni usar estas acciones.</p>
      </div>

      <PlanModePanel />
      <PricingPanel />
      <ModulesPanel />
      <EInvoiceSetup />
      <RoleLimitsPanel />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sa-stat"><Database size={20} /><div><b>{s ? s.real : "…"}</b><span>pedidos reales</span></div></div>
        <div className="sa-stat"><FlaskConical size={20} /><div><b>{s ? s.demo : "…"}</b><span>pedidos de prueba</span></div></div>
      </div>

      <article className="sa-card">
        <h3><FlaskConical size={19} /> Datos de prueba del Dashboard</h3>
        <p>Crea pedidos de ejemplo de los últimos 60 días para mostrar cómo se ven las estadísticas: ventas por día, horas pico, más vendidos, Ejecutivos y la matriz de ingeniería de menú. Usan la carta actual, quedan marcados como prueba y no modifican la carta, los precios ni los costos.</p>
        <p className="text-sm text-muted-foreground">Si ya hay datos de prueba, se reemplazan por un set nuevo. Los pedidos reales nunca se tocan.</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <button className="btn-fire sm" disabled={busy} onClick={() => setAsk("seed")}><FlaskConical size={16} /> {seed.isPending ? "Cargando…" : "Cargar datos de prueba"}</button>
          <button className="btn-ghost sm" disabled={busy || !s?.demo} onClick={() => setAsk("clearDemo")}><Trash2 size={16} /> {clearDemo.isPending ? "Borrando…" : "Restaurar a cero (solo prueba)"}</button>
        </div>
      </article>

      <article className="sa-card danger">
        <h3><ShieldAlert size={19} /> Borrar todos los pedidos (reales y de prueba)</h3>
        <div className="sa-warn"><AlertTriangle size={20} className="shrink-0" /><p><b>Esta acción no se puede deshacer.</b> Borra de forma permanente todas las ventas registradas del restaurante, incluidas las reales, y el Dashboard queda en cero. Úsala solo antes de entregar el sistema o si el cliente lo pide por escrito. Haz antes una copia de seguridad de la base de datos.</p></div>
        <label className="block text-sm">Tu contraseña de SuperAdmin
          <input className="adm-field mt-1" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label className="block text-sm">Escribe <b>{CLEAR_ALL_PHRASE}</b> para confirmar
          <input className="adm-field mt-1" value={phrase} onChange={(e) => setPhrase(e.target.value)} autoComplete="off" />
        </label>
        <p className="text-xs text-muted-foreground">Verificación en dos pasos (2FA): pendiente de activar. Cuando se configure, esta acción pedirá además el código de tu aplicación de autenticación.</p>
        <button className="sa-danger-btn" disabled={busy || !password || phrase !== CLEAR_ALL_PHRASE} onClick={() => clearAll.mutate()}>
          <Trash2 size={16} /> {clearAll.isPending ? "Borrando…" : "Borrar todos los pedidos"}
        </button>
      </article>

      <ConfirmDialog open={ask === "seed"} title="¿Cargar datos de prueba?" text="Se crearán pedidos de ejemplo de los últimos 60 días. Si ya existen datos de prueba, se reemplazan. Los pedidos reales no se tocan." confirmLabel="Cargar"
        onCancel={() => setAsk(null)} onConfirm={() => { setAsk(null); seed.mutate(); }} />
      <ConfirmDialog open={ask === "clearDemo"} title="¿Borrar los datos de prueba?" text="Se borran solo los pedidos de prueba. Los pedidos reales se conservan." confirmLabel="Borrar"
        onCancel={() => setAsk(null)} onConfirm={() => { setAsk(null); clearDemo.mutate(); }} />
    </section>
  );
}
