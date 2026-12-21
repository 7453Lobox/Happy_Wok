import { queryOptions } from "@tanstack/react-query";
import { getMenuRows } from "@/lib/menu.functions";

/** Live menu overrides (prices, hidden, sold out) shared by the home page and the menu page. */
export const menuRowsQuery = queryOptions({ queryKey: ["menu-rows"], queryFn: () => getMenuRows(), staleTime: 15_000 });
