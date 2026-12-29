import { describe, expect, it } from "vitest";
import {
  type DatosTareaHogar,
  type TareaHogar,
  cuadrante,
  enEspera,
  esFechaTareaValida,
  filtrarTareasHogar,
  gruposLimpiezaMental,
  hechasRecientes,
  paraAvanzar,
  puntuacion,
  sinHechasViejas,
  textoCuando,
  validarTareaHogar,
} from "./tareas-hogar";

const HOY = "2026-11-10";

let n = 0;
const tarea = (parcial: Partial<TareaHogar> = {}): TareaHogar => ({
  id: `th-${n++}`,
  titulo: "Una tarea",
  categoria: "casa",
  urgencia: "media",
  importancia: "media",
  fecha: null,
  estado: "pendiente",
  esperaA: "",
  creadoEn: "2026-11-01",
  hechoEn: null,
  ...parcial,
});

const datos = (parcial: Partial<DatosTareaHogar> = {}): DatosTareaHogar => ({
  titulo: "Cambiar la bombilla del pasillo",
  categoria: "mantenimiento",
  urgencia: "media",
  importancia: "alta",
  fecha: null,
  esperaA: "",
  ...parcial,
});

describe("validarTareaHogar", () => {
  it("acepta una tarea completa y limpia los textos", () => {
    const r = validarTareaHogar(datos({ titulo: "  Pedir   cita  ", esperaA: "  al fontanero " }));
    expect(r).toEqual({
      ok: true,
      datos: { ...datos(), titulo: "Pedir cita", esperaA: "al fontanero" },
    });
  });

  it("rechaza el título vacío o demasiado largo", () => {
    expect(validarTareaHogar(datos({ titulo: "   " })).ok).toBe(false);
    expect(validarTareaHogar(datos({ titulo: "x".repeat(121) })).ok).toBe(false);
  });

  it("rechaza categoría o niveles fuera de la lista", () => {
    const mal = datos();
    (mal as { categoria: string }).categoria = "trabajo";
    expect(validarTareaHogar(mal).ok).toBe(false);
    const mal2 = datos();
    (mal2 as { urgencia: string }).urgencia = "mucho";
    expect(validarTareaHogar(mal2).ok).toBe(false);
  });

  it("rechaza una fecha que no existe y acepta una real", () => {
    expect(validarTareaHogar(datos({ fecha: "2026-04-31" })).ok).toBe(false);
    expect(validarTareaHogar(datos({ fecha: "10/11/2026" })).ok).toBe(false);
    expect(validarTareaHogar(datos({ fecha: "2026-11-12" })).ok).toBe(true);
    expect(esFechaTareaValida("2024-02-29")).toBe(true);
    expect(esFechaTareaValida("2026-02-29")).toBe(false);
  });

  it("rechaza un «espera a» demasiado largo", () => {
    expect(validarTareaHogar(datos({ esperaA: "x".repeat(81) })).ok).toBe(false);
  });
});

describe("cuadrante", () => {
  it("cruza urgencia e importancia por separado", () => {
    expect(cuadrante({ urgencia: "alta", importancia: "alta" })).toBe("hacer-ya");
    expect(cuadrante({ urgencia: "baja", importancia: "alta" })).toBe("planificar");
    expect(cuadrante({ urgencia: "alta", importancia: "baja" })).toBe("cuando-puedas");
    expect(cuadrante({ urgencia: "media", importancia: "media" })).toBe("sin-prisa");
  });
});

describe("orden para avanzar", () => {
  it("lo vencido va primero, luego lo de hoy, luego lo que se acerca", () => {
    const vencida = tarea({ titulo: "Vencida", fecha: "2026-11-08" });
    const deHoy = tarea({ titulo: "De hoy", fecha: HOY });
    const pronto = tarea({ titulo: "Pronto", fecha: "2026-11-12" });
    const sinFecha = tarea({ titulo: "Sin fecha" });
    expect(paraAvanzar([sinFecha, pronto, deHoy, vencida], HOY).map((t) => t.titulo)).toEqual([
      "Vencida",
      "De hoy",
      "Pronto",
      "Sin fecha",
    ]);
  });

  it("a igual fecha manda la urgencia y luego la importancia (son campos distintos)", () => {
    const urgente = tarea({ titulo: "Urgente", urgencia: "alta", importancia: "baja" });
    const importante = tarea({ titulo: "Importante", urgencia: "media", importancia: "alta" });
    const normal = tarea({ titulo: "Normal", urgencia: "media", importancia: "media" });
    expect(paraAvanzar([normal, importante, urgente], HOY).map((t) => t.titulo)).toEqual([
      "Importante",
      "Urgente",
      "Normal",
    ]);
    // Son campos distintos y suman por separado: urgencia alta sin importancia (60+8) pesa
    // menos que importancia alta con urgencia media (30+60).
    expect(puntuacion(urgente, HOY)).toBe(68);
    expect(puntuacion(importante, HOY)).toBe(90);
  });

  it("lo que ya está en curso recibe un empujón frente a lo pendiente igual", () => {
    const enCurso = tarea({ titulo: "En curso", estado: "en-curso" });
    const pendiente = tarea({ titulo: "Pendiente", estado: "pendiente" });
    expect(paraAvanzar([pendiente, enCurso], HOY)[0]?.titulo).toBe("En curso");
  });

  it("no incluye ni lo hecho ni lo que está en espera", () => {
    const hecha = tarea({ estado: "hecha", hechoEn: HOY });
    const espera = tarea({ estado: "en-espera", esperaA: "a que llegue el paquete" });
    expect(paraAvanzar([hecha, espera], HOY)).toEqual([]);
  });
});

