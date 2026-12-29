import { describe, expect, it } from "vitest";
import type { PlanBarrio } from "@/dominio/barrio";
import { elementosBuscables, fechaLegible } from "./buscar";
import { estadoInicialDemo } from "./datos-demo";
import { type EstadoHogar } from "./estado";

/**
 * El buscador (D-177): `elementosBuscables` convierte el estado del hogar en la lista que se
 * puede encontrar. Hasta ahora no tenía ni un test propio (cobertura ~8 %): aquí se fija qué
 * entra, con qué título/detalle/enlace, qué NO entra nunca (la medicación, las ideas de regalo)
 * y cómo se desduplica la compra entre lo apuntado a mano y lo que pide el menú.
 */

const HOY = "2026-12-27"; // domingo

/** Estado vacío salvo la familia y los ingredientes de la demo, para aislar cada tipo. */
function base(extra: Partial<EstadoHogar> = {}): EstadoHogar {
  return {
    ...estadoInicialDemo(),
    hoy: HOY,
    agenda: [],
    eventos: {},
    cumples: [],
    vencimientos: [],
    pendientes: [],
    tareasHogar: [],
    casa: [],
    tareas: [],
    mochila: [],
    platos: [],
    manuales: [],
    despensa: [],
    comidas: [],
    almuerzos: [],
    medicacion: [],
    compraRevisada: {},
    ajustesCompra: {},
    ...extra,
  } as EstadoHogar;
}

describe("fechaLegible", () => {
  it("dice el día corto, el número y el mes en castellano", () => {
    expect(fechaLegible("2026-12-27")).toBe("dom 27 de diciembre");
    expect(fechaLegible("2026-12-25")).toBe("vie 25 de diciembre");
    expect(fechaLegible("2026-12-31")).toBe("jue 31 de diciembre");
    expect(fechaLegible("2027-01-01")).toBe("vie 1 de enero");
    expect(fechaLegible("2027-02-04")).toBe("jue 4 de febrero");
  });
});

describe("elementosBuscables: citas y fechas señaladas", () => {
  it("una cita lleva su día, la hora y el enlace al calendario de ese día", () => {
    const out = elementosBuscables(
      base({
        agenda: [{ id: "a1", fecha: "2026-12-28", hasta: null, hora: "18:00", titulo: "Dentista" }],
      }),
    );
    expect(out).toEqual([
      {
        id: "cita-a1",
        tipo: "cita",
        emoji: "📌",
        titulo: "Dentista",
        detalle: "lun 28 de diciembre · 18:00",
        href: "/calendario?dia=2026-12-28",
        fecha: "2026-12-28",
      },
    ]);
  });

  it("una cita de varios días se busca por su último día y el detalle enseña el rango", () => {
    const [cita] = elementosBuscables(
      base({
        agenda: [
          { id: "a2", fecha: "2026-12-28", hasta: "2026-12-30", hora: null, titulo: "Puente" },
        ],
      }),
    );
    expect(cita!.detalle).toBe("lun 28 de diciembre – mié 30 de diciembre");
    expect(cita!.fecha).toBe("2026-12-30");
    expect(cita!.href).toBe("/calendario?dia=2026-12-28");
  });

  it("una fecha señalada sin emoji usa 🎉, y con emoji conserva el suyo", () => {
    const out = elementosBuscables(
      base({
        eventos: {
          "2027-01-06": { titulo: "Reyes", emoji: "" },
          "2027-01-01": { titulo: "Año nuevo", emoji: "🎆" },
        },
      }),
    );
    expect(out).toContainEqual({
      id: "fecha-2027-01-06",
      tipo: "fecha",
      emoji: "🎉",
      titulo: "Reyes",
      detalle: "mié 6 de enero",
      href: "/calendario?dia=2027-01-06",
      fecha: "2027-01-06",
    });
    expect(out.find((x) => x.id === "fecha-2027-01-01")!.emoji).toBe("🎆");
  });
});

