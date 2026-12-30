import { describe, expect, it } from "vitest";
import { cabecerasSeguridad, cabecerasSeguridadDemo } from "./cabeceras";

describe("cabecerasSeguridadDemo (D-219)", () => {
  it("quita X-Frame-Options para no bloquear la incrustación que la CSP permite", () => {
    expect(cabecerasSeguridadDemo.find((c) => c.key === "X-Frame-Options")).toBeUndefined();
    expect(cabecerasSeguridad.find((c) => c.key === "X-Frame-Options")?.value).toBe("DENY");
  });

  it("mantiene el resto de cabeceras de seguridad", () => {
    const claves = cabecerasSeguridadDemo.map((c) => c.key);
    for (const clave of [
      "Strict-Transport-Security",
      "X-Content-Type-Options",
      "Referrer-Policy",
      "Permissions-Policy",
      "Cross-Origin-Opener-Policy",
    ]) {
      expect(claves, clave).toContain(clave);
    }
    expect(cabecerasSeguridadDemo).toHaveLength(cabecerasSeguridad.length - 1);
  });
});