describe("grupos de limpieza mental", () => {
  it("separa avanzar, en espera y hechas, con lo urgente de hoy destacado", () => {
    const vencida = tarea({ titulo: "Vencida", fecha: "2026-11-09" });
    const normal = tarea({ titulo: "Normal", fecha: "2026-11-20" });
    const espera = tarea({
      titulo: "Espera",
      estado: "en-espera",
      esperaA: "al casero",
      creadoEn: "2026-11-02",
    });
    const hecha = tarea({ titulo: "Hecha", estado: "hecha", hechoEn: "2026-11-09" });
    const g = gruposLimpiezaMental([normal, espera, hecha, vencida], HOY);
    expect(g.avanzar.map((t) => t.titulo)).toEqual(["Vencida", "Normal"]);
    expect(g.urgentesHoy.map((t) => t.titulo)).toEqual(["Vencida"]);
    expect(g.enEspera.map((t) => t.titulo)).toEqual(["Espera"]);
    expect(g.hechas.map((t) => t.titulo)).toEqual(["Hecha"]);
  });

  it("lo que lleva más tiempo en espera sale primero, para que no se olvide", () => {
    const nueva = tarea({ titulo: "Nueva", estado: "en-espera", creadoEn: "2026-11-09" });
    const vieja = tarea({ titulo: "Vieja", estado: "en-espera", creadoEn: "2026-10-01" });
    expect(enEspera([nueva, vieja]).map((t) => t.titulo)).toEqual(["Vieja", "Nueva"]);
  });

  it("las hechas viejas dejan de enseñarse y se podan", () => {
    const vieja = tarea({ estado: "hecha", hechoEn: "2026-09-01" });
    const reciente = tarea({ estado: "hecha", hechoEn: "2026-11-05" });
    expect(hechasRecientes([vieja, reciente], HOY).map((t) => t.id)).toEqual([reciente.id]);
    expect(sinHechasViejas([vieja, reciente], HOY).map((t) => t.id)).toEqual([reciente.id]);
  });
});

describe("filtrarTareasHogar", () => {
  const lista = [
    tarea({ titulo: "A", categoria: "casa" }),
    tarea({ titulo: "B", categoria: "ninas", estado: "en-espera" }),
    tarea({ titulo: "C", categoria: "ninas", estado: "hecha", hechoEn: HOY }),
  ];
  it("por categoría", () => {
    expect(
      filtrarTareasHogar(lista, { categoria: "ninas", estado: "todas" }).map((t) => t.titulo),
    ).toEqual(["B", "C"]);
  });
  it("«abiertas» deja fuera lo hecho", () => {
    expect(
      filtrarTareasHogar(lista, { categoria: "todas", estado: "abiertas" }).map((t) => t.titulo),
    ).toEqual(["A", "B"]);
  });
  it("por estado concreto", () => {
    expect(
      filtrarTareasHogar(lista, { categoria: "todas", estado: "en-espera" }).map((t) => t.titulo),
    ).toEqual(["B"]);
  });
});

describe("textoCuando", () => {
  it("dice cuándo toca sin fechas crudas", () => {
    expect(textoCuando({ fecha: null }, HOY)).toBe("sin fecha");
    expect(textoCuando({ fecha: "2026-11-07" }, HOY)).toBe("venció hace 3 días");
    expect(textoCuando({ fecha: "2026-11-09" }, HOY)).toBe("venció ayer");
    expect(textoCuando({ fecha: HOY }, HOY)).toBe("hoy");
    expect(textoCuando({ fecha: "2026-11-11" }, HOY)).toBe("mañana");
    expect(textoCuando({ fecha: "2026-11-15" }, HOY)).toBe("en 5 días");
  });
});
