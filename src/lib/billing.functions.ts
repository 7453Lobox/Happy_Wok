import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { modulesMonthly, monthlyAmount, normalizeMode, PERIODS, planLabel } from './billing';
import { livePromos, paymentConcept, promoPrice } from './promos';
import { today } from './service';
const referenceSchema = z.object({reference:z.string().min(3).max(80)});

export const getBilling = createServerFn({method:'POST'}).handler(async () => {
  const {requireBillingActor} = await import('./billing-auth.server');
  const actor = await requireBillingActor();
  const {database,rows} = await import('./db.server');
  const {normalizeSub,normalizePayment,readPricing} = await import('./billing.server');
  const db=database();
  const pricing=await readPricing(db);
  const {normalizeLimits}=await import('./team-rules');
  const [lim]=await rows<{value:string|null}>(db,"SELECT value FROM site_settings WHERE `key`='role_limits'");
  let roleLimits=normalizeLimits(null);try{roleLimits=normalizeLimits(lim?.value?JSON.parse(lim.value):null);}catch{/* factory limits */}
  const [sub] = await rows<import('./billing.types').Subscription>(db,'SELECT id,plan,started_at,paid_until,cycle_end,site_mode,landing_bonus FROM subscriptions WHERE id=1');
  const payments = await rows<import('./billing.types').Payment>(db,'SELECT id,reference,invoice_no,concept,months,amount,method,status,created_at,paid_at,period_start,period_end FROM payments ORDER BY created_at DESC LIMIT 1000');
  const [usage] = await rows<{cuentas:number}>(db,"SELECT COUNT(*) AS cuentas FROM user_roles WHERE role<>'superadmin'");
  const {getModules}=await import('./pos.server');
  const modules=await getModules(db).catch(()=>null);
  const {readProvider}=await import('./provider.server');
  const {readPromos,usedPromos}=await import('./promos.server');
  // Only what the restaurant may see and use by itself today.
  const promos=sub?livePromos(await readPromos(db),sub.plan,today(),await usedPromos(db,true)).filter(p=>p.visible):[];
  return {promos,pricing,maxAccounts:Object.values(roleLimits).reduce((s,n)=>s+n,0),modules,sub:sub ? normalizeSub(sub) : null,payments:payments.map(normalizePayment),cuentas:Number(usage?.cuentas ?? 0),developer:actor.role==='superadmin',wompiReady:!!(process.env['WOMPI_PUBLIC_KEY'] && process.env['WOMPI_INTEGRITY_SECRET'] && process.env['WOMPI_EVENTS_SECRET'] && process.env['WOMPI_PRIVATE_KEY']),provider:await readProvider(db)};
});

