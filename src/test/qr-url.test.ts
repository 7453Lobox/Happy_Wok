import { describe, expect, it } from "vitest";
import { resolveQrUrl, QR_FOREIGN_MSG } from "@/lib/qr-url";

describe("resolveQrUrl", () => {
  it("defaults to the menu page", () => {
    expect(resolveQrUrl("")).toEqual({ ok: true, url: "https://happywok.xatrix.co/carta" });
  });
  it("accepts a section of the same page", () => {
    expect(resolveQrUrl("https://happywok.xatrix.co/#carta")).toEqual({ ok: true, url: "https://happywok.xatrix.co/#carta" });
  });
  it("accepts a path without the domain", () => {
    expect(resolveQrUrl("#carta")).toEqual({ ok: true, url: "https://happywok.xatrix.co/#carta" });
  });
  it("rejects another website", () => {
    expect(resolveQrUrl("https://google.com")).toEqual({ ok: false, error: QR_FOREIGN_MSG });
    expect(resolveQrUrl("happywok.xatrix.co.evil.com")).toEqual({ ok: false, error: QR_FOREIGN_MSG });
  });
});
