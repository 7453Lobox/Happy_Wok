import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, ArrowRightLeft, BellRing, ChefHat, Minus, Plus, Receipt, Search, Send, Trash2, Users, X } from "lucide-react";
import { uid } from "@/lib/uid";
import { COMBOS, MENU, PROTEIN_OPTIONS, RICE_OPTIONS, SIDE_OPTIONS, fmt, priceFor, sideLabel, type MenuItem, type Size } from "@/data/menu";
import { publicMenu } from "@/lib/menu-merge";
import { menuRowsQuery } from "@/lib/menu-query";
import { lineKey, lineName } from "@/lib/order";
import { TABLE_STATE_LABEL, roundReady, tableList, tableState, type TableState } from "@/lib/mesas";
import type { PosTab } from "@/lib/mesas.server";
import type { TeamRole } from "@/lib/team-rules";
import { Pill, ago, beep, clock, kitchenLabel, useNewIds, usePosCall, useTick } from "./shared";

const TABLES_KEY = ["pos-tables"] as const;

type DLine = { key: string; itemId: string; name: string; size: "" | Size; basePrice: number; qty: number; sauces: string[]; friesSauces: string[]; note: string };
type Draft = { token: string; lines: DLine[]; notes: string };
const draftKey = (tabId: string) => `hw-ronda-${tabId}`;
const newDraft = (): Draft => ({ token: uid(), lines: [], notes: "" });
function loadDraft(tabId: string): Draft {
  try { const s = localStorage.getItem(draftKey(tabId)); if (s) { const d = JSON.parse(s) as Draft; if (d && Array.isArray(d.lines) && d.token) return d; } } catch { /* ignore */ }
  return newDraft();
}
const saveDraft = (tabId: string, d: Draft) => { try { if (d.lines.length || d.notes) localStorage.setItem(draftKey(tabId), JSON.stringify(d)); else localStorage.removeItem(draftKey(tabId)); } catch { /* ignore */ } };