describe("elementosBuscables: cumpleaños", () => {
  it("se busca por su próxima fecha, también si este año ya pasó", () => {
    const out = elementosBuscables(
      base({
        cumples: [
          {
            id: "c1",
            nombre: "Alba",
            dia: 4,
            mes: 2,
            relacion: "familia",
            ideas: [],
            estado: "sin-pensar",
          },
          {
            id: "c2",
            nombre: "Hoy mismo",
            dia: 27,
            mes: 12,
            relacion: "amigo",
            ideas: [],
            estado: "sin-pensar",
          },
        ],
      }),
    );
    expect(out).toContainEqual({
      id: "cumple-c1",
      tipo: "cumple",
      emoji: "🎂",
      titulo: "Alba",
      detalle: "4 de febrero",
      href: "/cumples",
      fecha: "2027-02-04",
    });
    expect(out.find((x) => x.id === "cumple-c2")!.fecha).toBe("2026-12-27");
  });

  it("las ideas de regalo (la sorpresa) no salen en el buscable", () => {
    const out = elementosBuscables(
      base({
        cumples: [
          {
            id: "c3",
            nombre: "Ana",
            dia: 7,
            mes: 11,
            relacion: "familia",
            ideas: ["Una bici roja secreta"],
            estado: "idea",
          },
        ],
      }),
    );
    expect(JSON.stringify(out)).not.toContain("bici");
  });
});

describe("elementosBuscables: papeles y pendientes", () => {
  const papel = (extra: Record<string, unknown> = {}) => ({
    id: "v1",
    titulo: "ITV",
    categoria: "coche" as const,
    personaId: "diego" as string | null,
    fecha: "2026-12-28",
    repiteMeses: 12 as number | null,
    avisos: [30],
    notas: "Pedir cita",
    hechoEn: null as string | null,
    renovado: [],
    ...extra,
  });

  it("un papel pendiente lleva de quién es, cuándo vence y cada cuánto se repite", () => {
    const [v] = elementosBuscables(base({ vencimientos: [papel()] }));
    expect(v).toMatchObject({
      id: "papel-v1",
      tipo: "papel",
      emoji: "🚗",
      titulo: "ITV · Diego",
      detalle: "vence mañana · cada año",
      href: "/papeles",
      fecha: "2026-12-28",
    });
    expect(v!.extra).toContain("Pedir cita");
    expect(v!.extra).toContain("Coche");
  });

  it("los papeles ya hechos no salen; sin persona no hay sufijo; vencido se dice vencido", () => {
    const out = elementosBuscables(
      base({
        vencimientos: [
          papel({ id: "hecho", hechoEn: "2026-12-01" }),
          papel({ id: "familia", personaId: null }),
          papel({ id: "fantasma", personaId: "nadie" }),
          papel({ id: "vencido", fecha: "2026-12-20", repiteMeses: null }),
        ],
      }),
    );
    expect(out.map((x) => x.id)).toEqual(["papel-familia", "papel-fantasma", "papel-vencido"]);
    expect(out.find((x) => x.id === "papel-familia")!.titulo).toBe("ITV");
    expect(out.find((x) => x.id === "papel-fantasma")!.titulo).toBe("ITV");
    expect(out.find((x) => x.id === "papel-vencido")!.detalle).toBe(
      "venció hace 7 días · no se repite",
    );
  });

  it("un pendiente importante lleva ⭐ y cuánto lleva esperando; el hecho no sale", () => {
    const out = elementosBuscables(
      base({
        pendientes: [
          {
            id: "p1",
            texto: "Llamar al fontanero",
            personaId: null,
            importante: true,
            creadoEn: HOY,
            hechoEn: null,
          },
          {
            id: "p2",
            texto: "Pedir cita",
            personaId: "ana",
            importante: false,
            creadoEn: "2026-12-20",
            hechoEn: null,
          },
          {
            id: "p3",
            texto: "Ya está",
            personaId: null,
            importante: false,
            creadoEn: HOY,
            hechoEn: HOY,
          },
        ],
      }),
    );
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ emoji: "⭐", titulo: "Llamar al fontanero", detalle: "de hoy" });
    expect(out[1]).toMatchObject({ emoji: "📝", detalle: "hace 7 días · Ana" });
  });

  it("FIJADO (a confirmar si es intencionado): un pendiente de una persona que ya no está deja el separador colgando", () => {
    const [p] = elementosBuscables(
      base({
        pendientes: [
          {
            id: "p9",
            texto: "Suelto",
            personaId: "nadie",
            importante: false,
            creadoEn: "2026-12-26",
            hechoEn: null,
          },
        ],
      }),
    );
    expect(p!.detalle).toBe("de ayer · ");
  });
});

