import { createServerFn } from '@tanstack/react-start';
import { access } from './access.functions';
import type { MenuRow,Stock } from './menu-merge';
import type { SiteMode } from './billing';

/** Public menu overrides plus the site mode chosen by the SuperAdmin (landing + menu, menu only, landing only). */
export type PublicPos={tips:boolean;tipOptions:number[]};
export const getMenuRows=createServerFn({method:'GET'}).handler(async():Promise<{rows:MenuRow[];stock:Stock;siteMode:SiteMode;pos:PublicPos}>=>{
  const result=await access({data:{action:'publicMenu'}});
  if(!result.rows || !result.stock)throw new Error('No se pudo cargar la carta');
  let siteMode:SiteMode='full';
  try{
    const { database, rows } = await import('./db.server');
    const { effectiveMode } = await import('./service');
    const { readService } = await import('./site.server');
    const [s]=await rows<{plan:string;site_mode:string|null}>(database(),'SELECT plan,site_mode FROM subscriptions WHERE id=1');
    if(s) siteMode=effectiveMode(await readService(),s.plan,s.site_mode);
  }catch{ /* before update.sql runs, keep the full site */ }
  const { publicPos } = await import('./pos.server');
  return {rows:result.rows,stock:result.stock,siteMode,pos:await publicPos()};
});
