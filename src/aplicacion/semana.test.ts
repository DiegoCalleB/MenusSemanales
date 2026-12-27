import { describe, expect, it } from "vitest";
import { estadoInicialDemo } from "./datos-demo";
import type { EstadoHogar } from "./estado";
import { planDeLaSemana, rangoDeLaSemana, textoDelPlan } from "./semana";

describe("plan de la semana (D-137)", () => {
  it("el fin de semana planea la siguiente; entre semana, lo que queda de esta", () => {
    expect(rangoDeLaSemana("2026-11-15")).toEqual({ desde: "2026-11-16", hasta: "2026-11-22" });
    expect(rangoDeLaSemana("2026-11-14")).toEqual({ desde: "2026-11-16", hasta: "2026-11-22" });
    expect(rangoDeLaSemana("2026-11-18")).toEqual({ desde: "2026-11-18", hasta: "2026-11-22" });
    expect(rangoDeLaSemana("2026-11-16")).toEqual({ desde: "2026-11-16", hasta: "2026-11-22" });
  });

  it("junta por día citas, cenas que faltan, qué preparar y cumpleaños", () => {
    const e: EstadoHogar = {
      ...estadoInicialDemo(),
      hoy: "2026-11-15",
      comidas: [],
      saltados: ["2026-11-21"],
      eventos: {},
      agenda: [{ id: "a1", fecha: "2026-11-18", hasta: null, hora: "16:00", titulo: "Reu AMPA" }],
      cumples: [],
      casa: [],
    } as EstadoHogar;
    const plan = planDeLaSemana(e);
    expect(plan.dias).toHaveLength(7);
    expect(plan.dias[0]!.nombre).toBe("lunes 16");
    expect(plan.dias[2]!.citas).toEqual([
      { id: expect.any(String), titulo: "Reu AMPA", hora: "16:00" },
    ]);
    // Los patines de Emma (viernes) se preparan el jueves 19; el piano de Alba (martes), el lunes 16.
    // Con su id y el día para el que es: así se marca desde el plan (D-153).
    expect(plan.dias[3]!.preparar).toEqual([
      {
        id: expect.any(String),
        para: "2026-11-20",
        texto: "Patines",
        persona: "Emma",
        hecho: false,
      },
    ]);
    expect(plan.dias[0]!.preparar.map((p) => p.texto)).toEqual(["Carpeta de piano"]);
    expect(plan.faltanCenas).toBe(6); // el sábado 21 no se cena en casa
    expect(plan.faltanCenasLaborables).toBe(5);
    const texto = textoDelPlan(plan);
    expect(texto).toContain("*Miércoles 18*\n📌 16:00 Reu AMPA");
    expect(texto).toContain("🎒 Preparar: Patines (Emma)");
  });
});

