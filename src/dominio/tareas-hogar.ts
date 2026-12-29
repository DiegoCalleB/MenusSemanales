import { type FechaIso, diasEntre } from "./fechas";

/**
 * Tareas del hogar (D-218): el gestor de lo que hay que hacer en casa, pensado para vaciar la
 * cabeza. Cada tarea lleva su categoría, su urgencia y su importancia POR SEPARADO (no es lo
 * mismo lo que corre prisa que lo que de verdad importa), una fecha si la tiene y un estado.
 * Lo que está «en espera» no desaparece: se aparta de lo que se puede avanzar, con a qué o a
 * quién se espera escrito, para que deje de ocupar la cabeza sin perderse.
 *
 * Distinto de los pendientes sin fecha (D-175), que son apuntes rápidos de «algún día» sin
 * categoría ni fecha, y de las tareas de casa recurrentes (D-078) y las de cada persona
 * (zafarrancho, D-062), que se repiten. Esto es lo puntual que hay que sacar adelante.
 * Vive en el documento del hogar (`tareasHogar`), como los pendientes. Puro.
 */

export type CategoriaTareaHogar = "casa" | "ninas" | "compras" | "recados" | "mantenimiento";
export type NivelTareaHogar = "alta" | "media" | "baja";
export type EstadoTareaHogar = "pendiente" | "en-curso" | "en-espera" | "hecha";

export interface TareaHogar {
  id: string;
  titulo: string;
  categoria: CategoriaTareaHogar;
  /** Cuánto corre prisa (tiene fecha cerca o alguien lo está esperando ya). */
  urgencia: NivelTareaHogar;
  /** Cuánto importa de verdad, aunque no corra prisa. */
  importancia: NivelTareaHogar;
  /** El día en que hay que hacerlo o antes del que hay que hacerlo; null si no tiene día. */
  fecha: FechaIso | null;
  estado: EstadoTareaHogar;
  /** A qué o a quién se espera cuando está «en espera» (puede ir vacío). */
  esperaA: string;
  /** El día en que se apuntó. */
  creadoEn: FechaIso;
  /** El día en que se hizo; null si sigue sin hacer. */
  hechoEn: FechaIso | null;
}

export const CATEGORIAS_TAREA_HOGAR: readonly {
  id: CategoriaTareaHogar;
  texto: string;
  emoji: string;
}[] = [
  { id: "casa", texto: "Casa", emoji: "🏠" },
  { id: "ninas", texto: "Niñas", emoji: "🎒" },
  { id: "compras", texto: "Compras", emoji: "🛒" },
  { id: "recados", texto: "Recados", emoji: "🧾" },
  { id: "mantenimiento", texto: "Mantenimiento", emoji: "🔧" },
];

export const NIVELES_TAREA_HOGAR: readonly { id: NivelTareaHogar; texto: string }[] = [
  { id: "alta", texto: "Alta" },
  { id: "media", texto: "Media" },
  { id: "baja", texto: "Baja" },
];

export const ESTADOS_TAREA_HOGAR: readonly { id: EstadoTareaHogar; texto: string }[] = [
  { id: "pendiente", texto: "Pendiente" },
  { id: "en-curso", texto: "En curso" },
  { id: "en-espera", texto: "En espera" },
  { id: "hecha", texto: "Hecha" },
];

export const MAX_TITULO_TAREA_HOGAR = 120;
export const MAX_ESPERA_TAREA_HOGAR = 80;
export const MAX_TAREAS_HOGAR = 300;
/** Cuánto tiempo se enseña lo hecho (después se olvida solo, como en los pendientes). */
export const DIAS_HECHAS_TAREA_HOGAR = 30;

export const esCategoriaTareaHogar = (v: unknown): v is CategoriaTareaHogar =>
  CATEGORIAS_TAREA_HOGAR.some((c) => c.id === v);
export const esNivelTareaHogar = (v: unknown): v is NivelTareaHogar =>
  NIVELES_TAREA_HOGAR.some((n) => n.id === v);
export const esEstadoTareaHogar = (v: unknown): v is EstadoTareaHogar =>
  ESTADOS_TAREA_HOGAR.some((e) => e.id === v);

export const textoCategoria = (c: CategoriaTareaHogar): string =>
  CATEGORIAS_TAREA_HOGAR.find((x) => x.id === c)?.texto ?? "Casa";
