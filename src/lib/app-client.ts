import { access } from './access.functions';
import type { MenuRow } from './menu-merge';
import type { LockInfo } from './service';
const notify=(event:string)=>window.dispatchEvent(new CustomEvent('hw-auth',{detail:event}));
async function call(action: 'me'|'login'|'logout'|'forgot'|'adminMenu'|'saveMenu'|'deleteMenu'|'stock',payload?:unknown) {return access({data:{action,payload}});}
export const appClient = {
 auth: {
  async getUser() {const r=await call('me');return {data:{user:'user' in r?r.user:null,locked:('locked' in r?r.locked:null) as LockInfo|null}};},
  onAuthStateChange(cb:(event:string,session:unknown)=>void) {const listener=()=>{void call('me').then(r=>cb('user' in r && r.user?'SIGNED_IN':'SIGNED_OUT','user' in r?r.user:null));};window.addEventListener('hw-auth',listener);return {data:{subscription:{unsubscribe:()=>window.removeEventListener('hw-auth',listener)}}};},
  async signInWithPassword(p:{email:string;password:string}):Promise<{error:Error|null;locked?:LockInfo}> {try {const r=await call('login',p);if('locked' in r&&r.locked)return {error:null,locked:r.locked};notify('SIGNED_IN');return {error:null};}catch(e){return {error:e instanceof Error?e:new Error('No se pudo ingresar')}}},
  async signOut(){await call('logout');notify('SIGNED_OUT');},
  async resetPasswordForEmail(email:string,_options?:unknown){try{await call('forgot',{email});return {error:null};}catch(e){return {error:e instanceof Error?e:new Error('No se pudo completar')}}},
 },
};
export async function adminMenu() {const r=await call('adminMenu'); if(!r.rows || !r.stock)throw new Error('No se pudo cargar'); return r;}
export async function saveMenu(row:MenuRow){await call('saveMenu',row);await call('stock',{item_id:row.id,sold_out:row.sold_out});}
export async function deleteMenu(row:MenuRow){await call('deleteMenu',row);}
export async function setStock(item_id:string,sold_out:boolean){await call('stock',{item_id,sold_out});}
