import { contarSemana, estadoDelGrupo, OBJETIVOS_SEMANALES } from "@/dominio/equilibrio";
import type { EstadoEquilibrio } from "@/dominio/equilibrio";
import type { Apunte } from "@/dominio/agenda";
import { semanaDe, sumarDias } from "@/dominio/fechas";
import type { FechaIso } from "@/dominio/fechas";
import type { GrupoPlato } from "@/dominio/menu";
import { leerMenuCole } from "@/dominio/menu-cole";
import { TEXTO_MENU_COLE_NOVIEMBRE_2026 } from "@/dominio/menu-cole-ejemplo";
import { gruposLimpiezaMental } from "@/dominio/tareas-hogar";
import type { GruposLimpiezaMental } from "@/dominio/tareas-hogar";
import { estadoInicialDemo } from "./datos-demo";
import type { EstadoHogar } from "./estado";

/**
 * Datos de la demo pública (ruta `/demo`, D-219): la que se enseña desde el portfolio.
 *
 * La app real es privada y nadie entra en ella. Esta demo enseña el producto de verdad —las
 * mismas vistas y la misma lógica de dominio— con una familia inventada, la familia Ortega.
 * Parte del estado de ejemplo interno (`datos-demo`) y le cambia TODAS las personas por las
 * ficticias, en los nombres y en los ids, para que ningún dato de la familia real pueda salir
 * por esta ruta. Un test vigila que ningún nombre real aparece en el estado resultante.
 *
 * Solo lectura por diseño: la página de la demo no monta el proveedor del hogar ni la nube; es
 * un componente de servidor que pinta este estado y no ofrece ninguna acción que escriba.
 */

/** La familia inventada de la demo pública. */
export const FAMILIA_DEMO_PUBLICA = "Familia Ortega";

/** Correspondencia entre las personas del ejemplo interno y las ficticias de la demo pública. */
const PERSONAS_FICTICIAS: Readonly<Record<string, { id: string; nombre: string }>> = {
  diego: { id: "martin", nombre: "Martín" },
  ana: { id: "lucia", nombre: "Lucía" },
  alba: { id: "nora", nombre: "Nora" },
  emma: { id: "vera", nombre: "Vera" },
};

const idFicticio = (id: string): string => PERSONAS_FICTICIAS[id]?.id ?? id;

const renombrarTexto = (t: string): string =>
  t
    .replaceAll("Diego", "Martín")
    .replaceAll("Ana", "Lucía")
    .replaceAll("Alba", "Nora")
    .replaceAll("Emma", "Vera");

/** Cambia los nombres propios en cualquier texto del estado, a cualquier profundidad. */
function renombrarProfundo<T>(valor: T): T {
  if (typeof valor === "string") return renombrarTexto(valor) as T;
  if (Array.isArray(valor)) return valor.map((v) => renombrarProfundo(v)) as T;
  if (valor !== null && typeof valor === "object") {
    const salida: Record<string, unknown> = {};
    for (const [clave, v] of Object.entries(valor)) salida[clave] = renombrarProfundo(v);
    return salida as T;
  }
  return valor;
}

/** El estado completo de la demo pública: el del ejemplo interno, con la familia inventada. */
export function estadoDemoPublica(): EstadoHogar {
  const e = renombrarProfundo(estadoInicialDemo());
  return {
    ...e,
    personas: e.personas.map((p) => {
      const f = PERSONAS_FICTICIAS[p.id];
      return f ? { ...p, id: f.id, nombre: f.nombre } : p;
    }),
    mochila: e.mochila.map((m) => ({ ...m, personaId: idFicticio(m.personaId) })),
    cargas: e.cargas.map((c) => ({
      ...c,
      responsableId: c.responsableId ? idFicticio(c.responsableId) : null,
    })),
    turnos: e.turnos.map((t) => ({ ...t, personaId: idFicticio(t.personaId) })),
  };
}

export interface DiaSemanaDemo {
  fecha: FechaIso;
  nombreDia: string;
  /** El menú del comedor de ese día (nombres de los platos), si el cole lo ha publicado. */
  cole: { primero: string; segundo: string | null; postre: string | null } | null;
  /** La cena elegida en casa para ese día, si ya está decidida. */
  cena: string | null;
}

const NOMBRES_DIA: readonly string[] = [
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
  "domingo",
];

/**
 * La semana de la demo (de lunes a viernes): el menú del cole leído del texto de ejemplo con el
 * lector de la propia app y las cenas del estado, día a día. Es el corazón de ¡Hecho!: la cena
 * se decide sabiendo lo que ya han comido en el cole.
 */