export const emojiCategoria = (c: CategoriaTareaHogar): string =>
  CATEGORIAS_TAREA_HOGAR.find((x) => x.id === c)?.emoji ?? "🏠";

const limpiarTexto = (t: string): string => t.replace(/\s+/g, " ").trim();

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
/** ¿Es una fecha `AAAA-MM-DD` que existe de verdad (no el 31 de abril)? */
export const esFechaTareaValida = (f: string): boolean => {
  if (!FECHA.test(f)) return false;
  const d = new Date(`${f}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === f;
};

export interface DatosTareaHogar {
  titulo: string;
  categoria: CategoriaTareaHogar;
  urgencia: NivelTareaHogar;
  importancia: NivelTareaHogar;
  fecha: FechaIso | null;
  esperaA: string;
}

/** Comprueba y limpia lo que escribe la familia; devuelve los datos listos o el motivo. */
export function validarTareaHogar(
  d: DatosTareaHogar,
): { ok: true; datos: DatosTareaHogar } | { ok: false; motivo: string } {
  const titulo = limpiarTexto(d.titulo ?? "");
  if (titulo === "" || titulo.length > MAX_TITULO_TAREA_HOGAR) {
    return {
      ok: false,
      motivo: `Escribe qué hay que hacer (hasta ${MAX_TITULO_TAREA_HOGAR} letras).`,
    };
  }
  if (!esCategoriaTareaHogar(d.categoria)) {
    return { ok: false, motivo: "Elige una categoría de la lista." };
  }
  if (!esNivelTareaHogar(d.urgencia) || !esNivelTareaHogar(d.importancia)) {
    return { ok: false, motivo: "La urgencia y la importancia tienen que ser alta, media o baja." };
  }
  if (d.fecha !== null && !esFechaTareaValida(d.fecha)) {
    return { ok: false, motivo: "Ese día no existe: revísalo." };
  }
  const esperaA = limpiarTexto(d.esperaA ?? "");
  if (esperaA.length > MAX_ESPERA_TAREA_HOGAR) {
    return {
      ok: false,
      motivo: `Lo que se espera cabe en ${MAX_ESPERA_TAREA_HOGAR} letras.`,
    };
  }
  return {
    ok: true,
    datos: {
      titulo,
      categoria: d.categoria,
      urgencia: d.urgencia,
      importancia: d.importancia,
      fecha: d.fecha,
      esperaA,
    },
  };
}

/** El cuadrante que sale de cruzar urgencia e importancia: ayuda a decidir sin pensar mucho. */
export type CuadranteTareaHogar = "hacer-ya" | "planificar" | "cuando-puedas" | "sin-prisa";

export function cuadrante(t: Pick<TareaHogar, "urgencia" | "importancia">): CuadranteTareaHogar {
  if (t.urgencia === "alta" && t.importancia === "alta") return "hacer-ya";
  if (t.importancia === "alta") return "planificar";
  if (t.urgencia === "alta") return "cuando-puedas";
  return "sin-prisa";
}

export const TEXTO_CUADRANTE: Record<CuadranteTareaHogar, string> = {
  "hacer-ya": "Hacer ya",
  planificar: "A planificar",
  "cuando-puedas": "Cuando puedas",
  "sin-prisa": "Sin prisa",
};

const PUNTOS_NIVEL: Record<NivelTareaHogar, number> = { alta: 60, media: 30, baja: 8 };

/**
 * Cuánto «pesa» una tarea hoy, para ordenar la lista de lo que se puede avanzar: manda la fecha
 * (lo vencido primero, luego lo de hoy y lo que se acerca), después la urgencia, la importancia
 * y un empujón a lo que ya está en curso (lo empezado, a terminarlo).
 */
export function puntuacion(t: TareaHogar, hoy: FechaIso): number {
  let p = PUNTOS_NIVEL[t.urgencia] + PUNTOS_NIVEL[t.importancia];
  if (t.estado === "en-curso") p += 15;
  if (t.fecha !== null) {
    const dias = diasEntre(hoy, t.fecha);
    if (dias < 0) p += 1000 + Math.min(-dias, 30) * 10;
    else if (dias === 0) p += 500;
    else if (dias <= 7) p += (8 - dias) * 20;
  }
  return p;
}

/** Comparador de lo que se puede avanzar: primero lo que más pesa; a igualdad, lo más antiguo. */
export const compararParaAvanzar =
  (hoy: FechaIso) =>
  (a: TareaHogar, b: TareaHogar): number =>
    puntuacion(b, hoy) - puntuacion(a, hoy) ||
    (a.fecha ?? "9999-12-31").localeCompare(b.fecha ?? "9999-12-31") ||
    a.creadoEn.localeCompare(b.creadoEn) ||
    a.titulo.localeCompare(b.titulo, "es");

/** Lo que no está hecho ni en espera: se puede avanzar con ello ahora mismo. */
export const paraAvanzar = (ts: readonly TareaHogar[], hoy: FechaIso): TareaHogar[] =>
  ts
    .filter((t) => t.estado === "pendiente" || t.estado === "en-curso")
    .sort(compararParaAvanzar(hoy));

/** Lo que está parado esperando a algo o a alguien: lo más antiguo primero, que no se olvide. */
export const enEspera = (ts: readonly TareaHogar[]): TareaHogar[] =>
  ts
    .filter((t) => t.estado === "en-espera")
    .sort((a, b) => a.creadoEn.localeCompare(b.creadoEn) || a.titulo.localeCompare(b.titulo, "es"));

/** Las hechas de los últimos días, la más reciente primero. */
export const hechasRecientes = (ts: readonly TareaHogar[], hoy: FechaIso): TareaHogar[] =>
  ts
    .filter(
      (t) =>
        t.estado === "hecha" &&
        t.hechoEn !== null &&
        diasEntre(t.hechoEn, hoy) <= DIAS_HECHAS_TAREA_HOGAR,
    )
    .sort((a, b) => (b.hechoEn ?? "").localeCompare(a.hechoEn ?? ""));

/** Quita las hechas que ya no se enseñan, para que la lista no crezca sin fin. */
export const sinHechasViejas = (ts: readonly TareaHogar[], hoy: FechaIso): TareaHogar[] =>
  ts.filter(
    (t) =>
      t.estado !== "hecha" ||
      t.hechoEn === null ||
      diasEntre(t.hechoEn, hoy) <= DIAS_HECHAS_TAREA_HOGAR,
  );

export interface GruposLimpiezaMental {
  /** Lo vencido y lo de hoy dentro de lo que se puede avanzar, para verlo de un vistazo. */
  urgentesHoy: TareaHogar[];
  avanzar: TareaHogar[];
  enEspera: TareaHogar[];
  hechas: TareaHogar[];
}

/** La foto para vaciar la cabeza: qué puedo avanzar, qué está esperando y qué ya salió. */
export function gruposLimpiezaMental(
  ts: readonly TareaHogar[],
  hoy: FechaIso,
): GruposLimpiezaMental {
  const avanzar = paraAvanzar(ts, hoy);
  return {
    urgentesHoy: avanzar.filter((t) => t.fecha !== null && t.fecha <= hoy),
    avanzar,
    enEspera: enEspera(ts),
    hechas: hechasRecientes(ts, hoy),
  };
}

export interface FiltroTareasHogar {
  categoria: CategoriaTareaHogar | "todas";
  estado: EstadoTareaHogar | "abiertas" | "todas";
}

/** Filtra por categoría y por estado («abiertas» = todo lo que no está hecho). */
export function filtrarTareasHogar(
  ts: readonly TareaHogar[],
  filtro: FiltroTareasHogar,
): TareaHogar[] {
  return ts.filter(
    (t) =>
      (filtro.categoria === "todas" || t.categoria === filtro.categoria) &&
      (filtro.estado === "todas" ||
        (filtro.estado === "abiertas" ? t.estado !== "hecha" : t.estado === filtro.estado)),
  );
}

/** «venció hace 3 días», «hoy», «mañana», «en 5 días», «sin fecha». */
export function textoCuando(t: Pick<TareaHogar, "fecha">, hoy: FechaIso): string {
  if (t.fecha === null) return "sin fecha";
  const dias = diasEntre(hoy, t.fecha);
  if (dias < -1) return `venció hace ${-dias} días`;
  if (dias === -1) return "venció ayer";
  if (dias === 0) return "hoy";
  if (dias === 1) return "mañana";
  if (dias <= 30) return `en ${dias} días`;
  const [, mes, dia] = t.fecha.split("-");
  return `el ${Number(dia)} del ${Number(mes)}`;
}
