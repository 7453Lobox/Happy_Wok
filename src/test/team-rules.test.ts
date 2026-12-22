import { describe, expect, it } from "vitest";
import { countedAccounts, MAX_ACCOUNTS, assignableRoles, canCreate, canDeliver, canEditMenu, canManage, canSetStock, canUseCaja, canUseKitchen, canVoid, canWait, visibleMembers } from "@/lib/team-rules";

describe("team access", () => {
  it("allows at most 4 restaurant accounts, superadmin not counted", () => {
    expect(MAX_ACCOUNTS).toBe(4);
    expect(canCreate(3)).toBe(true);
    expect(canCreate(4)).toBe(false);
    expect(countedAccounts([{ role: "superadmin" }, { role: "owner" }, { role: "staff" }])).toBe(2);
  });
  it("superadmin is hidden from everyone else and cannot be touched", () => {
    const list = [{ role: "superadmin" as const }, { role: "owner" as const }];
    expect(visibleMembers("owner", list)).toEqual([{ role: "owner" }]);
    expect(visibleMembers("superadmin", list)).toHaveLength(2);
    expect(canManage("owner", "superadmin")).toBe(false);
  });
  it("only superadmin can delete or change the owner", () => {
    expect(canManage("superadmin", "owner")).toBe(true);
    expect(canManage("admin", "owner")).toBe(false);
    expect(canManage("owner", "owner")).toBe(false);
  });
  it("staff only changes availability", () => {
    expect(canSetStock("staff")).toBe(true);
    expect(canEditMenu("staff")).toBe(false);
    expect(assignableRoles("staff")).toEqual([]);
  });
  it("there can only be one owner", () => {
    expect(assignableRoles("superadmin", [{ role: "owner" }])).not.toContain("owner");
    expect(assignableRoles("owner")).toEqual(["admin", "caja", "cocina", "mesero", "domiciliario"]);
    expect(assignableRoles("admin")).not.toContain("staff");
    expect(canManage("admin", "staff")).toBe(true);
  });
  it("caja, cocina and domiciliario roles", () => {
    expect(canUseCaja("caja")).toBe(true);
    expect(canUseCaja("cocina")).toBe(false);
    expect(canUseKitchen("cocina")).toBe(true);
    expect(canSetStock("domiciliario")).toBe(false);
    expect(canDeliver("domiciliario")).toBe(true);
    expect(canVoid("caja")).toBe(false);
    expect(canVoid("admin")).toBe(true);
    expect(canManage("admin", "domiciliario")).toBe(true);
    expect(countedAccounts([{ role: "owner" }, { role: "domiciliario" }, { role: "caja" }])).toBe(2);
  });
  it("mesero role: tables only, outside the account limit", () => {
    expect(canWait("mesero")).toBe(true);
    expect(canWait("caja")).toBe(true);
    expect(canWait("admin")).toBe(true);
    expect(canWait("cocina")).toBe(false);
    expect(canWait("domiciliario")).toBe(false);
    expect(canUseCaja("mesero")).toBe(false);
    expect(canSetStock("mesero")).toBe(false);
    expect(canVoid("mesero")).toBe(false);
    expect(canManage("admin", "mesero")).toBe(true);
    expect(countedAccounts([{ role: "owner" }, { role: "mesero" }, { role: "mesero" }, { role: "caja" }])).toBe(2);
  });
});

describe("v4.2 · cashier sees only today and no QR menu", () => {
  it("only admins see other periods and the QR tab", async () => {
    const { canSeeAllPeriods, canSeeQr, canSeeDashboard } = await import("@/lib/team-rules");
    expect(canSeeDashboard("caja")).toBe(true);
    expect(canSeeAllPeriods("caja")).toBe(false);
    expect(canSeeQr("caja")).toBe(false);
    expect(canSeeAllPeriods("staff")).toBe(false);
    for (const r of ["superadmin", "owner", "admin"] as const) { expect(canSeeAllPeriods(r)).toBe(true); expect(canSeeQr(r)).toBe(true); }
  });
});
