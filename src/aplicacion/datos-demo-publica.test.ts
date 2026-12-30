import { describe, expect, it } from "vitest";
import {
  compraDemoPublica,
  equilibrioDemoPublica,
  estadoDemoPublica,
  FECHAS_DEMO_PUBLICA,
  semanaDemoPublica,
  tareasDemoPublica,
} from "./datos-demo-publica";

/**
 * La demo pública es la única puerta abierta de una app privada: estos tests son el candado.
 * Si alguien cambia los datos de ejemplo y se cuela un nombre o un id de la familia real,
 * la suite se pone roja antes de que salga a producción.
 */
const NOMBRES_REALES = ["Diego", "Ana", "Alba", "Emma"];
const IDS_REALES = ["diego", "ana", "alba", "emma"];

describe("estadoDemoPublica", () => {
  it("no contiene ningún nombre ni id de la familia real, a ninguna profundidad", () => {
    const e = estadoDemoPublica();
    const texto = JSON.stringify(e);
    for (const nombre of NOMBRES_REALES) {
      expect(new RegExp(`\\b${nombre}\\b`).test(texto), nombre).toBe(false);
    }
    for (const id of IDS_REALES) {
      expect(texto, id).not.toContain(`"${id}"`);
    }
    for (const fecha of FECHAS_DEMO_PUBLICA) {
      for (const nombre of NOMBRES_REALES) {
        expect(new RegExp(`\\b${nombre}\\b`).test(fecha.titulo), nombre).toBe(false);
      }
    }
  });

  it("la familia es la inventada: Martín, Lucía, Nora y Vera", () => {
    const e = estadoDemoPublica();
    expect(e.personas.map((p) => p.nombre)).toEqual(["Martín", "Lucía", "Nora", "Vera"]);
    expect(e.personas.map((p) => p.id)).toEqual(["martin", "lucia", "nora", "vera"]);
  });

  it("todas las referencias a personas usan los ids ficticios", () => {
    const e = estadoDemoPublica();
    const ids = new Set(e.personas.map((p) => p.id));
    for (const m of e.mochila) expect(ids.has(m.personaId)).toBe(true);
    for (const t of e.turnos) expect(ids.has(t.personaId)).toBe(true);
    for (const c of e.cargas) {
      if (c.responsableId) expect(ids.has(c.responsableId)).toBe(true);
    }
  });
});

describe("semanaDemoPublica", () => {
  it("enseña los cinco días de cole con su menú y las cenas decididas", () => {
    const semana = semanaDemoPublica();
    expect(semana).toHaveLength(5);
    expect(semana.map((d) => d.nombreDia)).toEqual([
      "lunes",
      "martes",
      "miércoles",
      "jueves",
      "viernes",
    ]);
    // El lunes 2 es festivo: el cole no publica menú ese día y la demo lo enseña tal cual.
    expect(semana[0]?.cole).toBeNull();
    const conCole = semana.filter((d) => d.cole !== null);
    expect(conCole).toHaveLength(4);
    for (const d of conCole) expect(d.cole?.primero).toBeTruthy();
    expect(semana.find((d) => d.fecha === "2026-11-03")?.cole?.primero).toContain(
      "Guiso de lentejas",
    );
    const conCena = semana.filter((d) => d.cena !== null);
    expect(conCena.length).toBeGreaterThanOrEqual(3);
    expect(semana.find((d) => d.fecha === "2026-11-04")?.cena).toBe("Arroz con pollo al curry");
  });
});

describe("equilibrioDemoPublica", () => {
  it("devuelve los cuatro grupos con objetivo, con su estado", () => {
    const grupos = equilibrioDemoPublica();
    expect(grupos.map((g) => g.grupo).sort()).toEqual(["carne", "huevo", "legumbre", "pescado"]);
    for (const g of grupos) {
      expect(g.n).toBeGreaterThanOrEqual(0);
      expect(["falta", "bien", "completo"]).toContain(g.estado);
      expect(g.min).toBeLessThanOrEqual(g.max);
    }
  });
});

describe("tareasDemoPublica", () => {
  it("agrupa como la pantalla real: algo que avanzar, algo en espera y algo hecho", () => {
    const grupos = tareasDemoPublica();
    expect(grupos.avanzar.length).toBeGreaterThanOrEqual(2);
    expect(grupos.enEspera).toHaveLength(1);
    expect(grupos.hechas).toHaveLength(1);
    // La del filtro de la campana venció el 30 de octubre: manda en lo urgente.
    expect(grupos.urgentesHoy.map((t) => t.id)).toContain("th-filtro");
    // Y ninguna tarea nombra a la familia real.
    const texto = JSON.stringify(grupos);
    for (const nombre of NOMBRES_REALES) {
      expect(new RegExp(`\\b${nombre}\\b`).test(texto), nombre).toBe(false);
    }
  });
});

describe("compraDemoPublica", () => {
  it("saca lo que está bajo mínimos y lo apuntado a mano", () => {
    const compra = compraDemoPublica();
    const nombres = compra.map((c) => c.nombre);
    expect(nombres).toContain("Huevos");
    expect(nombres).toContain("Leche");
    expect(nombres).toContain("Papel de cocina");
  });
});