export function semanaDemoPublica(e: EstadoHogar = estadoDemoPublica()): DiaSemanaDemo[] {
  const { desde } = semanaDe(e.hoy);
  const diasCole = leerMenuCole(TEXTO_MENU_COLE_NOVIEMBRE_2026).dias;
  return [0, 1, 2, 3, 4].map((i) => {
    const fecha = sumarDias(desde, i);
    const cole = diasCole.find((d) => d.fecha === fecha);
    const cena = e.comidas.find((c) => c.fecha === fecha);
    return {
      fecha,
      nombreDia: NOMBRES_DIA[i] ?? "",
      cole:
        cole && cole.primero
          ? { primero: cole.primero, segundo: cole.segundo, postre: cole.postre }
          : null,
      cena: cena ? cena.plato.nombre : null,
    };
  });
}

export interface GrupoEquilibrioDemo {
  grupo: GrupoPlato;
  nombre: string;
  n: number;
  min: number;
  max: number;
  estado: EstadoEquilibrio;
}

/** El equilibrio de la semana (cole + cenas) con la lógica de `dominio/equilibrio`. */
export function equilibrioDemoPublica(
  e: EstadoHogar = estadoDemoPublica(),
): GrupoEquilibrioDemo[] {
  const cenas: Record<FechaIso, GrupoPlato> = {};
  for (const c of e.comidas) {
    // La comida planificada guarda el plato sin grupo; el grupo vive en el catálogo de platos.
    const grupo = e.platos.find((p) => p.id === c.plato.id)?.grupo;
    if (grupo) cenas[c.fecha] = grupo;
  }
  const conteo = contarSemana(e.hoy, e.colegio, cenas);
  const salida: GrupoEquilibrioDemo[] = [];
  for (const grupo of Object.keys(OBJETIVOS_SEMANALES) as GrupoPlato[]) {
    const r = estadoDelGrupo(grupo, conteo);
    if (r) {
      salida.push({
        grupo,
        nombre: r.objetivo.nombre,
        n: r.n,
        min: r.objetivo.min,
        max: r.objetivo.max,
        estado: r.estado,
      });
    }
  }
  return salida;
}

/** Las fechas de la familia inventada: cole, salud, planes y casa, todo de mentira. */
export const FECHAS_DEMO_PUBLICA: readonly Apunte[] = [
  {
    id: "f-teatro",
    fecha: "2026-11-07",
    hasta: null,
    hora: "18:00",
    titulo: "Teatro en familia: «El bosque animado»",
  },
  {
    id: "f-dentista",
    fecha: "2026-11-10",
    hasta: null,
    hora: "17:30",
    titulo: "Dentista de Nora",
  },
  {
    id: "f-excursion",
    fecha: "2026-11-12",
    hasta: null,
    hora: null,
    titulo: "Excursión del cole de Vera: mochila con agua y gorra",
  },
  {
    id: "f-abuelos",
    fecha: "2026-11-14",
    hasta: null,
    hora: "14:00",
    titulo: "Comida en casa de los abuelos",
  },
  {
    id: "f-coche",
    fecha: "2026-11-18",
    hasta: null,
    hora: "09:15",
    titulo: "Revisión del coche",
  },
];

/** Las tareas del hogar de la demo, agrupadas como en la pantalla real (limpieza mental). */
export function tareasDemoPublica(e: EstadoHogar = estadoDemoPublica()): GruposLimpiezaMental {
  return gruposLimpiezaMental(e.tareasHogar, e.hoy);
}

export interface CompraDemo {
  nombre: string;
  detalle: string;
}

const formatoCantidad = (n: number): string => n.toLocaleString("es-ES");

/**
 * Lo que habría que comprar según la despensa de la demo: lo que está por debajo del mínimo
 * marcado y lo apuntado a mano, como hace la lista de la compra de la app.
 */
export function compraDemoPublica(e: EstadoHogar = estadoDemoPublica()): CompraDemo[] {
  const porId = new Map(e.ingredientes.map((i) => [i.id, i]));
  const salida: CompraDemo[] = [];
  for (const item of e.despensa) {
    if (item.minimo === null || item.cantidad >= item.minimo) continue;
    const ingrediente = porId.get(item.ingredienteId);
    if (!ingrediente) continue;
    salida.push({
      nombre: ingrediente.nombre,
      detalle: `quedan ${formatoCantidad(item.cantidad)} ${ingrediente.unidad} y el mínimo es ${formatoCantidad(item.minimo)} ${ingrediente.unidad}`,
    });
  }
  for (const manual of e.manuales) {
    if (!manual.comprado) salida.push({ nombre: manual.nombre, detalle: "apuntado a mano" });
  }
  return salida;
}
