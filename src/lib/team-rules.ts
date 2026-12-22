/** Panel access rules. Pure so they can be tested and shared by UI and server. */
export type TeamRole = "superadmin" | "owner" | "admin" | "staff" | "caja" | "cocina" | "domiciliario" | "mesero";

/** Restaurant accounts allowed; the hidden developer account is not counted. */
export const MAX_ACCOUNTS = 4;

export const WEAK_PASSWORD_MSG = "La contraseña es muy débil. Debe tener al menos 8 caracteres e incluir mayúsculas, minúsculas, números y símbolos.";
export const PASSWORD_HINT = "Mínimo 8 caracteres con mayúsculas, minúsculas, números y símbolos (ej. Cocina#2026).";
export const isWeakPasswordError = (msg: string | undefined) => !!msg && /weak|pwned|leaked|easy to guess|known to be/i.test(msg);
/** Accounts that count toward the limit: the developer account, delivery riders and waiters never do. */
export const countedAccounts = (list: { role: TeamRole }[]) => list.filter((m) => m.role !== "superadmin" && m.role !== "domiciliario" && m.role !== "mesero").length;

export const ROLE_LABEL: Record<TeamRole, string> = {
  superadmin: "SuperAdmin",
  owner: "Propietario",
  admin: "Administrador",
  staff: "Cocina / Caja",
  caja: "Caja",
  cocina: "Cocina",
  domiciliario: "Domiciliario",
  mesero: "Mesero",
};
/** Operating roles under the admins. "staff" is the older combined Cocina / Caja role. */
const OPERATORS: TeamRole[] = ["staff", "caja", "cocina", "domiciliario", "mesero"];

export const canEditMenu = (r: TeamRole | null | undefined) => r === "superadmin" || r === "owner" || r === "admin";
export const canSetStock = (r: TeamRole | null | undefined) => !!r && (canEditMenu(r) || r === "staff" || r === "caja" || r === "cocina");
/** Dashboard and menu availability: everyone but the delivery role. */
export const canSeeDashboard = (r: TeamRole | null | undefined) => canSetStock(r) && r !== "cocina";
/** Cashiers see only today's numbers; other periods and the QR menu stay with the admins. */
export const canSeeAllPeriods = (r: TeamRole | null | undefined) => canEditMenu(r);
export const canSeeQr = (r: TeamRole | null | undefined) => canEditMenu(r);
export const canUseCaja = (r: TeamRole | null | undefined) => canEditMenu(r) || r === "staff" || r === "caja";
export const canUseKitchen = (r: TeamRole | null | undefined) => canUseCaja(r) || r === "cocina";
export const canDeliver = (r: TeamRole | null | undefined) => r === "domiciliario";
/** Mesero module: waiters, and whoever runs the till, can open tables and send rounds. */
export const canWait = (r: TeamRole | null | undefined) => r === "mesero" || canUseCaja(r);
/** Voiding a receipt and changing caja settings stay with the admins. */
export const canVoid = (r: TeamRole | null | undefined) => canEditMenu(r);
export const canSeeTeam = (r: TeamRole | null | undefined) => canEditMenu(r);

/** Roles the actor may give to a new or existing account. */
export function assignableRoles(actor: TeamRole | null | undefined, existing: { role: TeamRole }[] = []): TeamRole[] {
  const hasOwner = existing.some((m) => m.role === "owner");
  // "staff" (old Cocina / Caja) is no longer offered; existing staff accounts keep working.
  const ops: TeamRole[] = ["caja", "cocina", "mesero", "domiciliario"];
  if (actor === "superadmin") return hasOwner ? ["admin", ...ops] : ["owner", "admin", ...ops];
  if (actor === "owner") return ["admin", ...ops];
  if (actor === "admin") return ops;
  return [];
}

/** Whether the actor may change the password, role or delete the target account. */
export function canManage(actor: TeamRole | null | undefined, target: TeamRole): boolean {
  if (target === "superadmin") return false;
  if (actor === "superadmin") return true;
  if (actor === "owner") return target === "admin" || OPERATORS.includes(target);
  if (actor === "admin") return OPERATORS.includes(target);
  return false;
}

/** The developer account never appears to anyone else. */
export const visibleMembers = <T extends { role: TeamRole }>(actor: TeamRole | null | undefined, list: T[]) =>
  actor === "superadmin" ? list : list.filter((m) => m.role !== "superadmin");

export const canCreate = (count: number) => count < MAX_ACCOUNTS;
