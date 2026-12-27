import { describe, expect, it } from "vitest";
import { seccionesDeCompra } from "./compartir";
import { estadoInicialDemo } from "./datos-demo";
import type { EstadoHogar } from "./estado";

/**
 * `seccionesDeCompra`: la lista para compartir, agrupada por secciones del súper. La parte de
 * los artículos automáticos ya se ejercitaba por otros tests; la de lo apuntado a mano (que se
 * clasifica por el nombre si no trae categoría, se fusiona con la sección automática del mismo
 * nombre y nunca duplica sección) no la cubría nadie.
 */

function base(extra: Partial<EstadoHogar> = {}): EstadoHogar {
  return {
    ...estadoInicialDemo(),
    comidas: [],
    almuerzos: [],
    manuales: [],
    compraRevisada: {},
    ajustesCompra: {},
    ...extra,
  } as EstadoHogar;
}

describe("seccionesDeCompra: lo apuntado a mano", () => {
  it("sin categoría, el artículo se clasifica por su nombre", () => {
    const { secciones } = seccionesDeCompra(
      base({
        manuales: [
          { id: "m1", nombre: "Leche", comprado: false },
          { id: "m2", nombre: "Pañales", comprado: false, cantidad: "2 paquetes" },
        ],
      }),
    );
    expect(secciones.map((s) => s.nombre)).toEqual(["Lácteos", "Higiene y bebé"]);
    expect(secciones[0]!.lineas).toEqual(["Leche"]);
    expect(secciones[1]!.lineas).toEqual(["Pañales · 2 paquetes"]);
  });

  it("con categoría, manda la categoría y no el nombre", () => {
    const { secciones } = seccionesDeCompra(
      base({
        manuales: [{ id: "m1", nombre: "Leche", comprado: false, categoria: "bebidas" }],
      }),
    );
    expect(secciones).toHaveLength(1);
    expect(secciones[0]!.nombre).toBe("Bebidas");
    expect(secciones[0]!.lineas).toEqual(["Leche"]);
  });

  it("lo ya comprado no sale, y sin cantidad la línea es solo el nombre", () => {
    const { secciones } = seccionesDeCompra(
      base({
        manuales: [
          { id: "m1", nombre: "Pan", comprado: true },
          { id: "m2", nombre: "Sal", comprado: false },
        ],
      }),
    );
    const nombres = secciones.flatMap((s) => s.lineas);
    expect(nombres).toEqual(["Sal"]);
  });

  it("lo de mano se fusiona con la sección automática del mismo nombre, sin duplicarla", () => {
    const demo = estadoInicialDemo();
    // En la demo ya hay una sección «Lácteos» automática (la leche que pide el menú).
    const antes = seccionesDeCompra(demo).secciones.filter((s) => s.nombre === "Lácteos");
    expect(antes).toHaveLength(1);
    const conManual = {
      ...demo,
      manuales: [
        ...demo.manuales,
        { id: "mx", nombre: "Yogur griego", comprado: false, categoria: "lacteos" as const },
      ],
    } as EstadoHogar;
    const despues = seccionesDeCompra(conManual).secciones.filter((s) => s.nombre === "Lácteos");
    expect(despues).toHaveLength(1);
    expect(despues[0]!.lineas).toHaveLength(antes[0]!.lineas.length + 1);
    expect(despues[0]!.lineas).toContain("Yogur griego");
  });

  it("FIJADO (a confirmar si es intencionado): el campo «manuales» de la respuesta siempre vuelve vacío", () => {
    const r = seccionesDeCompra(
      base({ manuales: [{ id: "m1", nombre: "Leche", comprado: false }] }),
    );
    expect(r.manuales).toEqual([]);
    expect(r.secciones.length).toBeGreaterThan(0);
  });
});
