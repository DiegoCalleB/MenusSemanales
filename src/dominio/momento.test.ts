import { describe, expect, it } from "vitest";
import { NOMBRE_MOMENTO, SUBEN, esMomento, momentoDeHora } from "./momento";

/**
 * El momento del día (D-197) decide qué tarjetas suben en «Hoy». Los bordes de hora son la
 * regla entera: se fijan aquí para que nadie los mueva sin querer (a las 13:00 ya es tarde;
 * a las 20:00 ya es noche; de madrugada, hasta las 4, sigue siendo noche).
 */
describe("momentoDeHora", () => {
  it("mañana es de 4 a 13, tarde de 13 a 20 y el resto es noche", () => {
    expect(momentoDeHora(4)).toBe("manana");
    expect(momentoDeHora(7)).toBe("manana");
    expect(momentoDeHora(12)).toBe("manana");
    expect(momentoDeHora(13)).toBe("tarde");
    expect(momentoDeHora(19)).toBe("tarde");
    expect(momentoDeHora(20)).toBe("noche");
    expect(momentoDeHora(23)).toBe("noche");
    expect(momentoDeHora(0)).toBe("noche");
    expect(momentoDeHora(3)).toBe("noche");
  });
});

describe("esMomento y los nombres", () => {
  it("solo acepta los tres momentos, tal cual se guardan", () => {
    expect(esMomento("manana")).toBe(true);
    expect(esMomento("tarde")).toBe(true);
    expect(esMomento("noche")).toBe(true);
    expect(esMomento("mañana")).toBe(false);
    expect(esMomento("")).toBe(false);
    expect(esMomento(null)).toBe(false);
    expect(esMomento(undefined)).toBe(false);
  });

  it("cada momento tiene su nombre y su lista de tarjetas que suben", () => {
    expect(NOMBRE_MOMENTO).toEqual({
      manana: "la mañana",
      tarde: "la tarde",
      noche: "la noche",
    });
    for (const m of ["manana", "tarde", "noche"] as const) {
      expect(SUBEN[m].length).toBeGreaterThan(0);
      // Sin duplicados dentro de un momento: una tarjeta no puede subir dos veces.
      expect(new Set(SUBEN[m]).size).toBe(SUBEN[m].length);
    }
    expect(SUBEN.manana[0]).toBe("mi-dia");
    expect(SUBEN.noche[0]).toBe("manana");
  });
});
