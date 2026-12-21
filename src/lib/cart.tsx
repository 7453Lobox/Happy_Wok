import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { cartTotal, lineKey, type CartAddon, type CartLine } from "@/lib/order";
import type { Size } from "@/data/menu";

type AddInput = { itemId: string; name: string; size?: Size | "" | undefined; basePrice: number; qty: number; addons: CartAddon[]; sauces?: string[] | undefined; friesSauces?: string[] | undefined; note?: string | undefined };

type Ctx = {
  lines: CartLine[];
  count: number;
  total: number;
  add: (i: AddInput) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  open: boolean;
  setOpen: (o: boolean) => void;
};

// Keep one context instance across hot reloads so provider and hook always match.
const g = globalThis as { __cartCtx?: React.Context<Ctx | null> };
const CartCtx = (g.__cartCtx ??= createContext<Ctx | null>(null));
const KEY = "hw-cart-v1";

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setLines(parsed.filter((l) => l && typeof l.qty === "number" && l.qty > 0).map((l) => {
          return { ...l, addons: Array.isArray(l.addons) ? l.addons : [], sauces: l.sauces ?? [], friesSauces: l.friesSauces ?? [] };
        }));
      }
    } catch { /* ignore */ }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) try { localStorage.setItem(KEY, JSON.stringify(lines)); } catch { /* ignore */ }
  }, [lines, ready]);

  const add = useCallback((i: AddInput) => {
    const key = lineKey(i.itemId, i.addons, i.sauces, i.friesSauces, i.note, i.size ?? "");
    setLines((prev) => {
      const found = prev.find((l) => l.key === key);
      if (found) return prev.map((l) => (l.key === key ? { ...l, qty: l.qty + i.qty } : l));
      return [...prev, { ...i, key, note: i.note?.trim() || undefined }];
    });
  }, []);

  const setQty = useCallback((key: string, qty: number) => {
    setLines((prev) => (qty <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => (l.key === key ? { ...l, qty } : l))));
  }, []);
  const remove = useCallback((key: string) => setLines((p) => p.filter((l) => l.key !== key)), []);
  const clear = useCallback(() => setLines([]), []);

  const value = useMemo(
    () => ({ lines, count: lines.reduce((s, l) => s + l.qty, 0), total: cartTotal(lines), add, setQty, remove, clear, open, setOpen }),
    [lines, add, setQty, remove, clear, open],
  );
  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}

export function useCart() {
  const c = useContext(CartCtx);
  if (!c) throw new Error("useCart fuera de CartProvider");
  return c;
}