describe("elementosBuscables: barrio, casa, tareas y mochila", () => {
  it("un plan del barrio se busca por su último día y lleva el lugar y el barrio", () => {
    const plan: PlanBarrio = {
      id: "b1",
      fecha: "2027-01-02",
      hasta: "2027-01-03",
      hora: null,
      titulo: "Cuentacuentos",
      lugar: "Biblioteca",
      barrio: "Rejas",
      gratis: true,
      precio: null,
      enlace: null,
      familiar: true,
      serie: false,
      emoji: "🧸",
    };
    const [b] = elementosBuscables(base(), [plan]);
    expect(b).toEqual({
      id: "barrio-b1-2027-01-02",
      tipo: "barrio",
      emoji: "🧸",
      titulo: "Cuentacuentos",
      detalle: "sáb 2 de enero · Biblioteca",
      extra: "Rejas",
      href: "/barrio",
      fecha: "2027-01-03",
    });
  });

  it("la casa dice cada cuántos días y a quién le toca; la tarea, quién y si es diaria", () => {
    const out = elementosBuscables(
      base({
        casa: [
          {
            id: "t1",
            titulo: "Cambiar sábanas",
            emoji: "🛏️",
            cadaDias: 7,
            responsableId: "ana",
            ultimaVez: null,
            desde: "2026-12-01",
          },
          {
            id: "t2",
            titulo: "Regar",
            emoji: "",
            cadaDias: 3,
            responsableId: null,
            ultimaVez: null,
            desde: "2026-12-01",
          },
        ],
        tareas: [
          {
            id: "ta1",
            personaId: "alba",
            texto: "Hacer la cama",
            frecuencia: "diaria",
            hechas: [],
          },
          { id: "ta2", personaId: "emma", texto: "Examen", frecuencia: "puntual", hechas: [] },
        ],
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
        ],
      }),
    );
    expect(out.find((x) => x.id === "casa-t1")!.detalle).toBe("cada 7 días · Ana");
    expect(out.find((x) => x.id === "casa-t2")!.detalle).toBe("cada 3 días");
    expect(out.find((x) => x.id === "tarea-ta1")!.detalle).toBe("Alba · cada día");
    expect(out.find((x) => x.id === "tarea-ta2")!.detalle).toBe("Emma · puntual");
    expect(out.find((x) => x.id === "mochila-m1")!.detalle).toBe("Emma");
  });
});

