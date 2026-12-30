import { describe, expect, it } from "vitest";
import {
  capturaDeRespaldo,
  destinosDeMovida,
  esGuardadoDirecto,
  itemEnDestino,
} from "./captura-directa";
import type { ItemCaptura } from "./ia-captura";

const HOY = "2026-12-30" as const;

const cosa = (parcial: Partial<ItemCaptura>): ItemCaptura => ({
  tipo: "pendiente",
  titulo: "Algo",
  fecha: null,
  hasta: null,
  hora: null,
  persona: null,
  importante: false,
  repiteMeses: null,
  categoria: "otro",
  ...parcial,
});

describe("captura directa (D-220)", () => {
  it("solo es directo con exactamente una cosa", () => {
    expect(esGuardadoDirecto([])).toBe(false);
    expect(esGuardadoDirecto([cosa({})])).toBe(true);
    expect(esGuardadoDirecto([cosa({}), cosa({})])).toBe(false);
  });

  it("el respaldo saca la cita de una fecha escrita al principio, con su hora", () => {
    const r = capturaDeRespaldo("3 enero Dentista 18:00", HOY);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      tipo: "evento",
      titulo: "Dentista",
      fecha: "2027-01-03",
      hora: "18:00",
    });
  });

  it("el respaldo deja sin fecha como un pendiente, tal cual", () => {
    const r = capturaDeRespaldo("Llamar al fontanero", HOY);
    expect(r).toEqual([cosa({ tipo: "pendiente", titulo: "Llamar al fontanero" })]);
  });

  it("el respaldo entiende una lista de Keep como compra, sin lo ya marcado", () => {
    const r = capturaDeRespaldo("☐ Leche\n☐ Huevos\n☑ Pan", HOY);
    expect(r.map((i) => [i.tipo, i.titulo])).toEqual([
      ["compra", "Leche"],
      ["compra", "Huevos"],
    ]);
  });

  it("el respaldo con fecha y pendiente a la vez da dos cosas: toca revisar", () => {
    const r = capturaDeRespaldo("3 enero Dentista\nLlamar al fontanero", HOY);
    expect(r).toHaveLength(2);
    expect(esGuardadoDirecto(r)).toBe(false);
    expect(r[0]).toMatchObject({ tipo: "evento", titulo: "Dentista" });
    expect(r[1]).toMatchObject({ tipo: "pendiente", titulo: "Llamar al fontanero" });
  });

  it("el respaldo, si no entiende nada, guarda el texto entero como un pendiente", () => {
    const r = capturaDeRespaldo("asdf qwer zxcv", HOY);
    expect(r).toEqual([cosa({ tipo: "pendiente", titulo: "asdf qwer zxcv" })]);
  });

  it("mover: sin día no se puede ir a una fecha; con día, a cualquier sitio", () => {
    expect(destinosDeMovida(cosa({ tipo: "compra" }))).toEqual(["pendiente"]);
    expect(destinosDeMovida(cosa({ tipo: "pendiente" }))).toEqual(["compra"]);
    expect(destinosDeMovida(cosa({ tipo: "evento", fecha: "2027-01-03" }))).toEqual([
      "compra",
      "pendiente",
      "papel",
    ]);
    expect(destinosDeMovida(cosa({ tipo: "papel", fecha: "2027-01-03", repiteMeses: 12 }))).toEqual(
      ["compra", "evento", "pendiente"],
    );
  });

  it("al mover se suelta lo que el sitio nuevo no usa y se conserva el día", () => {
    const cita = cosa({
      tipo: "evento",
      titulo: "Dentista",
      fecha: "2027-01-03",
      hora: "18:00",
    });
    expect(itemEnDestino(cita, "compra")).toMatchObject({
      tipo: "compra",
      fecha: null,
      hora: null,
    });
    expect(itemEnDestino(cita, "pendiente")).toMatchObject({ tipo: "pendiente", fecha: null });
    expect(itemEnDestino(cita, "papel")).toMatchObject({
      tipo: "papel",
      fecha: "2027-01-03",
      hora: null,
      hasta: null,
    });
    expect(itemEnDestino(cosa({ tipo: "compra", titulo: "Leche" }), "pendiente")).toMatchObject({
      tipo: "pendiente",
      titulo: "Leche",
    });
  });
});