describe("plan de la semana: llevar, cumpleaños, casa atrasada y compra", () => {
  // Lunes 16 a domingo 22 de noviembre de 2026.
  const base = (extra: Partial<EstadoHogar> = {}): EstadoHogar =>
    ({
      ...estadoInicialDemo(),
      hoy: "2026-11-16",
      comidas: [],
      almuerzos: [],
      saltados: [],
      eventos: {},
      agenda: [],
      cumples: [],
      casa: [],
      mochila: [],
      manuales: [],
      despensa: [],
      compraRevisada: {},
      ajustesCompra: {},
      ...extra,
    }) as EstadoHogar;

  it("lo que se lleva un día sale en «llevar» de ese día y en ningún otro", () => {
    const e = base({
      mochila: [
        {
          id: "m1",
          personaId: "emma",
          texto: "Disfraz de pirata",
          dias: [],
          fecha: "2026-11-18",
          antes: 1,
          preparadas: [],
          soloConCole: false,
        },
      ],
    });
    const plan = planDeLaSemana(e);
    expect(plan.dias[2]!.llevar).toEqual([{ texto: "Disfraz de pirata", persona: "Emma" }]);
    for (const d of plan.dias.filter((_, i) => i !== 2)) expect(d.llevar).toEqual([]);
  });

  it("el cumpleaños sale el día que toca de esta semana, con su id para poder tocarlo", () => {
    const e = base({
      cumples: [
        {
          id: "c1",
          nombre: "Abuela",
          dia: 18,
          mes: 11,
          relacion: "familia",
          ideas: [],
          estado: "sin-pensar",
        },
        {
          id: "c2",
          nombre: "Lejano",
          dia: 4,
          mes: 2,
          relacion: "amigo",
          ideas: [],
          estado: "sin-pensar",
        },
      ],
    });
    const plan = planDeLaSemana(e);
    expect(plan.dias[2]!.cumples).toEqual(["Abuela"]);
    expect(plan.dias[2]!.cumpleanos).toEqual([{ id: "c1", nombre: "Abuela" }]);
    expect(plan.dias.flatMap((d) => d.cumpleanos)).toHaveLength(1);
  });

  it("lo de la casa que ya va atrasado sale el primer día; lo que toca en su día, en su día", () => {
    const e = base({
      casa: [
        {
          id: "atrasada",
          titulo: "Cambiar el filtro",
          emoji: "🚰",
          cadaDias: 7,
          responsableId: null,
          ultimaVez: "2026-11-01", // tocaba el 8: ya va atrasada al empezar la semana
          desde: "2026-11-01",
        },
        {
          id: "miercoles",
          titulo: "Sábanas",
          emoji: "🛏️",
          cadaDias: 7,
          responsableId: null,
          ultimaVez: "2026-11-11", // toca el miércoles 18
          desde: "2026-11-11",
        },
      ],
    });
    const plan = planDeLaSemana(e);
    expect(plan.dias[0]!.casa.map((t) => t.id)).toEqual(["atrasada"]);
    expect(plan.dias[2]!.casa.map((t) => t.id)).toEqual(["miercoles"]);
    expect(plan.dias.flatMap((d) => d.casa.map((t) => t.id)).sort()).toEqual([
      "atrasada",
      "miercoles",
    ]);
  });

  it("la comida del mediodía sale en su día, en texto y con su id", () => {
    const e = base({
      almuerzos: [
        { id: "al1", fecha: "2026-11-18", texto: "Arroz a la cubana", platoId: null },
        { id: "al2", fecha: "2026-11-25", texto: "Fuera de la semana", platoId: null },
      ],
    });
    const plan = planDeLaSemana(e);
    expect(plan.dias[2]!.comida).toEqual(["Arroz a la cubana"]);
    expect(plan.dias[2]!.comidas).toEqual([{ id: "al1", texto: "Arroz a la cubana" }]);
    expect(plan.dias.flatMap((d) => d.comida)).toHaveLength(1);
  });

  it("las citas de un día van ordenadas por hora, y las que no tienen hora van primero", () => {
    const e = base({
      agenda: [
        { id: "tarde", fecha: "2026-11-18", hasta: null, hora: "18:00", titulo: "Tarde" },
        { id: "sin-hora", fecha: "2026-11-18", hasta: null, hora: null, titulo: "Sin hora" },
        { id: "manana", fecha: "2026-11-18", hasta: null, hora: "09:00", titulo: "Mañana" },
      ],
    });
    const plan = planDeLaSemana(e);
    expect(plan.dias[2]!.citas.map((c) => c.id)).toEqual(["sin-hora", "manana", "tarde"]);
  });

  it("el texto del plan cuenta el evento, el cumple, la comida y lo de la casa de cada día", () => {
    const demo = estadoInicialDemo();
    const e = base({
      diasCole: [{ fecha: "2026-11-18", hay: false, motivo: "Día de libre disposición" }],
      comidas: [{ etiqueta: "Cena", fecha: "2026-11-18", plato: demo.platos[0]!, raciones: 3 }],
      eventos: { "2026-11-18": { titulo: "Fiesta del cole", emoji: "🎉" } },
      cumples: [
        {
          id: "c1",
          nombre: "Abuela",
          dia: 18,
          mes: 11,
          relacion: "familia",
          ideas: [],
          estado: "sin-pensar",
        },
      ],
      almuerzos: [{ id: "al1", fecha: "2026-11-18", texto: "Arroz a la cubana", platoId: null }],
      casa: [
        {
          id: "k1",
          titulo: "Cambiar el filtro",
          emoji: "🚰",
          cadaDias: 7,
          responsableId: null,
          ultimaVez: "2026-11-01",
          desde: "2026-11-01",
        },
      ],
    });
    const texto = textoDelPlan(planDeLaSemana(e));
    expect(texto).toContain("🎉 Fiesta del cole");
    expect(texto).toContain("🏫 Sin cole: Día de libre disposición");
    expect(texto).toContain("🎂 Cumple de Abuela");
    expect(texto).toContain("☀️ Comida: Arroz a la cubana");
    expect(texto).toContain(`🍽️ Cena: ${demo.platos[0]!.nombre}`);
    expect(texto).toContain("🚰 Cambiar el filtro");
  });

  it("porComprar suma lo del menú ya revisado y lo apuntado a mano sin comprar", () => {
    const demo = estadoInicialDemo();
    const plan = planDeLaSemana(demo);
    // Foto de la demo (verificada): 5 por comprar y nada propuesto pendiente de revisar.
    expect(plan.porComprar).toBe(5);
    expect(plan.propuestasCompra).toBe(0);
    const sinNada = planDeLaSemana(base());
    expect(sinNada.porComprar).toBe(0);
    const conManual = planDeLaSemana(
      base({ manuales: [{ id: "m1", nombre: "Pan", comprado: false }] }),
    );
    expect(conManual.porComprar).toBe(1);
  });
});
