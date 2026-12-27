import { describe, expect, it } from "vitest";
import type { PlanBarrio } from "@/dominio/barrio";
import { MAX_CONTEXTO } from "@/dominio/ia-preguntar";
import { estadoInicialDemo } from "./datos-demo";
import { reducir } from "./estado";
import { contextoParaPreguntar, hoyLegible } from "./preguntar";

function conDatos() {
  let e = estadoInicialDemo();
  const alba = e.personas.find((p) => p.nombre === "Alba")!;
  e = reducir(e, {
    tipo: "agenda/cita",
    fecha: "2026-11-06",
    hora: "18:00",
    titulo: "Pediatra de Alba",
  });
  e = reducir(e, {
    tipo: "vencimiento/guardar",
    titulo: "Pasaporte",
    categoria: "documentos",
    personaId: alba.id,
    fecha: "2027-03-10",
    repiteMeses: 60,
    avisos: [30],
    notas: "Pedir cita previa",
  });
  e = reducir(e, {
    tipo: "pendiente/anadir",
    texto: "Llamar al fontanero",
    personaId: null,
    importante: true,
  });
  e = reducir(e, {
    tipo: "medicacion/guardar",
    personaId: alba.id,
    nombre: "Medicina secreta",
    hora: 21,
    dias: [1, 2, 3],
  });
  e = { ...e, notasMenu: { [e.hoy]: "nota privada del menú" } };
  return e;
}

describe("el resumen para preguntar a la casa (D-179)", () => {
  it("lleva lo que se suele preguntar: citas, papeles con de quién son, pendientes y la compra", () => {
    const t = contextoParaPreguntar(conDatos());
    expect(t).toContain("## Citas");
    expect(t).toContain("Pediatra de Alba");
    expect(t).toContain("a las 18:00");
    expect(t).toContain("Pasaporte de Alba");
    expect(t).toContain("Pedir cita previa");
    expect(t).toContain("(importante) Llamar al fontanero");
    expect(t).toContain("## Lista de la compra");
  });

  it("nunca lleva la medicación ni las notas del menú", () => {
    const t = contextoParaPreguntar(conDatos());
    expect(t).not.toContain("Medicina secreta");
    expect(t).not.toMatch(/medicaci/i);
    expect(t).not.toContain("nota privada");
  });

  it("la mochila dice el día suelto con su fecha y lo semanal con sus días", () => {
    const e = {
      ...conDatos(),
      mochila: [
        {
          id: "m1",
          personaId: "alba",
          texto: "Autorización de la excursión",
          dias: [],
          fecha: "2026-11-09",
          antes: 1,
          preparadas: [],
          soloConCole: false,
        },
        {
          id: "m2",
          personaId: "emma",
          texto: "Carpeta de piano",
          dias: [1, 3],
          fecha: null,
          antes: 1,
          preparadas: [],
          soloConCole: true,
        },
      ],
    } as Parameters<typeof contextoParaPreguntar>[0];
    const t = contextoParaPreguntar(e);
    expect(t).toContain("## Qué llevar al cole o a actividades");
    expect(t).toContain("Autorización de la excursión (Alba): el lun 9 de noviembre");
    expect(t).toContain("Carpeta de piano (Emma): los 1,3 de la semana (1=lunes)");
  });

  it("las tareas de la casa dicen si van atrasadas, tocan hoy o tocan en unos días", () => {
    const casa = (id: string, titulo: string, cadaDias: number, ultimaVez: string) => ({
      id,
      titulo,
      emoji: "🧹",
      cadaDias,
      responsableId: null,
      ultimaVez,
      desde: ultimaVez,
    });
    const e = {
      ...conDatos(),
      // hoy de la demo: 2026-11-04
      casa: [
        casa("k1", "Atrasada", 7, "2026-10-20"), // tocaba el 27 de octubre: 8 días tarde
        casa("k2", "De hoy", 7, "2026-10-28"), // toca hoy
        casa("k3", "Futura", 14, "2026-11-03"), // toca el 17: en 13 días
      ],
    } as Parameters<typeof contextoParaPreguntar>[0];
    const t = contextoParaPreguntar(e);
    expect(t).toContain("- Atrasada: cada 7 días, va atrasada 8 días");
    expect(t).toContain("- De hoy: cada 7 días, toca hoy");
    expect(t).toContain("- Futura: cada 14 días, toca en 13 días");
  });

  it("los planes del barrio solo entran si no son serie y caen en las próximas 3 semanas", () => {
    const plan = (extra: Partial<PlanBarrio> = {}): PlanBarrio => ({
      id: "b1",
      fecha: "2026-11-10",
      hasta: null,
      hora: "18:00",
      titulo: "Cuentacuentos",
      lugar: "Biblioteca",
      barrio: "Rejas",
      gratis: true,
      precio: null,
      enlace: null,
      familiar: true,
      serie: false,
      emoji: "🧸",
      ...extra,
    });
    const e = conDatos();
    const conPlan = contextoParaPreguntar(e, [plan()]);
    expect(conPlan).toContain("## Planes del barrio próximos");
    expect(conPlan).toContain("mar 10 de noviembre 18:00: Cuentacuentos (Biblioteca)");
    const deSerie = contextoParaPreguntar(e, [plan({ serie: true })]);
    expect(deSerie).not.toContain("Cuentacuentos");
    const lejano = contextoParaPreguntar(e, [plan({ fecha: "2026-12-20" })]);
    expect(lejano).not.toContain("Cuentacuentos");
    const pasado = contextoParaPreguntar(e, [plan({ fecha: "2026-11-01" })]);
    expect(pasado).not.toContain("Cuentacuentos");
  });

  it("hoyLegible es la fecha de hoy en palabras", () => {
    expect(hoyLegible("2026-12-27")).toBe("dom 27 de diciembre");
  });

  it("el corte es por secciones enteras: si una no cabe, no entra ni ella ni las de después", () => {
    // Los papeles caben; los pendientes se hacen enormes a propósito para que su sección
    // ya no quepa: ni ella ni la compra/despensa/casa/mochila pueden colarse a medias.
    const e = {
      ...conDatos(),
      pendientes: Array.from({ length: 150 }, (_, i) => ({
        id: `px${i}`,
        texto: `Pendiente larguísimo número ${i} `.repeat(6).trim(),
        personaId: null,
        importante: false,
        creadoEn: "2026-11-01",
        hechoEn: null,
      })),
    } as Parameters<typeof contextoParaPreguntar>[0];
    const t = contextoParaPreguntar(e);
    expect(t.length).toBeLessThanOrEqual(MAX_CONTEXTO);
    expect(t).toContain("## Papeles y vencimientos");
    expect(t).toContain("Pasaporte de Alba");
    expect(t).not.toContain("## Pendientes sin fecha");
    expect(t).not.toContain("## Lista de la compra");
    // Y no acaba a mitad de una línea: la última línea es una completa de papeles.
    expect(t.trimEnd().endsWith("Pedir cita previa")).toBe(true);
  });

  it("no pasa del tamaño máximo y sin datos queda corto", () => {
    expect(contextoParaPreguntar(conDatos()).length).toBeLessThanOrEqual(MAX_CONTEXTO);
    let e = conDatos();
    for (let i = 0; i < 150; i++) {
      e = reducir(e, {
        tipo: "pendiente/anadir",
        texto: `Pendiente número ${i} con un texto bastante largo para llenar`,
        personaId: null,
        importante: false,
      });
    }
    expect(contextoParaPreguntar(e).length).toBeLessThanOrEqual(MAX_CONTEXTO);
  });
});
