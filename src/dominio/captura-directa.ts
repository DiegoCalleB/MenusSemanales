import { parsearAgenda } from "./agenda";
import type { FechaIso } from "./fechas";
import { TIPOS_CAPTURA, type ItemCaptura, type TipoCaptura } from "./ia-captura";
import { leerListaDeKeep, pareceListaDeKeep } from "./keep";

/**
 * La captura sin peaje (D-220): cuando lo apuntado es UNA sola cosa, se guarda al momento, sin
 * pasar por la revisión, y la banda de «Apuntado» con Deshacer y «Mover a…» hace de red. Y si la
 * IA no responde (red, cuota agotada, respuesta que no vale o lista vacía), la captura no muere:
 * cae a los lectores de siempre —la agenda escrita a mano (D-075) y las listas de Keep (D-210)— y
 * lo que no se entiende se queda como un pendiente con el texto tal cual. Puro.
 */

/** Cómo se llama cada sitio en la banda de «Apuntado en …». */
export const DESTINO_CAPTURA: Record<TipoCaptura, string> = {
  compra: "Compra",
  evento: "Próximas fechas",
  pendiente: "Pendientes",
  papel: "Papeles",
};

/** Sin revisión solo cuando hay exactamente una cosa: con dos o más, se sigue eligiendo. */
export function esGuardadoDirecto(items: readonly ItemCaptura[]): boolean {
  return items.length === 1;
}

const vacio = {
  hasta: null,
  hora: null,
  persona: null,
  importante: false,
  repiteMeses: null,
  categoria: "otro",
} as const;

function item(tipo: TipoCaptura, titulo: string, fecha: FechaIso | null = null): ItemCaptura {
  return { tipo, titulo, fecha, ...vacio };
}

/**
 * Lo que se puede sacar de un texto sin IA: las listas pegadas de Keep van a la compra; lo que
 * lleva fecha al principio, a la agenda; cada línea sin fecha, a un pendiente; y lo que el lector
 * de agenda marca como erróneo también se queda como pendiente, para que no se pierda nada. Si no
 * sale nada, el texto entero es un pendiente.
 */
export function capturaDeRespaldo(texto: string, hoy: FechaIso): ItemCaptura[] {
  const limpio = texto.trim();
  if (limpio === "") return [];
  if (pareceListaDeKeep(limpio)) {
    const lista = leerListaDeKeep(limpio);
    if (lista.pendientes.length > 0) return lista.pendientes.map((t) => item("compra", t));
  }
  const leida = parsearAgenda(limpio, hoy);
  const salida: ItemCaptura[] = [
    ...leida.conFecha.map((a) => ({
      ...item("evento", a.titulo, a.fecha),
      hasta: a.hasta,
      hora: a.hora,
    })),
    ...leida.sinFecha.map((t) => item("pendiente", t)),
    ...leida.erroneos.map((t) => item("pendiente", t.slice(0, 200))),
  ];
  if (salida.length > 0) return salida;
  return [item("pendiente", limpio.replace(/\s+/g, " ").slice(0, 200))];
}

/**
 * A dónde se puede mover lo apuntado: a la compra y a los pendientes va todo; a una fecha (cita o
 * papel) solo lo que ya lleva día, porque sin día no hay cita que guardar.
 */
export function destinosDeMovida(de: ItemCaptura): TipoCaptura[] {
  return TIPOS_CAPTURA.filter(
    (t) => t !== de.tipo && ((t !== "evento" && t !== "papel") || de.fecha !== null),
  );
}

/** La misma cosa, en otro sitio: lo que el sitio nuevo no usa se suelta; el día, si lo hay, se queda. */
export function itemEnDestino(de: ItemCaptura, destino: TipoCaptura): ItemCaptura {
  switch (destino) {
    case "compra":
      return {
        ...de,
        tipo: "compra",
        fecha: null,
        hasta: null,
        hora: null,
        repiteMeses: null,
        categoria: "otro",
      };
    case "pendiente":
      return {
        ...de,
        tipo: "pendiente",
        fecha: null,
        hasta: null,
        hora: null,
        repiteMeses: null,
        categoria: "otro",
      };
    case "evento":
      return { ...de, tipo: "evento", repiteMeses: null, categoria: "otro" };
    case "papel":
      return { ...de, tipo: "papel", hasta: null, hora: null };
  }
}
