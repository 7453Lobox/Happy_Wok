import { getCookie, getRequest, setResponseHeader } from '@tanstack/react-start/server';
import { createHash, randomUUID } from 'node:crypto';
import { database, rows } from './db.server';
import { MENU } from '@/data/menu';
import { publicMenu, type MenuRow, type Stock } from './menu-merge';
import { demoOrders } from './demo-data';

type Actor = { id: string; role: string; password_hash: string | null };

/** Only the SuperAdmin may load or erase sample data; the request must come from the site itself. */
export async function requireSuperadmin(): Promise<Actor> {
  setResponseHeader('Cache-Control', 'private, no-store');
  const origin = process.env['APP_ORIGIN'];
  const incoming = getRequest().headers.get('origin');
  if (!origin || (incoming && incoming !== origin)) throw new Error('Solicitud no permitida');
  const hash = createHash('sha256').update(getCookie('hw_session') ?? '').digest('hex');
  const [actor] = await rows<Actor>(database(), `SELECT a.id,r.role,a.password_hash FROM accounts a
    JOIN user_roles r ON r.user_id=a.id JOIN sessions s ON s.user_id=a.id
    WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP() AND s.version=a.session_version`, [hash]);
  if (!actor || actor.role !== 'superadmin') throw new Error('Solo el SuperAdmin puede hacer esto');
  return actor;
}

export async function demoStatus() {
  const [r] = await rows<{ demo: number; real: number }>(database(), 'SELECT COALESCE(SUM(is_demo=1),0) AS demo, COALESCE(SUM(is_demo=0),0) AS `real` FROM orders');
  return { demo: Number(r?.demo ?? 0), real: Number(r?.real ?? 0) };
}

const sql = (d: Date) => d.toISOString().slice(0, 23).replace('T', ' ');

/** Replaces any previous sample orders with a fresh set covering the last `days` days. */
export async function seedDemo(days: number) {
  const db = database();
  const list = (await rows<MenuRow>(db, 'SELECT id,category_id,name,price,price_large,description,tag,serves,img,visible,sold_out,deleted,is_custom,sort FROM menu_items'))
    .map((r) => ({ ...r, price: Number(r.price), price_large: r.price_large == null ? null : Number(r.price_large), visible: !!r.visible, sold_out: !!r.sold_out, deleted: !!r.deleted, is_custom: !!r.is_custom }));
  const stockRows = await rows<{ item_id: string; sold_out: boolean }>(db, 'SELECT item_id,sold_out FROM menu_stock');
  const stock: Stock = Object.fromEntries(stockRows.map((s) => [s.item_id, !!s.sold_out]));
  const orders = demoOrders(publicMenu(MENU, list, stock), { days, seed: Date.now() % 100000 });
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute('DELETE FROM orders WHERE is_demo=1');
    for (let i = 0; i < orders.length; i += 100) {
      const chunk = orders.slice(i, i + 100).map((o) => ({ o, id: randomUUID() }));
      await conn.execute(
        `INSERT INTO orders (id,client_token,customer_name,customer_phone,delivery,table_number,address,payment,cash_with,notes,status,total,created_at,confirmed_at,updated_at,is_demo) VALUES ${chunk.map(() => '(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)').join(',')}`,
        chunk.flatMap(({ o, id }) => [id, randomUUID(), o.name, o.phone, o.delivery, o.table, o.address, o.payment, o.cashWith, '', o.status, o.total,
          sql(o.createdAt), o.status === 'confirmed' ? sql(new Date(o.createdAt.getTime() + 6 * 60_000)) : null, sql(o.createdAt)]),
      );
      const items = chunk.flatMap(({ o, id }) => o.lines.map((l) => ({ l, orderId: id })));
      for (let j = 0; j < items.length; j += 200) {
        const part = items.slice(j, j + 200);
        await conn.execute(
          `INSERT INTO order_items (id,order_id,item_id,category_id,name,unit_base_price,unit_cost,quantity,unit_addons_total,line_total,addons,sauces,fries_sauces,note) VALUES ${part.map(() => "(?,?,?,?,?,?,?,?,0,?,'[]',?,?,'')").join(',')}`,
          part.flatMap(({ l, orderId }) => [randomUUID(), orderId, l.itemId, l.categoryId, l.name, l.unitBasePrice, l.unitCost, l.quantity, l.lineTotal, JSON.stringify(l.sauces), JSON.stringify(l.friesSauces)]),
        );
      }
    }
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  return { created: orders.length };
}

export async function clearDemo() {
  const [r] = await database().execute('DELETE FROM orders WHERE is_demo=1') as unknown as [{ affectedRows: number }];
  return { deleted: r.affectedRows };
}

/** Erases every order, real ones included. Needs the SuperAdmin's own password (2FA comes later). */
export async function clearAll(actor: Actor, password: string) {
  const bcrypt = await import('bcryptjs');
  if (!actor.password_hash || !(await bcrypt.compare(password, actor.password_hash))) throw new Error('Contraseña incorrecta');
  const [r] = await database().execute('DELETE FROM orders') as unknown as [{ affectedRows: number }];
  return { deleted: r.affectedRows };
}
