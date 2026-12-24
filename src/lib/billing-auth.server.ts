import { getCookie, getRequest, setResponseHeader } from '@tanstack/react-start/server';
import { createHash } from 'node:crypto';
import { database, rows } from './db.server';
import { canEditMenu, type TeamRole } from './team-rules';
import { lockFor } from './site.server';
import { LOCKED_MSG } from './service';

export async function requireBillingActor(developer = false) {
  setResponseHeader('Cache-Control', 'private, no-store');
  const origin = process.env['APP_ORIGIN'];
  const incoming = getRequest().headers.get('origin');
  if (!origin || (incoming && incoming !== origin)) throw new Error('Solicitud no permitida');
  const hash = createHash('sha256').update(getCookie('hw_session') ?? '').digest('hex');
  const [actor] = await rows<{id:string; role:TeamRole}>(database(), `SELECT a.id,r.role FROM accounts a
    JOIN user_roles r ON r.user_id=a.id JOIN sessions s ON s.user_id=a.id
    WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP() AND s.version=a.session_version`, [hash]);
  if (!actor || !canEditMenu(actor.role) || (developer && actor.role !== 'superadmin')) throw new Error('Sin permiso');
  if (await lockFor(actor.role)) throw new Error(LOCKED_MSG);
  return actor;
}
