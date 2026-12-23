import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { queryOptions, useQuery } from "@tanstack/react-query";
import builtInLogo from "@/assets/logo.png";
import { getBrand } from "./brand.functions";
import { brandCss, brandInfo, brandLogoUrl, DEFAULT_BRAND, setCurrentBrand, type Brand } from "./brand";

export const brandQuery = queryOptions({ queryKey: ["brand"], queryFn: () => getBrand(), staleTime: 60_000 });

const make = (b: Brand) => ({ ...b, logoSrc: brandLogoUrl(b, builtInLogo), info: brandInfo(b) });
const Ctx = createContext(make(DEFAULT_BRAND));
/** Restaurant brand in force: `useBrand().name`, `.logoSrc`, `.info.hours`… */
export const useBrand = () => useContext(Ctx);

export function BrandProvider({ initial, children }: { initial: Brand; children: ReactNode }) {
  const { data } = useQuery({ ...brandQuery, initialData: initial });
  const value = useMemo(() => make(data), [data]);
  useEffect(() => { setCurrentBrand(data); }, [data]);
  const css = brandCss(data);
  return (
    <Ctx.Provider value={value}>
      {/* Only validated #RRGGBB values reach this style. */}
      {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
      {children}
    </Ctx.Provider>
  );
}
