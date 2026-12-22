import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Boxes } from "lucide-react";
import { DEFAULT_MODULES, MODULE_INFO, type Modules } from "@/lib/pos";
import { MODULE_PRICES, modulesMonthly, PACK_PRICE } from "@/lib/billing";
import { fmt } from "@/data/menu";
import { POS_SETTINGS_KEY, usePosCall, usePosSettings } from "./shared";

/** SuperAdmin: modules contracted by this restaurant. */
export function ModulesPanel() {
  const settings = usePosSettings();
  const call = usePosCall();
  const qc = useQueryClient();
  const [m, setM] = useState<Modules>(DEFAULT_MODULES);
  useEffect(() => { if (settings.data) setM(settings.data.modules); }, [settings.data]);
  const save = useMutation({
    mutationFn: () => call({ action: "setModules", modules: m }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: POS_SETTINGS_KEY }); qc.invalidateQueries({ queryKey: ["menu-rows"] }); toast.success("Módulos actualizados"); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });
  const changed = !!settings.data && JSON.stringify(settings.data.modules) !== JSON.stringify(m);
  return (
    <article className="sa-card">
      <h3><Boxes size={19} /> Módulos contratados</h3>
      <p>Activa lo que este restaurante tiene contratado. Las pestañas y opciones aparecen solo para lo activo.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {MODULE_INFO.map((info) => {
          const on = m[info.key];
          return (
            <button key={info.key} type="button" disabled={info.soon} className={`sa-option ${on ? "on" : ""} ${info.soon ? "opacity-60" : ""}`} aria-pressed={on}
              onClick={() => setM((x) => ({ ...x, [info.key]: !x[info.key], ...(info.key === "caja" && on ? { cocina: false, domicilios: false, mesero: false, facturacion: false } : {}) }))}>
              <b>{info.name} {info.soon ? <small className="text-xs font-normal">· Próximamente</small> : <span className={`pos-pill ${on ? "green" : "muted"}`}>{on ? "Activo" : "Inactivo"}</span>}</b>
              <span>{info.desc}</span>
              <span className="font-semibold text-foreground">{info.key === "facturacion" ? `Costo del proveedor + ${fmt(MODULE_PRICES.facturacion)} de gestión` : `+ ${fmt(MODULE_PRICES[info.key])} / mes`}</span>
            </button>
          );
        })}
      </div>
      <p className="text-sm">Mensualidad de módulos: <b>{fmt(modulesMonthly(m))}</b> · Paquete Restaurante Completo (Caja, Cocina, Mesero y Domicilios): {fmt(PACK_PRICE)} / mes. Se suma a la mensualidad del plan.</p>
      {(m.cocina || m.domicilios || m.mesero || m.facturacion) && !m.caja && <p className="text-sm text-destructive">Pantalla de cocina, Domicilios, Mesero y Facturación electrónica necesitan el módulo Caja.</p>}
      <div><button className="btn-fire sm" disabled={!changed || save.isPending || ((m.cocina || m.domicilios || m.mesero || m.facturacion) && !m.caja)} onClick={() => save.mutate()}>{save.isPending ? "Guardando…" : "Guardar módulos"}</button></div>
    </article>
  );
}
