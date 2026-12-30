import { describe, expect, it } from "vitest";
import { contarSemana, estadoDelGrupo, OBJETIVOS_SEMANALES } from "./equilibrio";
import type { GrupoPlato, MenuCole } from "./menu";

// Semana de lunes 2026-12-28 a domingo 2027-01-03; la fecha de referencia es el miércoles 30.
const MIERCOLES = "2026-12-30";
const cole = (primero: GrupoPlato | null, segundo: GrupoPlato | null): MenuCole => ({
  primero,
  segundo,
});

describe("estadoDelGrupo", () => {
  it("devuelve null para los grupos sin objetivo semanal", () => {
    expect(estadoDelGrupo("pasta", { pasta: 3 })).toBeNull();
    expect(estadoDelGrupo("verdura", {})).toBeNull();
  });

  it("marca «falta» por debajo del mínimo, «bien» dentro del rango y «completo» al llegar al máximo", () => {
    // legumbres: min 2, max 3
    expect(estadoDelGrupo("legumbre", { legumbre: 0 })?.estado).toBe("falta");
    expect(estadoDelGrupo("legumbre", { legumbre: 1 })?.estado).toBe("falta");
    expect(estadoDelGrupo("legumbre", { legumbre: 2 })?.estado).toBe("bien");
    expect(estadoDelGrupo("legumbre", { legumbre: 3 })?.estado).toBe("completo");
    expect(estadoDelGrupo("legumbre", { legumbre: 5 })?.estado).toBe("completo");
    // pescado: min 2, max 4 — con 3 sigue «bien»
    expect(estadoDelGrupo("pescado", { pescado: 3 })?.estado).toBe("bien");
    expect(estadoDelGrupo("pescado", { pescado: 4 })?.estado).toBe("completo");
  });

  it("un grupo ausente del conteo cuenta como cero y devuelve su objetivo", () => {
    const r = estadoDelGrupo("huevo", {});
    expect(r?.n).toBe(0);
    expect(r?.estado).toBe("falta");
    expect(r?.objetivo).toBe(OBJETIVOS_SEMANALES.huevo);
  });
});

describe("contarSemana", () => {
  it("suma primero y segundo del cole de toda la semana (lunes a domingo)", () => {
    const conteo = contarSemana(
      MIERCOLES,
      {
        "2026-12-28": cole("legumbre", "pescado"),
        "2026-12-30": cole("legumbre", null),
        "2027-01-03": cole(null, "huevo"),
        "2027-01-04": cole("carne", "carne"), // lunes siguiente: fuera de la semana
      },
      {},
    );
    expect(conteo).toEqual({ legumbre: 2, pescado: 1, huevo: 1 });
  });

  it("suma las cenas de los demás días, pero no la cena de la propia fecha", () => {
    const conteo = contarSemana(
      MIERCOLES,
      {},
      {
        "2026-12-28": "pescado",
        "2026-12-29": ["huevo", "verdura"], // cena con dos grupos
        "2026-12-30": "pescado", // la de hoy no cuenta: aún se está decidiendo
        "2027-01-04": "carne", // fuera de la semana
      },
    );
    expect(conteo).toEqual({ pescado: 1, huevo: 1, verdura: 1 });
  });

  it("sin datos devuelve un conteo vacío y los huecos del cole no rompen nada", () => {
    expect(contarSemana(MIERCOLES, {}, {})).toEqual({});
    expect(contarSemana(MIERCOLES, { "2026-12-31": cole(null, null) }, {})).toEqual({});
  });
});
