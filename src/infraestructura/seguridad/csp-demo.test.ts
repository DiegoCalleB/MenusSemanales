import { describe, expect, it } from "vitest";
import { ANCESTROS_FRAME_DEMO, construirCsp } from "./csp";

const nonce = "AbCdEfGhIjKlMnOpQrStUv==";
const directiva = (csp: string, nombre: string) =>
  csp.split("; ").find((d) => d.startsWith(`${nombre} `)) ?? "";

describe("construirCsp para la demo pública (D-219)", () => {
  it("por defecto nadie puede incrustar la app", () => {
    const csp = construirCsp({ nonce, esDesarrollo: false });
    expect(directiva(csp, "frame-ancestors")).toBe("frame-ancestors 'none'");
  });

  it("con los ancestros de la demo, solo la propia app y el portfolio pueden incrustarla", () => {
    const csp = construirCsp({ nonce, esDesarrollo: false, ancestrosFrame: ANCESTROS_FRAME_DEMO });
    expect(directiva(csp, "frame-ancestors")).toBe(
      "frame-ancestors 'self' https://diegodelacalle.vercel.app",
    );
    expect(ANCESTROS_FRAME_DEMO).not.toContain("*");
    // El resto de la política no se ablanda por ser la demo.
    expect(directiva(csp, "script-src")).toContain("'strict-dynamic'");
    expect(directiva(csp, "object-src")).toBe("object-src 'none'");
  });
});