export const startPayment = createServerFn({method:'POST'})
  .inputValidator((d:unknown)=>z.object({kind:z.enum(['month','semester','year']),method:z.enum(['wompi','nequi','bancolombia','daviplata']),origin:z.string().url(),amount:z.number().int().positive()}).parse(d))
  .handler(async ({data})=>{
    const {requireBillingActor} = await import('./billing-auth.server');
    const actor=await requireBillingActor();
    const {database,rows}=await import('./db.server');
    const {normalizeSub,sha256Hex,readPricing}=await import('./billing.server');
    const db=database();
    const pricing=await readPricing(db);
    const [raw]=await rows<import('./billing.types').Subscription>(db,'SELECT id,plan,started_at,paid_until,cycle_end,site_mode,landing_bonus FROM subscriptions WHERE id=1');
    if(!raw)throw new Error('No se encontró la suscripción');
    const s=normalizeSub(raw),months=PERIODS[data.kind].months;
    const {getModules}=await import('./pos.server');
    const monthly=monthlyAmount(s.plan,0,modulesMonthly(await getModules(db),pricing),pricing);
    if(monthly<=0)throw new Error('Tu plan no tiene mensualidad');
    const {readProvider}=await import('./provider.server');
    const provider=await readProvider(db);
    if(data.method!=='wompi'&&!provider.accounts[data.method].on)return {ok:false as const,error:'Ese método de pago ya no está disponible. Elige otro.'};
    const origin=process.env['APP_ORIGIN']!;
    const reference=`HW-${Date.now()}-${crypto.randomUUID().slice(0,8)}`;
    const label=planLabel(s.plan,normalizeMode(s.plan,s.site_mode),pricing);
    const {readPromos,usedPromos}=await import('./promos.server');
    const pub=process.env['WOMPI_PUBLIC_KEY']??'',sec=process.env['WOMPI_INTEGRITY_SECRET']??'';
    if(data.method==='wompi'&&(!pub||!sec||!process.env['WOMPI_EVENTS_SECRET']||!process.env['WOMPI_PRIVATE_KEY']))return {ok:false as const,error:'El pago con Wompi aún no está activado. Usa otro método o escríbenos.'};
    let amount=0,concept='';
    // The subscription row is the lock: two payments at once cannot take the same promotion.
    const conn=await db.getConnection();
    try{
      await conn.beginTransaction();
      await rows(conn,'SELECT id FROM subscriptions WHERE id=1 FOR UPDATE');
      const live=livePromos(await readPromos(conn),s.plan,today(),await usedPromos(conn,true)).filter(p=>p.visible);
      const q=promoPrice(data.kind,monthly,pricing,live);
      if(q.amount!==data.amount){await conn.rollback();return {ok:false as const,error:'El valor cambió. Revisa el nuevo valor antes de pagar.',changed:true};}
      amount=q.amount;concept=paymentConcept(data.kind,label,q.percent,q.promo);
      await conn.execute("INSERT INTO payments(id,reference,concept,months,amount,method,status,created_by,notify_status,promo_id) VALUES (?,?,?,?,?,?,'pending',?,'manual',?)",[crypto.randomUUID(),reference,concept,months,amount,data.method,actor.id,q.promo?.id??null]);
      await conn.commit();
    }catch(e){await conn.rollback();throw e;}finally{conn.release();}
    let url:string|null=null;
    if(data.method==='wompi'){
      const cents=amount*100,sig=await sha256Hex(`${reference}${cents}COP${sec}`);
      url=`https://checkout.wompi.co/p/?${new URLSearchParams({'public-key':pub,currency:'COP','amount-in-cents':String(cents),reference,'signature:integrity':sig,'redirect-url':`${origin}/admin`})}`;
    }
    const {providerWa}=await import('./provider');
    const {readBrand}=await import('./brand.server');
    const message=`Nuevo pago por confirmar · ${(await readBrand(db)).name}\nPlan: ${concept}\nMonto: $${amount.toLocaleString('es-CO')} COP\nMétodo: ${data.method}\nReferencia: ${reference}\nConfirmar: ${origin}/admin/confirmar?ref=${encodeURIComponent(reference)}`;
    return {ok:true as const,url,reference,amount,noticeUrl:providerWa(provider,message)};
  });
export const confirmPayment=createServerFn({method:'POST'}).inputValidator((d:unknown)=>referenceSchema.parse(d)).handler(async({data})=>{
  const {requireBillingActor}=await import('./billing-auth.server');await requireBillingActor(true);
  const {applyPayment}=await import('./billing.server');await applyPayment(data.reference);return {ok:true};
});
export const getPaymentForReview=createServerFn({method:'POST'}).inputValidator((d:unknown)=>referenceSchema.parse(d)).handler(async({data})=>{
  const {requireBillingActor}=await import('./billing-auth.server');await requireBillingActor(true);
  const {database,rows}=await import('./db.server');const {normalizePayment}=await import('./billing.server');
  const [p]=await rows<import('./billing.types').Payment>(database(),'SELECT id,reference,invoice_no,concept,months,amount,method,status,created_at,paid_at,period_start,period_end FROM payments WHERE reference=?',[data.reference]);
  return {allowed:true as const,payment:p?normalizePayment(p):null};
});
