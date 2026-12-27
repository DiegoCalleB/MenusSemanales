import { describe, expect, it } from "vitest";
import { avisosDeHoy } from "@/dominio/avisos";
import { avisosDelEstado, entradaDeEstado } from "./avisos";
import { estadoInicialDemo } from "./datos-demo";
import type { EstadoHogar } from "./estado";

/**
 * La campanita: `entradaDeEstado` traduce el estado del hogar a la entrada que entiende el
 * dominio de avisos. No tenía test propio: aquí se fija el mapeo campo a campo (qué cena es
 * «hoy» y cuál «mañana», qué días cuentan como con cena, cómo se resuelven los nombres de la
 * mochila) para que un refactor del estado no cambie los avisos en silencio.
 */

const HOY = "2026-12-27";
const MANANA = "2026-12-28";

function base(extra: Partial<EstadoHogar> = {}): EstadoHogar {
  const demo = estadoInicialDemo();
  return {
    ...demo,
    hoy: HOY,
    comidas: [],
    saltados: [],
    almuerzos: [],
    agenda: [],
    mochila: [],
    cumples: [],
    ...extra,
  } as EstadoHogar;
}

describe("entradaDeEstado", () => {
  it("la cena de hoy y la de mañana salen de las comidas de cada fecha, no de otra", () => {
    const demo = estadoInicialDemo();
    const platoHoy = demo.platos[0]!;
    const platoManana = demo.platos[1]!;
    const e = base({
      comidas: [
        { etiqueta: "Cena", fecha: HOY, plato: platoHoy, raciones: 3 },
        { etiqueta: "Cena", fecha: MANANA, plato: platoManana, raciones: 3 },
        { etiqueta: "Cena", fecha: "2026-12-29", plato: platoHoy, raciones: 3 },
      ],
    });
    const ent = entradaDeEstado(e);
    expect(ent.cenaHoy).toEqual([platoHoy.nombre]);
    expect(ent.cenaManana).toEqual([platoManana.nombre]);
    expect(ent.hoy).toBe(HOY);
  });

  it("mañana sin cena es que mañana está en los días saltados, no que falte el plato", () => {
    expect(entradaDeEstado(base({ saltados: [MANANA] })).mananaSinCena).toBe(true);
    expect(entradaDeEstado(base({ saltados: [HOY] })).mananaSinCena).toBe(false);
    expect(entradaDeEstado(base()).mananaSinCena).toBe(false);
  });

  it("la comida de hoy sale de los almuerzos de hoy, solo de hoy", () => {
    const e = base({
      almuerzos: [
        { id: "al1", fecha: HOY, texto: "Arroz a la cubana", platoId: null },
        { id: "al2", fecha: MANANA, texto: "Sopa", platoId: null },
      ],
    });
    expect(entradaDeEstado(e).comidaHoy).toEqual(["Arroz a la cubana"]);
  });

  it("los días con cena van sin repetir aunque haya dos comidas el mismo día", () => {
    const demo = estadoInicialDemo();
    const plato = demo.platos[0]!;
    const e = base({
      comidas: [
        { etiqueta: "Cena", fecha: HOY, plato, raciones: 3 },
        { etiqueta: "Extra", fecha: HOY, plato, raciones: 3 },
        { etiqueta: "Cena", fecha: MANANA, plato, raciones: 3 },
      ],
      saltados: ["2026-12-30"],
    });
    const ent = entradaDeEstado(e);
    expect(ent.diasConCena).toEqual([HOY, MANANA]);
    expect(ent.diasSinCena).toEqual(["2026-12-30"]);
  });

  it("las citas pasan con su fecha, su hasta, su título y su hora, sin tocar nada", () => {
    const e = base({
      agenda: [{ id: "a1", fecha: HOY, hasta: MANANA, hora: "09:30", titulo: "Tren" }],
    });
    expect(entradaDeEstado(e).citas).toEqual([
      { fecha: HOY, hasta: MANANA, titulo: "Tren", hora: "09:30" },
    ]);
  });

  it("la mochila lleva el nombre de la persona, y cadena vacía si la persona ya no está", () => {
    const e = base({
      mochila: [
        {
          id: "m1",
          personaId: "emma",
          texto: "Patines",
          dias: [5],
          fecha: null,
          antes: 1,
          preparadas: [],
          soloConCole: true,
        },
        {
          id: "m2",
          personaId: "persona-borrada",
          texto: "Autorización",
          dias: [],
          fecha: HOY,
          antes: 0,
          preparadas: [],
          soloConCole: false,
        },
      ],
    });
    const [uno, dos] = entradaDeEstado(e).mochila!;
    expect(uno).toMatchObject({ texto: "Patines", persona: "Emma", personaId: "emma" });
    expect(dos).toMatchObject({ texto: "Autorización", persona: "" });
  });

  it("los cumpleaños pasan solo con nombre, día y mes (ni ideas ni estado del regalo)", () => {
    const e = base({
      cumples: [
        {
          id: "c1",
          nombre: "Alba",
          dia: 4,
          mes: 2,
          relacion: "familia",
          ideas: ["Una bici secreta"],
          estado: "idea",
        },
      ],
    });
    const ent = entradaDeEstado(e);
    expect(ent.cumples).toEqual([{ nombre: "Alba", dia: 4, mes: 2 }]);
    expect(JSON.stringify(ent)).not.toContain("bici");
  });

  it("los eventos del estadio pasan tal cual si se dan, y la lista vacía si no", () => {
    expect(entradaDeEstado(base()).estadio).toEqual([]);
    const estadio = [
      {
        id: "est1",
        fecha: HOY,
        hora: "21:00",
        tipo: "partido" as const,
        titulo: "Atlético – Betis",
      },
    ];
    expect(entradaDeEstado(base(), estadio).estadio).toEqual(estadio);
  });
});

describe("avisosDelEstado", () => {
  it("es exactamente los avisos del dominio sobre la entrada del estado", () => {
    const e = estadoInicialDemo();
    expect(avisosDelEstado(e)).toEqual(avisosDeHoy(entradaDeEstado(e)));
    expect(avisosDelEstado(e, [])).toEqual(avisosDeHoy(entradaDeEstado(e, [])));
  });
});