/** Waiter app: table map, the account of each table, new rounds to the kitchen and "plato listo" alerts. */
export function MeseroPanel({ role, me }: { role: TeamRole; me: string }) {
  useTick(15_000);
  const call = usePosCall();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: TABLES_KEY,
    queryFn: async () => { const r = await call({ action: "tables" }); if (r?.kind !== "tables") throw new Error("Sin datos"); return r; },
    refetchInterval: 4000,
    refetchIntervalInBackground: true,
  });
  const [zone, setZone] = useState("Todas");
  const [onlyMine, setOnlyMine] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const data = q.data;
  const myId = data?.me ?? me;
  const tabs = useMemo(() => data?.tabs ?? [], [data]);
  const byTable = useMemo(() => new Map(tabs.map((t) => [t.table, t])), [tabs]);
  const tables = useMemo(() => tableList(data?.zones ?? []), [data?.zones]);
  const zones = useMemo(() => ["Todas", ...new Set(tables.map((t) => t.zone))], [tables]);

  // "Plato listo": a round of my tables (any table for the till) finished in the kitchen.
  const watched = tabs.filter((t) => role !== "mesero" || t.waiterId === myId);
  const readyRounds = watched.flatMap((t) => t.rounds.filter(roundReady).map((r) => ({ id: r.id, table: t.table, round: r.round })));
  useNewIds(readyRounds.map((r) => r.id), (fresh) => {
    beep(3);
    for (const id of fresh) { const r = readyRounds.find((x) => x.id === id); if (r) toast.success(`Mesa ${r.table}: ronda ${r.round ?? ""} lista para llevar`, { duration: 8000 }); }
  });

  const shown = tables.filter((t) => (zone === "Todas" || t.zone === zone) && (!onlyMine || byTable.get(t.n)?.waiterId === myId));
  const counts = tables.reduce((acc, t) => { acc[tableState(byTable.get(t.n))]++; return acc; }, { free: 0, open: 0, bill: 0, ready: 0 } as Record<TableState, number>);
  const refresh = () => qc.invalidateQueries({ queryKey: TABLES_KEY });

  if (q.isLoading) return <section className="pos-wrap"><p className="py-10 text-center text-muted-foreground">Cargando las mesas…</p></section>;
  if (q.isError || !data) return <section className="pos-wrap"><p className="py-10 text-center text-destructive">{q.error instanceof Error ? q.error.message : "No se pudieron cargar las mesas."}</p></section>;

  return (
    <section className="pos-wrap space-y-4">
      <div className="mesa-legend">
        <span className="free">{counts.free} libres</span>
        <span className="open">{counts.open} ocupadas</span>
        <span className="bill">{counts.bill} cuenta</span>
        <span className="ready">{counts.ready} listas</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {zones.length > 2 && zones.map((z) => <button key={z} type="button" className={`qr-seg ${zone === z ? "on" : ""}`} onClick={() => setZone(z)}>{z}</button>)}
        {role === "mesero" && <button type="button" className={`qr-seg ${onlyMine ? "on" : ""}`} onClick={() => setOnlyMine(!onlyMine)}>Mis mesas</button>}
      </div>
      {readyRounds.length > 0 && (
        <div className="mesa-ready" role="status"><BellRing size={18} /> Listo para llevar: {readyRounds.map((r) => `Mesa ${r.table}`).filter((v, i, a) => a.indexOf(v) === i).join(", ")}</div>
      )}
      <div className="mesa-grid">
        {shown.map((t) => {
          const tab = byTable.get(t.n);
          const st = tableState(tab);
          return (
            <button key={t.n} type="button" className={`mesa ${st}`} onClick={() => setSelected(t.n)} aria-label={`Mesa ${t.n}: ${TABLE_STATE_LABEL[st]}`}>
              <b>{t.n}</b>
              {tab ? <>
                <span>{fmt(tab.subtotal)}</span>
                <small>{tab.waiter || "—"} · {ago(tab.openedAt).replace("hace ", "")}</small>
              </> : <small>Libre</small>}
              {st === "ready" && <i aria-hidden><ChefHat size={14} /></i>}
              {st === "bill" && <i aria-hidden><Receipt size={14} /></i>}
            </button>
          );
        })}
      </div>
      {shown.length === 0 && <p className="pos-empty">{onlyMine ? "No tienes mesas abiertas." : "No hay mesas en el mapa. Configúralas en Ajustes de caja → Mesas."}</p>}

      {selected && (
        <TableView key={selected} table={selected} zone={tables.find((t) => t.n === selected)?.zone ?? ""} tab={byTable.get(selected) ?? null}
          tables={tables.map((t) => t.n)} busyTables={new Set(tabs.map((t) => t.table))} onClose={() => setSelected(null)} onChanged={refresh}
          onMoved={(n) => setSelected(n)} />
      )}
    </section>
  );
}