describe("elementosBuscables: platos, compra y despensa", () => {
  it("un plato se encuentra también por sus ingredientes; el que no existe no rompe nada", () => {
    const demo = estadoInicialDemo();
    const plato = {
      ...demo.platos[0]!,
      ingredientes: [
        { ingredienteId: "pasta", cantidadPorRacion: 80, opcional: false },
        { ingredienteId: "ingrediente-borrado", cantidadPorRacion: 1, opcional: false },
      ],
    };
    const [p] = elementosBuscables(base({ platos: [plato] }));
    expect(p!.tipo).toBe("plato");
    expect(p!.detalle).toBe(plato.grupo);
    // FIJADO: el ingrediente desconocido aporta un hueco vacío al final del «extra».
    expect(p!.extra).toBe("Pasta ");
  });

  it("lo apuntado a mano sale con su cantidad; lo ya comprado, no", () => {
    const out = elementosBuscables(
      base({
        manuales: [
          { id: "m1", nombre: "Papel de cocina", comprado: false },
          { id: "m2", nombre: "Detergente", comprado: false, cantidad: "1 botella" },
          { id: "m3", nombre: "Ya comprado", comprado: true },
        ],
      }),
    );
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ id: "compra-m1", detalle: "en la lista" });
    expect(out[1]).toMatchObject({ id: "compra-m2", detalle: "1 botella" });
  });

  it("lo que pide el menú no se duplica si ya está apuntado a mano (sin mirar mayúsculas)", () => {
    const demo = estadoInicialDemo();
    const conManual = {
      ...demo,
      manuales: [...demo.manuales, { id: "mx", nombre: "LECHE", comprado: false }],
    } as EstadoHogar;
    const compras = elementosBuscables(conManual).filter((x) => x.tipo === "compra");
    // La leche del menú queda tapada por el apunte a mano: sale una sola vez, con su nombre.
    expect(compras.filter((x) => x.titulo.toLowerCase() === "leche")).toHaveLength(1);
    expect(compras.find((x) => x.titulo.toLowerCase() === "leche")!.id).toBe("compra-mx");
    // Si el apunte a mano se marca comprado, la del menú vuelve a salir.
    const comprado = {
      ...conManual,
      manuales: conManual.manuales.map((m) => (m.id === "mx" ? { ...m, comprado: true } : m)),
    } as EstadoHogar;
    const compras2 = elementosBuscables(comprado).filter((x) => x.tipo === "compra");
    expect(compras2.filter((x) => x.titulo.toLowerCase() === "leche")).toHaveLength(1);
    expect(compras2.find((x) => x.titulo.toLowerCase() === "leche")!.id).toBe("compra-leche");
  });

  it("la despensa dice cuánto hay, en qué unidad y dónde; lo de un ingrediente borrado se salta", () => {
    const out = elementosBuscables(
      base({
        despensa: [
          {
            ingredienteId: "pasta",
            ubicacion: "despensa",
            cantidad: 400,
            minimo: null,
            caducaEn: null,
          },
          {
            ingredienteId: "ingrediente-borrado",
            ubicacion: "nevera",
            cantidad: 3,
            minimo: null,
            caducaEn: null,
          },
        ],
      }),
    );
    expect(out).toEqual([
      {
        id: "despensa-pasta-despensa",
        tipo: "despensa",
        emoji: "🥫",
        titulo: "Pasta",
        detalle: "400 g · despensa",
        href: "/despensa",
      },
    ]);
  });
});

describe("elementosBuscables: lo que nunca entra", () => {
  it("la medicación no aparece en el buscador, ni como tipo ni como texto", () => {
    const out = elementosBuscables(
      base({
        medicacion: [
          {
            id: "med1",
            personaId: "alba",
            nombre: "Medicina secreta",
            hora: 21,
            dias: [1],
            tomadas: [],
          },
        ],
      }),
    );
    expect(out).toHaveLength(0);
    expect(JSON.stringify(out)).not.toContain("Medicina secreta");
  });

  it("con el estado de la demo, cada plato y cada cosa de la despensa tiene su buscable", () => {
    const demo = estadoInicialDemo();
    const out = elementosBuscables(demo);
    expect(out.filter((x) => x.tipo === "plato")).toHaveLength(demo.platos.length);
    expect(out.filter((x) => x.tipo === "despensa")).toHaveLength(demo.despensa.length);
  });
});

describe("elementosBuscables: tareas del hogar (D-218)", () => {
  it("una tarea sin hacer sale con su categoría y cuándo toca; la hecha no sale", () => {
    const out = elementosBuscables(
      base({
        tareasHogar: [
          {
            id: "th1",
            titulo: "Cambiar el filtro de la campana",
            categoria: "mantenimiento",
            urgencia: "media",
            importancia: "alta",
            fecha: HOY,
            estado: "pendiente",
            esperaA: "",
            creadoEn: HOY,
            hechoEn: null,
          },
          {
            id: "th2",
            titulo: "Arreglar la persiana",
            categoria: "casa",
            urgencia: "baja",
            importancia: "media",
            fecha: null,
            estado: "en-espera",
            esperaA: "a que conteste el casero",
            creadoEn: HOY,
            hechoEn: null,
          },
          {
            id: "th3",
            titulo: "Ya está hecho",
            categoria: "casa",
            urgencia: "baja",
            importancia: "baja",
            fecha: null,
            estado: "hecha",
            esperaA: "",
            creadoEn: HOY,
            hechoEn: HOY,
          },
        ],
      }),
    );
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({
      tipo: "tarea-hogar",
      emoji: "🔧",
      titulo: "Cambiar el filtro de la campana",
      detalle: "Mantenimiento · hoy",
      href: "/tareas-hogar",
    });
    expect(out[1]).toMatchObject({ detalle: "Casa · sin fecha · en espera" });
  });
});
