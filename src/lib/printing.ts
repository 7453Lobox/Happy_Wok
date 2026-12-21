/**
 * Printing from the till PC. Printer choices live on each computer (they are local devices).
 * With the "Conector de impresoras Happy Wok" running, tickets go straight to each printer in ESC/POS;
 * without it, the browser's print window opens as a fallback.
 */
import { toEscPos, toHtml, type CodePage, type Ticket } from "./tickets";

export type PrinterTarget = { type: "system"; name: string } | { type: "network"; host: string; port: number };
export type PrinterRole = "receipt" | "kitchen" | "dispatch";
export type PrinterConfig = {
  useConnector: boolean;
  port: number;
  targets: Record<PrinterRole, PrinterTarget | null>;
  /** Characters per line: 48 for 80 mm paper, 32 for 58 mm. */
  width: Record<PrinterRole, 48 | 32>;
  copies: Record<PrinterRole, number>;
  codePage: CodePage;
  autoCut: boolean;
  openDrawer: boolean;
};
export const DEFAULT_PRINTERS: PrinterConfig = {
  useConnector: false,
  port: 17777,
  targets: { receipt: null, kitchen: null, dispatch: null },
  width: { receipt: 48, kitchen: 48, dispatch: 48 },
  copies: { receipt: 1, kitchen: 1, dispatch: 1 },
  codePage: "pc850",
  autoCut: true,
  openDrawer: true,
};
export const ROLE_NAME: Record<PrinterRole, string> = { receipt: "Comprobantes de caja", kitchen: "Comandas de cocina", dispatch: "Tickets de despacho" };

const KEY = "hw-printers";
export function loadPrinters(): PrinterConfig {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULT_PRINTERS);
    const p = JSON.parse(raw) as Partial<PrinterConfig>;
    return {
      ...DEFAULT_PRINTERS, ...p,
      targets: { ...DEFAULT_PRINTERS.targets, ...p.targets },
      width: { ...DEFAULT_PRINTERS.width, ...p.width },
      copies: { ...DEFAULT_PRINTERS.copies, ...p.copies },
    };
  } catch { return structuredClone(DEFAULT_PRINTERS); }
}
export function savePrinters(c: PrinterConfig) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* ignore */ } }

const base = (c: PrinterConfig) => `http://127.0.0.1:${c.port}`;
export type ConnectorStatus = { ok: true; version: string; platform: string } | { ok: false };
export async function connectorStatus(c: PrinterConfig = loadPrinters()): Promise<ConnectorStatus> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1500);
    const r = await fetch(`${base(c)}/status`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) return { ok: false };
    const j = await r.json() as { version?: string; platform?: string };
    return { ok: true, version: j.version ?? "", platform: j.platform ?? "" };
  } catch { return { ok: false }; }
}
export async function listSystemPrinters(c: PrinterConfig = loadPrinters()): Promise<{ name: string; default: boolean }[]> {
  const r = await fetch(`${base(c)}/printers`);
  if (!r.ok) throw new Error("El conector no pudo listar las impresoras");
  const j = await r.json() as { printers?: { name: string; default?: boolean }[] };
  return (j.printers ?? []).map((p) => ({ name: p.name, default: !!p.default }));
}

function b64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
async function sendRaw(c: PrinterConfig, target: PrinterTarget, bytes: Uint8Array) {
  const r = await fetch(`${base(c)}/print`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target, data: b64(bytes) }) });
  if (!r.ok) {
    let msg = "La impresora no respondió";
    try { msg = ((await r.json()) as { error?: string }).error || msg; } catch { /* ignore */ }
    throw new Error(msg);
  }
}

/** Browser print window (one dialog). Used when there is no connector or no printer for that role. */
export function printInBrowser(tickets: Ticket[], width: 48 | 32 = 48) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  Object.assign(frame.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open(); doc.write(toHtml(tickets, width)); doc.close();
  const go = () => { frame.contentWindow?.focus(); frame.contentWindow?.print(); setTimeout(() => frame.remove(), 60_000); };
  if (doc.readyState === "complete") setTimeout(go, 50); else frame.onload = go;
}

export type PrintResult = { via: "connector" | "browser" };
/** Prints a ticket on the printer chosen for its role, falling back to the browser. */
export async function printTicket(role: PrinterRole, ticket: Ticket, opts: { copies?: number } = {}): Promise<PrintResult> {
  const c = loadPrinters();
  const target = c.targets[role] ?? (role === "dispatch" ? c.targets.receipt : null);
  const width = c.width[role];
  const copies = Math.max(1, Math.min(3, opts.copies ?? c.copies[role]));
  if (c.useConnector && target) {
    const bytes = toEscPos(ticket, { width, codePage: c.codePage, cut: c.autoCut, drawer: c.openDrawer });
    for (let k = 0; k < copies; k++) await sendRaw(c, target, k === 0 ? bytes : toEscPos({ ...ticket, drawer: false }, { width, codePage: c.codePage, cut: c.autoCut, drawer: false }));
    return { via: "connector" };
  }
  printInBrowser(Array.from({ length: copies }, () => ticket), width);
  return { via: "browser" };
}