function TableView({ table, zone, tab, tables, busyTables, onClose, onChanged, onMoved }: {
  table: string; zone: string; tab: PosTab | null; tables: string[]; busyTables: Set<string>;
  onClose: () => void; onChanged: () => void; onMoved: (n: string) => void;
}) {
  const call = usePosCall();
  const [guests, setGuests] = useState(2);
  const [draft, setDraft] = useState<Draft>(() => (tab ? loadDraft(tab.id) : newDraft()));
  const [picking, setPicking] = useState(false);
  const [moving, setMoving] = useState(false);
  useEffect(() => { if (tab) saveDraft(tab.id, draft); }, [draft, tab?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (tab) setDraft(loadDraft(tab.id)); }, [tab?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    document.body.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !picking) onClose(); };
    addEventListener("keydown", k);
    return () => { document.body.style.overflow = ""; removeEventListener("keydown", k); };
  }, [picking, onClose]);

  const mut = useMutation({
    mutationFn: async (fn: () => Promise<unknown>) => fn(),
    onSettled: onChanged,
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo completar"),
  });
  const run = (fn: () => Promise<unknown>) => mut.mutate(fn);
  const draftTotal = draft.lines.reduce((s, l) => s + l.basePrice * l.qty, 0);
  const draftCount = draft.lines.reduce((s, l) => s + l.qty, 0);
  const st = tableState(tab);

  const addLine = (l: Omit<DLine, "key">) => setDraft((d) => {
    const key = lineKey(l.itemId, [], l.sauces, l.friesSauces, l.note, l.size);
    const found = d.lines.find((x) => x.key === key);
    return { ...d, lines: found ? d.lines.map((x) => (x.key === key ? { ...x, qty: Math.min(30, x.qty + l.qty) } : x)) : [...d.lines, { ...l, key }] };
  });
  const setQty = (key: string, qty: number) => setDraft((d) => ({ ...d, lines: qty < 1 ? d.lines.filter((x) => x.key !== key) : d.lines.map((x) => (x.key === key ? { ...x, qty: Math.min(30, qty) } : x)) }));
  const setNote = (key: string, note: string) => setDraft((d) => ({ ...d, lines: d.lines.map((x) => (x.key === key ? { ...x, note: note.slice(0, 120) } : x)) }));

  const send = () => tab && run(async () => {
    const lines = draft.lines.map((l) => ({ itemId: l.itemId, name: l.name, size: l.size, basePrice: l.basePrice, qty: l.qty, addons: [], sauces: l.sauces, friesSauces: l.friesSauces, note: l.note.trim() }));
    const r = await call({ action: "sendRound", tabId: tab.id, token: draft.token, lines, notes: draft.notes });
    if (r?.kind === "tab") { setDraft(newDraft()); try { localStorage.removeItem(draftKey(tab.id)); } catch { /* ignore */ } toast.success(`Ronda enviada a cocina · Mesa ${table}`); }
  });

  return (
    <div className="mesa-sheet" role="dialog" aria-modal="true" aria-label={`Mesa ${table}`}>
      <header className="mesa-sheet-head">
        <button type="button" className="icon-btn ghost" onClick={onClose} aria-label="Volver al mapa"><ArrowLeft size={20} /></button>
        <div className="min-w-0 flex-1">
          <h3>Mesa {table} {zone && <small>· {zone}</small>}</h3>
          <p>{tab ? `${tab.waiter || "—"} · abierta ${ago(tab.openedAt)}${tab.guests ? ` · ${tab.guests} personas` : ""}` : "Libre"}</p>
        </div>
        <Pill tone={st === "free" ? "muted" : st === "ready" ? "green" : st === "bill" ? "red" : "amber"}>{TABLE_STATE_LABEL[st]}</Pill>
      </header>

      <div className="mesa-sheet-body">
        {!tab ? (
          <div className="pos-card space-y-4 text-center">
            <p className="text-sm text-muted-foreground">¿Cuántas personas se sientan? (opcional)</p>
            <div className="mesa-stepper mx-auto">
              <button type="button" aria-label="Menos personas" onClick={() => setGuests((g) => Math.max(1, g - 1))}><Minus size={18} /></button>
              <b><Users size={16} /> {guests}</b>
              <button type="button" aria-label="Más personas" onClick={() => setGuests((g) => Math.min(50, g + 1))}><Plus size={18} /></button>
            </div>
            <button className="btn-fire w-full !py-3" disabled={mut.isPending} onClick={() => run(async () => { await call({ action: "openTab", table, guests }); toast.success(`Mesa ${table} abierta`); setPicking(true); })}>Abrir mesa {table}</button>
          </div>
        ) : (
          <>
            {/* New round */}
            <div className="pos-card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="pos-h !mb-0">Nueva ronda {draftCount > 0 && <span>{draftCount}</span>}</h4>
                <button type="button" className="btn-fire !px-4 !py-2" onClick={() => setPicking(true)}><Plus size={16} /> Agregar platos</button>
              </div>
              {draft.lines.length === 0 ? <p className="text-sm text-muted-foreground">Toca «Agregar platos» para armar la ronda.</p> : (
                <ul className="mesa-draft">
                  {draft.lines.map((l) => (
                    <li key={l.key}>
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <b>{lineName(l)}</b>
                          {l.sauces[0] && <small>Arroz: {l.sauces[0]}</small>}
                          {l.friesSauces[0] && <small>Acompañante: {l.friesSauces[0]}</small>}
                        </div>
                        <span className="font-bold">{fmt(l.basePrice * l.qty)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="mesa-stepper sm">
                          <button type="button" aria-label="Quitar uno" onClick={() => setQty(l.key, l.qty - 1)}>{l.qty === 1 ? <Trash2 size={14} /> : <Minus size={14} />}</button>
                          <b>{l.qty}</b>
                          <button type="button" aria-label="Agregar uno" onClick={() => setQty(l.key, l.qty + 1)}><Plus size={14} /></button>
                        </div>
                        <input className="adm-field !py-1.5 text-sm" placeholder="Nota (sin cebolla…)" maxLength={120} value={l.note} onChange={(e) => setNote(l.key, e.target.value)} aria-label={`Nota para ${l.name}`} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {draft.lines.length > 0 && <>
                <input className="adm-field text-sm" placeholder="Nota para cocina de toda la ronda (opcional)" maxLength={200} value={draft.notes} onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))} />
                <button className="btn-fire w-full !py-3" disabled={mut.isPending} onClick={send}><Send size={16} /> Enviar a cocina · {fmt(draftTotal)}</button>
              </>}
            </div>

            {/* Rounds already sent */}
            {tab.rounds.length > 0 && (
              <div className="space-y-2">
                <h4 className="pos-sub">Rondas enviadas</h4>
                {tab.rounds.map((r) => (
                  <article key={r.id} className={`mesa-round ${r.status === "cancelled" ? "cancelled" : ""} ${roundReady(r) ? "ready" : ""}`}>
                    <header>
                      <b>Ronda {r.round}</b><span>{clock(r.kitchenSentAt ?? r.createdAt)}{r.source === "web" ? " · pedido web" : r.waiter ? ` · ${r.waiter}` : ""}</span>
                      {r.status === "cancelled" ? <Pill tone="red">Cancelada</Pill> : r.servedAt ? <Pill tone="green">Entregada</Pill> : <Pill tone={r.kitchen === "done" ? "green" : r.kitchen === "none" ? "muted" : "amber"}><ChefHat size={12} /> {kitchenLabel(r.kitchen)}</Pill>}
                    </header>
                    <ul>{r.items.map((i) => <li key={i.id}><b>{i.qty}×</b> {i.name}{i.rice && <small> · {i.rice}</small>}{i.side && <small> · {i.side}</small>}{i.note && <small className="note"> · {i.note}</small>}</li>)}</ul>
                    {roundReady(r) && <button className="btn-fire w-full !py-2.5" disabled={mut.isPending} onClick={() => run(async () => { await call({ action: "served", id: r.id }); toast.success("Ronda entregada"); })}>Ya la llevé a la mesa</button>}
                  </article>
                ))}
              </div>
            )}

            <div className="pos-card space-y-1 text-sm">
              <div className="flex justify-between"><span>Consumo de la mesa</span><b>{fmt(tab.subtotal)}</b></div>
              {tab.paid > 0 && <div className="flex justify-between"><span>Pagado</span><b>{fmt(tab.paid)}</b></div>}
              {tab.paid > 0 && <div className="flex justify-between text-base"><span className="font-bold">Saldo</span><b>{fmt(tab.remaining)}</b></div>}
            </div>

            <div className="mesa-actions">
              {tab.status === "open" && tab.subtotal > 0 && <button className="pos-btn" disabled={mut.isPending} onClick={() => run(async () => { await call({ action: "requestBill", tabId: tab.id }); toast.success("La caja ya sabe que la mesa pidió la cuenta"); })}><Receipt size={15} /> Pidió la cuenta</button>}
              <button className="pos-btn" onClick={() => setMoving(!moving)}><ArrowRightLeft size={15} /> Cambiar o unir mesa</button>
              {tab.subtotal === 0 && !tab.receipts.some((r) => !r.voided) && <button className="pos-btn danger" disabled={mut.isPending} onClick={() => run(async () => { await call({ action: "releaseTab", tabId: tab.id }); toast.success(`Mesa ${table} libre`); onClose(); })}><X size={15} /> Liberar mesa</button>}
            </div>
            {moving && (
              <div className="pos-card space-y-2">
                <p className="text-sm">Elige la mesa de destino. Si está ocupada, las dos cuentas se unen en esa mesa.</p>
                <div className="mesa-pick">
                  {tables.filter((n) => n !== table).map((n) => (
                    <button key={n} type="button" className={busyTables.has(n) ? "busy" : ""} disabled={mut.isPending}
                      onClick={() => run(async () => { const r = await call({ action: "moveTab", tabId: tab.id, table: n }); if (r?.kind === "moved") { toast.success(r.merged ? `Cuenta unida a la Mesa ${n}` : `Cuenta pasada a la Mesa ${n}`); setMoving(false); onMoved(n); } })}>{n}</button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
      {picking && tab && <Picker onClose={() => setPicking(false)} onAdd={addLine} count={draftCount} total={draftTotal} />}
    </div>
  );
}

/** Menu picker: search and categories; dishes with sizes or choices ask before adding. */
function Picker({ onClose, onAdd, count, total }: { onClose: () => void; onAdd: (l: Omit<DLine, "key">) => void; count: number; total: number }) {
  const { data } = useQuery(menuRowsQuery);
  const menu = useMemo(() => publicMenu(MENU, data?.rows ?? [], data?.stock).filter((c) => c.items.length), [data]);
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [choosing, setChoosing] = useState<MenuItem | null>(null);
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const list = menu.flatMap((c) => c.items.map((i) => ({ ...i, cat: c.id }))).filter((i) => (cat === "all" || i.cat === cat) && (!q.trim() || norm(i.name).includes(norm(q.trim()))));
  const needsChoice = (i: MenuItem) => !!i.priceLarge || !!COMBOS[i.id];
  const quickAdd = (i: MenuItem) => {
    if (needsChoice(i)) { setChoosing(i); return; }
    onAdd({ itemId: i.id, name: i.name, size: "", basePrice: i.price, qty: 1, sauces: [], friesSauces: [], note: "" });
  };
  return (
    <div className="mesa-picker" role="dialog" aria-modal="true" aria-label="Agregar platos">
      <header className="mesa-sheet-head">
        <button type="button" className="icon-btn ghost" onClick={onClose} aria-label="Volver a la mesa"><ArrowLeft size={20} /></button>
        <label className="relative min-w-0 flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input className="adm-field !pl-9" placeholder="Buscar plato…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar plato" />
        </label>
      </header>
      <nav className="mesa-cats" aria-label="Categorías">
        <button type="button" className={cat === "all" ? "on" : ""} onClick={() => setCat("all")}>Todo</button>
        {menu.map((c) => <button key={c.id} type="button" className={cat === c.id ? "on" : ""} onClick={() => setCat(c.id)}>{c.name}</button>)}
      </nav>
      <ul className="mesa-items">
        {list.map((i) => (
          <li key={i.id}>
            <button type="button" disabled={i.soldOut} onClick={() => quickAdd(i)}>
              <span className="min-w-0 flex-1"><b>{i.name}</b>{i.soldOut ? <small className="text-destructive">Agotado</small> : needsChoice(i) && <small>{i.priceLarge ? "Medio o Grande" : "Elige arroz"}</small>}</span>
              <span className="text-right font-bold">{fmt(i.price)}{i.priceLarge ? <small> / {fmt(i.priceLarge)}</small> : null}</span>
              {!i.soldOut && <Plus size={18} className="shrink-0 text-primary" />}
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="pos-empty">No hay platos con ese nombre.</li>}
      </ul>
      <footer className="mesa-picker-foot">
        <span key={count} className="mesa-count" aria-live="polite">{count} {count === 1 ? "plato" : "platos"} · <b>{fmt(total)}</b></span>
        <button className="btn-fire !px-5 !py-2.5" onClick={onClose}>Listo</button>
      </footer>
      {choosing && <Choice item={choosing} onClose={() => setChoosing(null)} onAdd={(l) => { onAdd(l); setChoosing(null); }} />}
    </div>
  );
}

function Choice({ item, onClose, onAdd }: { item: MenuItem; onClose: () => void; onAdd: (l: Omit<DLine, "key">) => void }) {
  const combo = COMBOS[item.id];
  const [size, setSize] = useState<"" | Size>(item.priceLarge ? "Medio" : "");
  const [rice, setRice] = useState("");
  const [side, setSide] = useState("");
  const [protein, setProtein] = useState<string>(PROTEIN_OPTIONS[0]);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const price = priceFor(item, size);
  const ready = (!combo || !!rice) && (!combo?.side || !!side);
  return (
    <div className="mesa-choice-wrap" role="dialog" aria-modal="true" aria-label={item.name} onClick={onClose}>
      <div className="mesa-choice" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2"><h4>{item.name}</h4><button type="button" className="icon-btn ghost" onClick={onClose} aria-label="Cerrar"><X size={18} /></button></div>
        {item.priceLarge && (
          <div className="mesa-opts">
            {(["Medio", "Grande"] as const).map((s) => <button key={s} type="button" className={size === s ? "on" : ""} onClick={() => setSize(s)}>{s}<small>{fmt(priceFor(item, s))}</small></button>)}
          </div>
        )}
        {combo && <>
          <p className="pos-sub !mb-1">Arroz</p>
          <div className="mesa-opts">{RICE_OPTIONS.map((r) => <button key={r} type="button" className={rice === r ? "on" : ""} onClick={() => setRice(r)}>{r}</button>)}</div>
        </>}
        {combo?.side && <>
          <p className="pos-sub !mb-1">Acompañante</p>
          <div className="mesa-opts two">{PROTEIN_OPTIONS.map((p) => <button key={p} type="button" className={protein === p ? "on" : ""} onClick={() => { setProtein(p); setSide(""); }}>{p}</button>)}</div>
          <div className="mesa-opts">{SIDE_OPTIONS.map((s) => { const label = sideLabel(s, protein); return <button key={s} type="button" className={side === label ? "on" : ""} onClick={() => setSide(label)}>{label}</button>; })}</div>
        </>}
        <input className="adm-field text-sm" placeholder="Nota (opcional)" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="flex items-center gap-3">
          <div className="mesa-stepper">
            <button type="button" aria-label="Menos" onClick={() => setQty((x) => Math.max(1, x - 1))}><Minus size={16} /></button>
            <b>{qty}</b>
            <button type="button" aria-label="Más" onClick={() => setQty((x) => Math.min(30, x + 1))}><Plus size={16} /></button>
          </div>
          <button className="btn-fire flex-1 !py-3" disabled={!ready}
            onClick={() => onAdd({ itemId: item.id, name: item.name, size, basePrice: price, qty, sauces: rice ? [rice] : [], friesSauces: combo?.side && side ? [side] : [], note: note.trim() })}>
            {ready ? `Agregar · ${fmt(price * qty)}` : combo?.side && rice ? "Elige el acompañante" : "Elige el arroz"}
          </button>
        </div>
      </div>
    </div>
  );
}
