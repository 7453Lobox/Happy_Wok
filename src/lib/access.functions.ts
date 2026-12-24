import { createServerFn, createMiddleware } from '@tanstack/react-start';
import { getCookie, setCookie, getRequest } from '@tanstack/react-start/server';
import { z } from 'zod';
import { canEditMenu, canSetStock, canSeeTeam, assignableRoles, canManage, visibleMembers, normalizeLimits, roleCounts, roleFull, limitSlot, ROLE_LABEL, LIMITED_ROLES, MAX_ROLE_LIMIT, WEAK_PASSWORD_MSG, type TeamRole } from './team-rules';
import { MENU } from '@/data/menu';
import type { MenuRow } from './menu-merge';

const pass = z.string().min(8, WEAK_PASSWORD_MSG).max(72).refine(p => new TextEncoder().encode(p).length<=72 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && /[^a-zA-Z0-9]/.test(p), WEAK_PASSWORD_MSG);
const roleSchema = z.enum(['owner','admin','staff','caja','cocina','domiciliario','mesero']);
const menuSchema = z.object({ id: z.string().regex(/^[a-zA-Z0-9_-]+$/).max(100), category_id: z.string().refine(id => MENU.some(c => c.id === id)), name: z.string().trim().min(1).max(80), price: z.number().int().min(0).max(2000000), price_large: z.number().int().min(0).max(2000000).nullable(), cost: z.number().int().min(0).max(2000000).nullable(), cost_large: z.number().int().min(0).max(2000000).nullable(), description: z.string().max(400).nullable(), tag: z.string().max(30).nullable(), serves: z.string().max(30).nullable(), img: z.string().max(2000000).nullable().refine(v => !v || /^https:\/\//.test(v) || /^\/assets\/[a-zA-Z0-9_./-]+$/.test(v) || /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(v)), visible: z.boolean(), sold_out: z.boolean(), deleted: z.boolean(), is_custom: z.boolean(), sort: z.number().int() });
type Member = { id: string; email: string; display_name: string | null; role: TeamRole; lastSignIn: string | null; password_hash: string | null; session_version: number };
const COOKIE = 'hw_session';
const publicFields = 'id,category_id,name,price,price_large,description,tag,serves,img,visible,sold_out,deleted,is_custom,sort';
const fields = `${publicFields},cost,cost_large`;
/** Name shown in the panel, tickets and the till so everyone knows who is who. */
const personName = z.string().trim().min(2, 'Escribe el nombre (mínimo 2 letras)').max(60, 'El nombre es muy largo');
const memberSql = 'SELECT a.*, r.role, a.last_sign_in AS lastSignIn FROM accounts a JOIN user_roles r ON r.user_id=a.id';
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const normalize = (r: MenuRow) => ({ ...r, price: Number(r.price), price_large: num(r.price_large), cost: num(r.cost), cost_large: num(r.cost_large), visible: !!r.visible, sold_out: !!r.sold_out, deleted: !!r.deleted, is_custom: !!r.is_custom });
const safeErrors = createMiddleware().server(async ({ next }) => {
  try { return await next(); }
  catch (error) {
    if (error instanceof z.ZodError) throw new Error(error.issues[0]?.message ?? 'Datos no válidos');
    if (error && typeof error==='object' && 'code' in error) {
      console.error('Fallo de datos', String(error.code));
      throw new Error('No se pudo completar la operación');
    }
    throw error;
  }
});

export const access = createServerFn({ method: 'POST' })
 .middleware([safeErrors])
 .inputValidator((input: unknown) => z.object({ action: z.enum(['me','login','logout','forgot','reset','changePassword','publicMenu','adminMenu','saveMenu','deleteMenu','stock','team','createMember','setMemberPassword','setMemberRole','setMemberName','setMyName','getRoleLimits','setRoleLimits','deleteMember','getQrLogo','setQrLogo']), payload: z.unknown().optional() }).parse(input))
 .handler(async ({ data }) => {
  const { database, rows } = await import('./db.server');
  const { createHash, randomBytes, randomUUID } = await import('node:crypto');
  const bcrypt = await import('bcryptjs');
  const db = database();
  const sha = (v: string) => createHash('sha256').update(v).digest('hex');
  const request = getRequest();
  const origin = process.env['APP_ORIGIN'];
  if (!origin) throw new Error('Configura APP_ORIGIN');
  if (request.headers.get('origin') && request.headers.get('origin') !== origin && request.headers.get('origin') !== new URL(request.url).origin) throw new Error('Solicitud no permitida');
  const cookieOptions = { httpOnly: true, secure: new URL(origin).protocol === 'https:', sameSite: 'lax' as const, path: '/' };
  const [actor] = await rows<Member>(db, `${memberSql} JOIN sessions s ON s.user_id=a.id WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP() AND s.version=a.session_version`, [sha(getCookie(COOKIE) ?? '')]);
  const p = data.payload;
  const issueSession = async (u: Member) => {
    const token = randomBytes(32).toString('hex');
    await db.execute('DELETE FROM sessions WHERE expires_at<UTC_TIMESTAMP()');
    await db.execute('INSERT INTO sessions(token_hash,user_id,version,expires_at) VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(), INTERVAL 12 HOUR))', [sha(token), u.id, u.session_version]);
    setCookie(COOKIE, token, { ...cookieOptions, maxAge: 43200 });
  };
  const invalidate = async (conn: typeof db | Awaited<ReturnType<typeof db.getConnection>>, id: string) => {
    await conn.execute('UPDATE accounts SET session_version=session_version+1 WHERE id=?',[id]);
    await conn.execute('DELETE FROM sessions WHERE user_id=?',[id]);
  };
  const { lockFor } = await import('./site.server');
  const { LOCKED_MSG } = await import('./service');
  // Service suspended or closed (Super Admin → Gestionar): the team keeps its accounts but cannot use the panel.
  const locked = actor ? await lockFor(actor.role) : null;
  if (data.action === 'me') return { user: actor ? { id: actor.id, email: actor.email, name: actor.display_name ?? '' } : null, role: actor && !locked ? actor.role : null, locked };
  if (data.action === 'publicMenu' || data.action === 'adminMenu') {
    if (data.action === 'adminMenu' && !actor) throw new Error('Inicia sesión');
    if (data.action === 'adminMenu' && locked) throw new Error(LOCKED_MSG);
    // Include hidden overrides so bundled base dishes cannot reappear as visible; costs stay admin-only.
    const list = await rows<MenuRow>(db, `SELECT ${data.action === 'adminMenu' ? fields : publicFields} FROM menu_items`);
    const stock = await rows<{item_id:string; sold_out:boolean}>(db,'SELECT item_id,sold_out FROM menu_stock');
    const safeList = list.map(normalize).map(r => data.action==='publicMenu' && (!r.visible || r.deleted)
      ? { ...r, name:'', description:null, img:null, price:0, price_large:null, tag:null, serves:null }
      : r);
    return { rows: safeList, stock: Object.fromEntries(stock.map(s => [s.item_id, !!s.sold_out])) };
  }
  if (data.action === 'getQrLogo') {
    if (!actor || locked || !canEditMenu(actor.role)) throw new Error('Sin permiso');
    const [r] = await rows<{value:string|null}>(db,"SELECT value FROM site_settings WHERE `key`='qr_logo'");
    return { value: r?.value ?? null };
  }
  if (data.action === 'login') {
    const d = z.object({email:z.string().trim().toLowerCase().email().max(255),password:z.string().max(72)}).parse(p);
    const [u] = await rows<Member>(db, `${memberSql} WHERE a.email=?`,[d.email]);
    // Dummy hash keeps absent-account checks close to the normal password path.
    const valid = await bcrypt.compare(d.password,u?.password_hash ?? '$2b$12$C6UzMDM.H6dfI/f/IKcEe.9W9V7jqO4XJQ/bYLJuSyPo1cUjeWSGS');
    if (!u || !u.password_hash || !valid) throw new Error('Correo o contraseña incorrectos');
    // The reason is only shown to someone with a valid account, and no session is opened.
    const lock = await lockFor(u.role);
    if (lock) return { ok: false, locked: lock };
    await db.execute('UPDATE accounts SET last_sign_in=UTC_TIMESTAMP() WHERE id=?',[u.id]);
    await issueSession(u); return {ok:true};
  }
  if (data.action === 'logout') {
    await db.execute('DELETE FROM sessions WHERE token_hash=?',[sha(getCookie(COOKIE) ?? '')]);
    setCookie(COOKIE,'',{...cookieOptions,maxAge:0}); return {ok:true};
  }
  if (data.action === 'forgot') {
    const {email} = z.object({email:z.string().trim().toLowerCase().email().max(255)}).parse(p);
    const smtpUrl = process.env['SMTP_URL'], from = process.env['SMTP_FROM'];
    if (!smtpUrl || !from) throw new Error('La recuperación por correo no está configurada. Contacta al administrador.');
    const [u] = await rows<Member>(db,`${memberSql} WHERE a.email=?`,[email]);
    if (u) {
      const token = randomBytes(32).toString('hex');
      await db.execute('DELETE FROM password_resets WHERE expires_at<UTC_TIMESTAMP()');
      await db.execute('INSERT INTO password_resets VALUES (?,?,DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 MINUTE))',[sha(token),u.id]);
      const {default:nodemailer} = await import('nodemailer');
      const {readBrand} = await import('./brand.server');
      const brand = await readBrand(db);
      try { await nodemailer.createTransport(smtpUrl).sendMail({from,to:email,subject:`Recupera tu acceso · ${brand.name}`,text:`Crea tu nueva contraseña: ${origin}/reset-password?token=${token}\nEl enlace vence en 30 minutos. Si no lo solicitaste, ignora este correo.`}); }
      catch { await db.execute('DELETE FROM password_resets WHERE token_hash=?',[sha(token)]); console.error('No se pudo enviar recuperación de acceso'); }
    }
    return {ok:true};
  }
  if (data.action === 'reset') {
    const d = z.object({token:z.string().regex(/^[a-f0-9]{64}$/),password:pass}).parse(p);
    const hash = await bcrypt.hash(d.password,12);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      const [reset] = await rows<{user_id:string}>(conn,'SELECT user_id FROM password_resets WHERE token_hash=? AND expires_at>UTC_TIMESTAMP() FOR UPDATE',[sha(d.token)]);
      if (!reset) throw new Error('El enlace venció. Pide uno nuevo.');
      await conn.execute('UPDATE accounts SET password_hash=? WHERE id=?',[hash,reset.user_id]);
      await invalidate(conn,reset.user_id);
      await conn.execute('DELETE FROM password_resets WHERE user_id=?',[reset.user_id]);
      await conn.commit(); return {ok:true};
    } catch(e) {await conn.rollback(); throw e;} finally {conn.release();}
  }
  if (!actor) throw new Error('Inicia sesión');
  if (locked) throw new Error(LOCKED_MSG);
  if (data.action === 'setMyName') {
    const d = z.object({name:personName}).parse(p);
    await db.execute('UPDATE accounts SET display_name=? WHERE id=?',[d.name,actor.id]);
    return {ok:true};
  }
  if (data.action === 'changePassword') {
    const d = z.object({current:z.string().max(72),password:pass}).parse(p);
    if (!actor.password_hash || !await bcrypt.compare(d.current,actor.password_hash)) throw new Error('La contraseña actual no es correcta');
    const hash = await bcrypt.hash(d.password,12);
    const conn = await db.getConnection();
    try { await conn.beginTransaction(); await conn.execute('UPDATE accounts SET password_hash=? WHERE id=?',[hash,actor.id]); await invalidate(conn,actor.id); await conn.commit(); }
    catch(e) {await conn.rollback(); throw e;} finally {conn.release();}
    await issueSession({...actor,session_version:actor.session_version+1}); return {ok:true};
  }
  if (data.action === 'setQrLogo') {
    if (!canEditMenu(actor.role)) throw new Error('No tienes permiso para cambiar el logo');
    const {value} = z.object({value:z.string().max(2000000).regex(/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/).nullable()}).parse(p);
    if (value) await db.execute("INSERT INTO site_settings(`key`,value) VALUES ('qr_logo',?) ON DUPLICATE KEY UPDATE value=VALUES(value)",[value]);
    else await db.execute("DELETE FROM site_settings WHERE `key`='qr_logo'");
    return {ok:true};
  }
  if (data.action === 'stock') {
    if (!canSetStock(actor.role)) throw new Error('Sin permiso');
    const d=z.object({item_id:z.string().regex(/^[a-zA-Z0-9_-]+$/).max(100),sold_out:z.boolean()}).parse(p);
    await db.execute('INSERT INTO menu_stock VALUES (?,?) ON DUPLICATE KEY UPDATE sold_out=VALUES(sold_out)',[d.item_id,d.sold_out]); return {ok:true};
  }
  if (data.action === 'saveMenu' || data.action === 'deleteMenu') {
    if (!canEditMenu(actor.role)) throw new Error('Sin permiso');
    const d = menuSchema.parse(p);
    const isBase = MENU.some(c => c.items.some(i => i.id === d.id));
    if (d.is_custom === isBase) throw new Error('Tipo de plato no válido');
    if (data.action === 'deleteMenu' && !isBase) await db.execute('DELETE FROM menu_items WHERE id=?',[d.id]);
    else { const values=fields.split(',').map(k => k==='deleted' && data.action==='deleteMenu' ? true : d[k as keyof typeof d]); await db.execute(`INSERT INTO menu_items (${fields}) VALUES (${values.map(()=>'?').join(',')}) ON DUPLICATE KEY UPDATE ${fields.split(',').filter(k=>k!=='id').map(k=>`${k}=VALUES(${k})`).join(',')}`,values); }
    return {ok:true};
  }
  const readLimits = async (c: typeof db | Awaited<ReturnType<typeof db.getConnection>>) => {
    const [r] = await rows<{value:string|null}>(c,"SELECT value FROM site_settings WHERE `key`='role_limits'");
    try { return normalizeLimits(r?.value ? JSON.parse(r.value) : null); } catch { return normalizeLimits(null); }
  };
  // Super Admin: how many accounts of each role this restaurant may have.
  if (data.action === 'getRoleLimits' || data.action === 'setRoleLimits') {
    if (actor.role !== 'superadmin') throw new Error('Sin permiso');
    if (data.action === 'setRoleLimits') {
      const n = z.number().int().min(0).max(MAX_ROLE_LIMIT);
      const d = z.object(Object.fromEntries(LIMITED_ROLES.map((r) => [r, n])) as Record<(typeof LIMITED_ROLES)[number], typeof n>).parse(p);
      await db.execute("INSERT INTO site_settings(`key`,value) VALUES ('role_limits',?) ON DUPLICATE KEY UPDATE value=VALUES(value)",[JSON.stringify(d)]);
    }
    const all = await rows<Member>(db, memberSql);
    return { limits: await readLimits(db), counts: roleCounts(all) };
  }
  if (!canSeeTeam(actor.role)) throw new Error('Sin permiso');
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute('SELECT id FROM app_lock WHERE id=1 FOR UPDATE');
    const [fresh] = await rows<Member>(conn, `${memberSql} WHERE a.id=?`, [actor.id]);
    if (!fresh || fresh.role!==actor.role || fresh.session_version!==actor.session_version) throw new Error('La sesión cambió. Inicia sesión de nuevo.');
    const members=await rows<Member>(conn,memberSql);
    const safe=members.map(m=>({id:m.id,email:m.email,name:m.display_name ?? '',role:m.role,lastSignIn:m.lastSignIn}));
    const limits=await readLimits(conn);
    const full=(role:TeamRole,ignore?:string)=>{if(roleFull(role,safe,limits,ignore)){const s=limitSlot(role)!;throw new Error(`No hay cupo para otra cuenta de ${ROLE_LABEL[s]} (límite: ${limits[s]}). Elimina una o pide ampliar el plan.`);}};
    if(data.action==='team') {await conn.commit(); return {limits,counts:roleCounts(safe),members:visibleMembers(actor.role,safe),assignable:assignableRoles(actor.role,safe)};}
    if(data.action==='createMember') {
      const d=z.object({name:personName,email:z.string().trim().toLowerCase().email().max(255),password:pass,role:roleSchema}).parse(p);
      if(!assignableRoles(actor.role,safe).includes(d.role)) throw new Error('No puedes asignar ese rol');
      full(d.role);
      const id=randomUUID();
      await conn.execute('INSERT INTO accounts(id,email,display_name,password_hash) VALUES (?,?,?,?)',[id,d.email,d.name,await bcrypt.hash(d.password,12)]);
      await conn.execute('INSERT INTO user_roles VALUES (?,?)',[id,d.role]);
    } else {
      const d=z.object({id:z.string().uuid(),password:pass.optional(),role:roleSchema.optional(),name:personName.optional()}).parse(p);
      const target=members.find(m=>m.id===d.id);
      if(!target || d.id===actor.id || !canManage(actor.role,target.role)) throw new Error('No puedes modificar esta cuenta');
      if(data.action==='setMemberName') await conn.execute('UPDATE accounts SET display_name=? WHERE id=?',[personName.parse(d.name),d.id]);
      if(data.action==='deleteMember') await conn.execute('DELETE FROM accounts WHERE id=?',[d.id]);
      if(data.action==='setMemberPassword') {const password=pass.parse(d.password);await conn.execute('UPDATE accounts SET password_hash=? WHERE id=?',[await bcrypt.hash(password,12),d.id]);await invalidate(conn,d.id);await conn.execute('DELETE FROM password_resets WHERE user_id=?',[d.id]);}
      if(data.action==='setMemberRole') {const role=roleSchema.parse(d.role);if(!assignableRoles(actor.role,safe).includes(role))throw new Error('No puedes asignar ese rol');if(limitSlot(role)!==limitSlot(target.role))full(role,d.id);await conn.execute('UPDATE user_roles SET role=? WHERE user_id=?',[role,d.id]);await invalidate(conn,d.id);}
    }
    await conn.commit(); return {ok:true};
  } catch(e) {await conn.rollback(); if(e && typeof e==='object' && 'code' in e && e.code==='ER_DUP_ENTRY')throw new Error('Ese correo ya tiene una cuenta'); throw e;} finally {conn.release();}
 });
