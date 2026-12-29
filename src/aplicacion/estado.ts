import { calcularCompra, type ArticuloCompra } from "@/dominio/compra";
import {
  StockCaducadoError,
  StockInsuficienteError,
  aplicarMovimientos,
  descartarCaducados,
  invertirMovimientos,
  planificarCocinado,
} from "@/dominio/despensa";
import {
  ingredienteNuevoSchema,
  normalizarNombre,
  validarPlato,
  type IngredienteNuevo,
  type PlatoEditable,
} from "@/dominio/catalogo";
import {
  CATEGORIAS,
  type Categoria,
  MAX_LARGO_ARTICULO,
  claveArticulo,
  clasificarArticulo,
  partirDictado,
  separarCantidad,
} from "@/dominio/habituales";
import {
  type Cumple,
  type EstadoRegalo,
  type Relacion,
  avisosDeCumples,
  parsearCumples,
  proximaFecha,
} from "@/dominio/cumples";
import { type FrecuenciaTarea, type Tarea, alternarTarea } from "@/dominio/tareas";
import { type CosaQueLlevar, MAX_ANTES, podarPreparadas } from "@/dominio/mochila";
import { type VotoBarrio, conVoto } from "@/dominio/gustos-barrio";
import {
  MAX_PENDIENTES,
  MAX_TEXTO_PENDIENTE,
  type Pendiente,
  sinHechosViejos,
  validarPendiente,
} from "@/dominio/pendientes";
import {
  MAX_TAREAS_HOGAR,
  type EstadoTareaHogar,
  type TareaHogar,
  sinHechasViejas as sinHechasViejasTareaHogar,
  validarTareaHogar,
} from "@/dominio/tareas-hogar";
import {
  MAX_OBJETIVOS,
  type Objetivo,
  leerLista,
  mismoObjetivo,
  validarObjetivo,
  validarPaso,
} from "@/dominio/objetivos";
import { type AjusteHoy, limpiarAjuste } from "@/dominio/hoy";
import {
  MAX_REPETIDAS,
  type Repetida,
  eventosDeRepetidas,
  posponerUnaSemana,
  validarRepetida,
} from "@/dominio/repetidas";
import { type Modo, esModo } from "@/dominio/modo";
import { type AvisosCfg, limpiarCfg } from "@/dominio/avisos-personales";
import { MAX_NOTAS, type Nota, type TipoNota, validarNota } from "@/dominio/notas";
import {
  type CategoriaVencimiento,
  MAX_VENCIMIENTOS,
  type Vencimiento,
  esFechaValida,
  renovar,
  validarDatos,
} from "@/dominio/vencimientos";
import { MAX_NOMBRE_MEDICAMENTO, type Medicamento, podarTomadas } from "@/dominio/medicacion";
import {
  type Cuidado,
  MAX_HABITOS,
  MAX_VASOS_AL_DIA,
  cuidadoDe,
  diaDe,
  podarDias,
  validarAjustes,
} from "@/dominio/cuidado";
import { type AjusteCole, MAX_LARGO_MOTIVO, diaOficial } from "@/dominio/calendario-escolar";
import {
  type Almuerzo,
  DIAS_ATRAS_COMIDA,
  MAX_LARGO_ALMUERZO,
  menuDeComidaEnCasa,
} from "@/dominio/almuerzos";
import { type Apunte, esSorpresa, parsearAgenda, separarHoraDelTitulo } from "@/dominio/agenda";
import {
  type ConjuntoCasa,
  PLANTILLAS,
  type TareaCasa,
  aplazarUnDia,
  marcarHecha,
  repartirEntre,
} from "@/dominio/casa";
import { type Compatibilidad, compatibilidadConCole } from "@/dominio/compatibilidad";
import { contarSemana } from "@/dominio/equilibrio";
import { idDerivado } from "@/dominio/identificadores";
import { faltanComponentes } from "@/dominio/componentes";
import { explicarOpcion, type ExplicacionOpcion } from "@/dominio/explicacion";
import { cenaDeEmergencia, type OpcionEmergencia } from "@/dominio/emergencia";
import { proximosACaducar } from "@/dominio/despensa";
import { redondear } from "@/dominio/numeros";
import { type FechaIso, semanaDe, sumarDias, diaSemanaIso } from "@/dominio/fechas";
import {
  ordenarCatalogo,
  proponerMenu,
  type DiaMenu,
  type GrupoPlato,
  type MenuCole,
  type Opcion,
  type MenuPropuesto,
  type PlatoMenu,
} from "@/dominio/menu";
import {
  calcularReparto,
  proponerRotacion,
  type Ocurrencia,
  type Reparto,
} from "@/dominio/reparto";
import {
  type EntradaRegistro,
  MAX_ENTRADAS_REGISTRO,
  idDeEntrada,
  limpiarQue,
} from "@/dominio/registro";
import {
  COSTE_MAXIMO,
  COSTE_MINIMO,
  type Canje,
  MAX_PREMIOS,
  type Premio,
  clavePremio,
  costeValido,
  limpiarNombrePremio,
  premiosDeEjemplo,
  saldoDeEstrellas,
} from "@/dominio/premios";
import type {
  Carga,
  ComidaPlanificada,
  Ingrediente,
  ItemDespensa,
  Movimiento,
  MovimientoAplicado,
  Persona,
  Turno,
  Ubicacion,
} from "@/dominio/tipos";

/**
 * Estado del hogar y su reductor. Es PURO (sin red, sin reloj, sin azar): recibe una acción y
 * devuelve el estado nuevo, usando las funciones del dominio. La interfaz lo consume con
 * `useReducer`; cuando haya acceso con cuenta, un adaptador de Supabase persistirá las mismas
 * operaciones sin cambiar esta lógica.
 */

export const MAX_LARGO_NOMBRE_PERSONA = 60;
export const MAX_LARGO_CANTIDAD = 20;

const sinClave = <T>(o: Record<string, T>, clave: string): Record<string, T> => {
  const { [clave]: _quitada, ...resto } = o;
  void _quitada;
  return resto;
};
export const MAX_LARGO_NOTA_MENU = 140;

export interface ArticuloManual {
  id: string;
  nombre: string;
  comprado: boolean;
  /** Sección del súper deducida del nombre (leche → lácteos, pañales → higiene…). */
  categoria?: Categoria;
  /** Cuánto: «2», «12», «1 kg». Texto libre y corto. */
  cantidad?: string;
}

export interface CompraRealizada {
  id: string;
  ingredienteId: string;
  nombre: string;
  cantidad: number;
  unidad: Ingrediente["unidad"];
  operacionId: string;
}

export interface Operacion {
  id: string;
  tipo: "compra" | "cocinar" | "ajuste";
  descripcion: string;
  aplicados: MovimientoAplicado[];
  deshecha: boolean;
}

export interface Aviso {
  /** Cambia con cada aviso, para reiniciar el temporizador de la interfaz. */
  id: number;
  tipo: "ok" | "error";
  texto: string;
  /** Si existe, el aviso ofrece «Deshacer» sobre esta operación. */
  operacionId?: string;
}

export interface EstadoHogar {
  hoy: FechaIso;
  ingredientes: Ingrediente[];
  platos: PlatoMenu[];
  /** Ingredientes que la familia no quiere ver en el menú (alergias, sabores que no gustan). */
  excluirIngredientes: string[];
  /** Menú del cole de cada día (primer y segundo plato). */
  colegio: Record<FechaIso, MenuCole>;
  /** Días en que se llega tarde: el tiempo máximo baja a 15 minutos. */
  llegoTarde: FechaIso[];
  /** Cuánto se planifica: lo que queda de semana o los próximos 15 días (para adelantar la compra). */
  horizonte: "semana" | "quincena" | "mes";
  /** Valoraciones de 1 a 5: plato → persona → puntos. La media alimenta al motor del menú. */
  valoraciones: Record<string, Record<string, number>>;
  /** Fechas señaladas (cumpleaños, fiestas): se ven en el calendario y no se autocompletan. */
  eventos: Record<FechaIso, { titulo: string; emoji: string }>;
  /** Cumpleaños (familia, amigos, cole) con las ideas y el estado del regalo. */
  cumples: Cumple[];
  /** Apuntes con fecha escritos a mano, como en una nota (D-075). */
  agenda: Apunte[];
  /** Lo recurrente de la casa: sábanas, toallas, filtros… (D-078). */
  casa: TareaCasa[];
  /** La comida del mediodía de los días en que hay que pensarla (D-079). */
  almuerzos: Almuerzo[];
  /** Cantidades de la compra cambiadas a mano (ingrediente → cantidad; 0 = no hace falta). */
  ajustesCompra: Record<string, number>;
  /**
   * Lo que pide el menú y ya se ha revisado (D-157): ingrediente → cantidad revisada. La app no
   * sabe bien lo que hay en casa, así que lo del menú no entra solo en la lista: se propone y se
   * elige. Si luego el menú pide más de lo revisado, se vuelve a proponer.
   */
  compraRevisada: Record<string, number>;
  /** Nota corta de la cena de un día: «o igual lomo, depende» (D-096). */
  notasMenu: Record<FechaIso, string>;
  /** Quién ha hecho qué cada día (D-108). En tablas (`registro_hogar`); aquí, los últimos días. */
  registro: EntradaRegistro[];
  /** Premios del zafarrancho que fija la familia (D-117). En tablas (`premio_hogar`). */
  premios: Premio[];
  /** Estrellas gastadas: cuándo y quién canjeó qué (D-117). En tablas (`canje_hogar`). */
  canjes: Canje[];
  /** Tareas de cada persona (rutinas diarias y cosas puntuales). */
  tareas: Tarea[];
  /** Qué llevar al cole o a una actividad (D-136). En el documento del hogar. */
  mochila: CosaQueLlevar[];
  /** Medicación (D-166): qué toma cada persona, a qué hora y qué días. En el documento del hogar. */
  medicacion: Medicamento[];
  /** Lo que nos gusta (o no) de los planes del barrio (D-171): sirve para destacar los que más pegan. */
  gustosBarrio: VotoBarrio[];
  /** Papeles y vencimientos (D-174): ITV, seguros, DNI, pasaportes… con su fecha y sus avisos. */
  vencimientos: Vencimiento[];
  /** Pendientes sin fecha (D-175): lo que hay que hacer «algún día». */
  pendientes: Pendiente[];
  /** Tareas del hogar (D-218): lo puntual de la casa, con categoría, urgencia, importancia y fecha. En el documento. */
  tareasHogar: TareaHogar[];
  /** Objetivos a plazos de cada persona (D-195): personales, no salen de la app. */
  objetivos: Objetivo[];
  /** Qué tarjetas ve cada persona en «Hoy» y en qué orden (D-196). */
  ajustesHoy: AjusteHoy[];
  /** Fechas que se repiten (D-211): «viene Yolanda» cada 2 semanas, con aviso el día antes. */
  repetidas: Repetida[];
  /** El espacio de cada persona (D-206): «familia» o «completo» (con su espacio personal). */
  modos: Record<string, Modo>;
  /** El laboratorio (D-206): barrio, premios, reparto, Metropolitano y regalo, encendidos o no. */
  laboratorio: boolean;
  /** Notas, ideas y recuerdos de cada persona (D-199): personales, no salen de la app. */
  notas: Nota[];
  /** Cuidarse (D-182): agua, ejercicio y hábitos de cada persona. En el documento del hogar. */
  cuidado: Cuidado[];
  /** Los días para los que ya se dejó preparado el paraguas y la ropa de lluvia (D-176). */
  lluviaPreparada: FechaIso[];
  /**
   * Lo que apunta la familia sobre el calendario escolar (D-144): días sin cole propios del centro
   * (libre disposición) o «ese día sí hay cole». Manda sobre el calendario oficial. En el documento.
   */
  diasCole: AjusteCole[];
  /**
   * Cómo fue cada cita ya pasada, de 1 a 5 estrellas (D-152), por «fecha|título»: así sigue
   * valiendo aunque la cita cambie de identificador al guardarse en la nube. En el documento.
   */
  puntuacionesCitas: Record<string, number>;
  /** Días en que no se planifica cena en casa (salir, comer fuera, no hace falta). */
  saltados: FechaIso[];
  personas: Persona[];
  despensa: ItemDespensa[];
  comidas: ComidaPlanificada[];
  manuales: ArticuloManual[];
  compras: CompraRealizada[];
  operaciones: Operacion[];
  cargas: Carga[];
  turnos: Turno[];
  ocurrencias: Ocurrencia[];
  siguienteId: number;
  aviso: Aviso | null;
}

export type Accion =
  | { tipo: "comprar"; ingredienteId: string }
  | { tipo: "manual/anadir"; nombre: string }
  | { tipo: "manual/alternar"; id: string }
  | {
      tipo: "manual/importar";
      articulos: ReadonlyArray<{ nombre: string; cantidad: string; categoria: Categoria }>;
    }
  | { tipo: "manual/editar"; id: string; nombre?: string; cantidad?: string }
  | { tipo: "compra/cantidad"; ingredienteId: string; cantidad: number }
  | { tipo: "compra/restablecer"; ingredienteId: string }
  /** Lo que propone el menú (D-157): qué se añade a la lista y qué no hace falta. */
  | { tipo: "compra/revisar"; anadir: string[]; descartar: string[] }
  | { tipo: "manual/borrar"; id: string }
  | { tipo: "cocinar"; platoId: string; raciones: number }
  | { tipo: "ajustar"; ingredienteId: string; ubicacion: Ubicacion; delta: number }
  | { tipo: "tirarCaducado"; ingredienteId: string; ubicacion: Ubicacion }
  | { tipo: "deshacer"; operacionId: string }
  | { tipo: "menu/elegir"; fecha: FechaIso; platoId: string }
  | {
      tipo: "cumple/anadir";
      nombre: string;
      dia: number;
      mes: number;
      anio?: number | null;
      relacion: Relacion;
      gustos?: string[];
      personaId?: string | null;
      idBase?: string;
    }
  | { tipo: "cumple/importar"; texto: string; relacion: Relacion; idBase?: string }
  | {
      tipo: "persona/guardar";
      /** Sin `id`, se crea una persona nueva. */
      id?: string;
      nombre: string;
      personaTipo: Persona["tipo"];
      factorRacion: number;
      idBase?: string;
    }
  | { tipo: "persona/activar"; id: string; activa: boolean }
  | {
      tipo: "agenda/anadir";
      texto: string;
      personaId: string | null;
      idBase?: string;
      /** Sorpresa (D-217): Conchi no lo cuenta. También se marca sola si el título dice «sorpresa». */
      secreta?: boolean;
    }
  /** Marca o desmarca una cita como sorpresa (D-217). */
  | { tipo: "agenda/secreta"; id: string; secreta: boolean }
  | {
      tipo: "agenda/cita";
      fecha: FechaIso;
      hasta?: FechaIso | null;
      hora?: string | null;
      titulo: string;
      idBase?: string;
    }
  | { tipo: "agenda/borrar"; id: string }
  /** Cambia una cita o fecha apuntada (D-133): título, día, último día y hora. */
  | {
      tipo: "agenda/editar";
      id: string;
      titulo: string;
      fecha: FechaIso;
      hasta?: string | null;
      hora?: string | null;
      secreta?: boolean;
    }
  /** Puntúa una cita que ya ha pasado (D-152): de 1 a 5 estrellas; 0 la quita; -1 es «no fui» (D-213). */
  | { tipo: "agenda/valorar"; id: string; estrellas: number }
  /** Pasa a «hora» la que está escrita al final del título de una cita sin hora (D-134). */
  | { tipo: "agenda/arreglarHoras" }
  | { tipo: "almuerzo/anadir"; fecha: FechaIso; texto?: string; platoId?: string; idBase?: string }
  | { tipo: "almuerzo/borrar"; id: string }
  /** Cambia una comida del mediodía: el día y qué se come (D-133). */
  | { tipo: "almuerzo/editar"; id: string; fecha: FechaIso; texto?: string; platoId?: string }
  | {
      tipo: "casa/anadir";
      titulo: string;
      cadaDias: number;
      responsableId: string | null;
      idBase?: string;
    }
  | { tipo: "casa/plantilla"; conjunto?: ConjuntoCasa; idBase?: string }
  | { tipo: "casa/aListaCompra"; id: string }
  | { tipo: "casa/hecha"; id: string }
  | { tipo: "casa/aplazar"; id: string }
  | { tipo: "casa/asignar"; id: string; responsableId: string | null }
  | { tipo: "casa/repartir" }
  | { tipo: "casa/borrar"; id: string }
  /** Cambia una tarea recurrente de la casa: qué es, cada cuántos días y su dibujo (D-133). */
  | { tipo: "casa/editar"; id: string; titulo: string; cadaDias: number; emoji?: string }
  | { tipo: "cumple/borrar"; id: string }
  /** Cambia un cumpleaños: nombre, día, mes, año, relación y gustos (D-133). */
  | {
      tipo: "cumple/editar";
      id: string;
      nombre: string;
      dia: number;
      mes: number;
      anio?: number | null;
      relacion: Relacion;
      gustos?: string[];
    }
  | { tipo: "cumple/idea"; id: string; texto: string }
  | { tipo: "cumple/quitarIdea"; id: string; texto: string }
  | { tipo: "cumple/estado"; id: string; estado: EstadoRegalo }
  | {
      tipo: "tarea/anadir";
      personaId: string;
      texto: string;
      frecuencia: FrecuenciaTarea;
      idBase?: string;
    }
  | { tipo: "tarea/alternar"; id: string }
  | { tipo: "tarea/borrar"; id: string }
  /** Cambia una tarea de una persona: el texto, cada cuánto y a quién (D-133). */
  | {
      tipo: "tarea/editar";
      id: string;
      texto: string;
      frecuencia: FrecuenciaTarea;
      personaId?: string;
    }
  /** Qué llevar (D-136): días de la semana o un día suelto, y con cuánta antelación prepararlo. */
  | {
      tipo: "mochila/anadir";
      personaId: string;
      texto: string;
      dias: number[];
      fecha: FechaIso | null;
      antes: number;
      /** Solo los días que hay cole (D-144). Por defecto, sí. */
      soloConCole?: boolean;
      idBase?: string;
    }
  | {
      tipo: "mochila/editar";
      id: string;
      personaId: string;
      texto: string;
      dias: number[];
      fecha: FechaIso | null;
      antes: number;
      soloConCole?: boolean;
    }
  | { tipo: "mochila/borrar"; id: string }
  /** Marca (o desmarca) como preparado lo que se lleva el día `para`. */
  | { tipo: "mochila/preparar"; id: string; para: FechaIso }
  /** Apunta (o cambia, con `id`) un medicamento: para quién, cuál, a qué hora y qué días (D-166). */
  | {
      tipo: "medicacion/guardar";
      id?: string;
      personaId: string;
      nombre: string;
      hora: number;
      dias: number[];
      idBase?: string;
    }
  | { tipo: "medicacion/borrar"; id: string }
  /** Apunta (o cambia, con `id`) un papel o vencimiento (D-174). */
  | {
      tipo: "vencimiento/guardar";
      id?: string;
      titulo: string;
      categoria: CategoriaVencimiento;
      personaId: string | null;
      fecha: FechaIso;
      repiteMeses: number | null;
      avisos: number[];
      notas: string;
      idBase?: string;
    }
  /** Lo renueva: pasa a la nueva fecha de vencimiento y guarda la anterior. */
  | { tipo: "vencimiento/renovar"; id: string; fecha: FechaIso }
  /** Da por hecho (o reabre) uno que no se repite. */
  | { tipo: "vencimiento/hecho"; id: string; hecho: boolean }
  | { tipo: "vencimiento/borrar"; id: string }
  /** Apunta algo pendiente sin fecha (D-175). */
  | {
      tipo: "pendiente/anadir";
      texto: string;
      personaId: string | null;
      importante: boolean;
      idBase?: string;
    }
  | {
      tipo: "pendiente/editar";
      id: string;
      texto: string;
      personaId: string | null;
      importante: boolean;
    }
  /** Lo marca como hecho (o lo reabre). */
  | { tipo: "pendiente/hecho"; id: string; hecho: boolean }
  | { tipo: "pendiente/borrar"; id: string }
  /** Quita de la lista los que ya están hechos. */
  | { tipo: "pendiente/limpiar" }
  /** Apunta (o cambia, con `id`) una tarea del hogar (D-218): nace «pendiente». */
  | {
      tipo: "tarea-hogar/guardar";
      id?: string;
      titulo: string;
      categoria: TareaHogar["categoria"];
      urgencia: TareaHogar["urgencia"];
      importancia: TareaHogar["importancia"];
      fecha: FechaIso | null;
      esperaA: string;
      idBase?: string;
    }
  /** Cambia el estado de una tarea del hogar: pendiente, en curso, en espera o hecha. */
  | { tipo: "tarea-hogar/estado"; id: string; estado: EstadoTareaHogar }
  | { tipo: "tarea-hogar/borrar"; id: string }
  /** Quita de la lista las que ya están hechas. */
  | { tipo: "tarea-hogar/limpiar" }
  /** Objetivos a plazos (D-195). */
  | {
      tipo: "objetivo/anadir";
      personaId: string;
      texto: string;
      hasta: FechaIso;
      cada?: number | null;
    }
  /** Apunta (o quita, con null) el siguiente paso de un objetivo (D-198). */
  | { tipo: "objetivo/paso"; id: string; texto: string | null }
  /** Anota que se avanzó hoy: se hizo el paso o, si se repite, se hizo. Limpia el paso. */
  | { tipo: "objetivo/movido"; id: string }
  /** Notas e ideas, y recuerdos (D-199). */
  | {
      tipo: "nota/anadir";
      personaId: string;
      nota: TipoNota;
      texto: string;
      sobre: string | null;
    }
  /** Una idea de la bandeja se convierte en un pendiente (y sale de la bandeja). */
  | { tipo: "nota/a-pendiente"; id: string }
  /** Una idea resuelta (o no) sale de la bandeja sin borrarse; con `false`, vuelve. */
  | { tipo: "nota/archivar"; id: string; archivada: boolean }
  | { tipo: "nota/borrar"; id: string }
  /** Modo familia o completo de una persona (D-206). */
  | { tipo: "persona/modo"; personaId: string; modo: Modo }
  /** Enciende o apaga el laboratorio para toda la casa (D-206). */
  | { tipo: "hogar/laboratorio"; encendido: boolean }
  /** Una fecha que se repite, con aviso el día antes si se quiere (D-211). */
  | {
      tipo: "repetida/anadir";
      titulo: string;
      hora: string | null;
      desde: FechaIso;
      cadaDias: number;
      avisoAntes: string | null;
      idBase?: string;
    }
  /** La próxima vez no toca: se pasa una semana más tarde y desde ahí sigue su ritmo. */
  | { tipo: "repetida/posponer"; id: string }
  | { tipo: "repetida/borrar"; id: string }
  /** Hoy a tu manera (D-196): qué tarjetas se ven y en qué orden, para una persona. */
  | { tipo: "hoy/ajustar"; personaId: string; orden: string[]; ocultas: string[] }
  | { tipo: "hoy/restablecer"; personaId: string }
  /** Pega una lista escrita a mano («Hasta 31 diciembre 2026» y debajo los objetivos). */
  | { tipo: "objetivo/importar"; personaId: string; texto: string }
  | { tipo: "objetivo/hecho"; id: string; hecho: boolean }
  | { tipo: "objetivo/borrar"; id: string }
  /** Marca (o desmarca) como preparado el paraguas y la ropa de lluvia para el día `para` (D-176). */
  | { tipo: "lluvia/preparar"; para: FechaIso }
  /** Suma (1) o quita (-1) un vaso de agua de esa persona ese día (D-182). */
  | { tipo: "cuidado/agua"; personaId: string; fecha: FechaIso; delta: 1 | -1 }
  /** Marca (o desmarca) un hábito sano ese día. */
  | { tipo: "cuidado/habito"; personaId: string; fecha: FechaIso; id: string }
  /** Marca (o desmarca) el ejercicio de ese día. */
  | { tipo: "cuidado/ejercicio"; personaId: string; fecha: FechaIso }
  /** Cambia la meta de agua, los hábitos y el ejercicio de una persona. */
  | {
      tipo: "cuidado/ajustes";
      personaId: string;
      metaAgua: number;
      habitos: string[];
      ejercicio: { nombre: string; dias: number[] } | null;
      avisos: boolean;
      avisoDia?: number | null;
    }
  /** Qué avisos del móvil quiere una persona y a qué horas (D-204). */
  | { tipo: "cuidado/avisos"; personaId: string; avisos: boolean; cfg: AvisosCfg }
  /** «Nos gusta» (1), «no es para nosotros» (-1) o quitar el voto (0) de un plan del barrio (D-171). */
  | { tipo: "barrio/voto"; id: string; rasgos: string[]; voto: 1 | -1 | 0 }
  /** Marca (o desmarca) como tomado ese día. */
  | { tipo: "medicacion/tomada"; id: string; fecha: FechaIso }
  /** Calendario escolar (D-144): ese día no hay cole (y por qué) o sí lo hay, contra lo oficial. */
  | { tipo: "cole/dia"; fecha: FechaIso; hay: boolean; motivo?: string }
  /** Vuelve a lo que dice el calendario oficial para ese día. */
  | { tipo: "cole/oficial"; fecha: FechaIso }
  | { tipo: "menu/anadir"; fecha: FechaIso; platoId: string }
  | { tipo: "menu/quitar"; fecha: FechaIso; platoId?: string }
  | { tipo: "menu/llegoTarde"; fecha: FechaIso }
  | { tipo: "menu/nota"; fecha: FechaIso; texto: string }
  | { tipo: "registro/alternar"; fecha: FechaIso; que: string; personaId: string }
  | {
      tipo: "premio/guardar";
      id?: string;
      nombre: string;
      coste: number;
      emoji: string;
      idBase?: string;
    }
  | { tipo: "premio/borrar"; id: string }
  | { tipo: "premio/ejemplos" }
  | { tipo: "premio/canjear"; premioId: string; personaId: string; idBase?: string }
  | { tipo: "premio/devolver"; canjeId: string }
  | { tipo: "plato/guardar"; id?: string; plato: PlatoEditable }
  | { tipo: "plato/rapido"; nombre: string; grupo: GrupoPlato; idBase?: string }
  | { tipo: "plato/proponer"; id: string; proponer: boolean }
  | { tipo: "plato/borrar"; id: string }
  | { tipo: "ingrediente/crear"; ingrediente: IngredienteNuevo }
  | { tipo: "emergencia/cocinar"; platoId: string }
  | { tipo: "hogar/hoy"; fecha: FechaIso }
  | { tipo: "menu/saltar"; fecha: FechaIso }
  | { tipo: "menu/autocompletar" }
  | { tipo: "valorar"; platoId: string; personaId: string; puntos: number }
  | { tipo: "menu/horizonte"; horizonte: EstadoHogar["horizonte"] }
  | { tipo: "cole/importar"; dias: Record<FechaIso, MenuCole> }
  | { tipo: "hogar/sustituir"; estado: EstadoHogar }
  | { tipo: "cerrarAviso" }
  | { tipo: "aviso/error"; texto: string }
  | { tipo: "reparto/asignarResponsable"; cargaId: string; personaId: string | null }
  | { tipo: "reparto/proponerRotacion" }
  | { tipo: "reparto/estadoTurno"; cargaId: string; fecha: FechaIso; estado: Turno["estado"] };

/**
 * Acciones que crean filas guardadas en tablas. Quien despacha les pone un `idBase` (UUID) y el
 * reductor deriva de él el id de cada fila, de modo que el resultado no depende de ningún
 * contador y repetir la acción da los mismos ids (D-089). Sin `idBase` (tests, datos antiguos)
 * se usa el contador de siempre.
 */
export const ACCIONES_QUE_CREAN = [
  "cumple/anadir",
  "cumple/importar",
  "persona/guardar",
  "plato/rapido",
  "agenda/anadir",
  "agenda/cita",
  "almuerzo/anadir",
  "casa/anadir",
  "casa/plantilla",
  "tarea/anadir",
  "mochila/anadir",
  "medicacion/guardar",
  "vencimiento/guardar",
  "pendiente/anadir",
  "tarea-hogar/guardar",
  "repetida/anadir",
  "premio/guardar",
  "premio/canjear",
] as const;

/** Id del plato que crea `plato/rapido` con ese `idBase`: así se puede usar en la misma jugada. */
export const idDePlatoRapido = (idBase: string): string => idDerivado(idBase, "plato:0");

export function conIdBase<A extends Accion>(accion: A, nuevoId: () => string): A {
  if (!(ACCIONES_QUE_CREAN as readonly string[]).includes(accion.tipo)) return accion;
  if ("idBase" in accion && accion.idBase) return accion;
  return { ...accion, idBase: nuevoId() };
}

/** Id de una fila nueva: derivado del `idBase` de la acción o, sin él, el de contador de siempre. */
function idNuevo(
  idBase: string | undefined,
  prefijo: string,
  clave: string,
  antiguo: string,
): string {
  return idBase ? idDerivado(idBase, `${prefijo}:${clave}`) : antiguo;
}

// --------------------------------------------------------------------------------------------
// Consultas (derivan datos del estado; no lo modifican)
// --------------------------------------------------------------------------------------------

/** Las citas «virtuales» de lo que se repite para los próximos días (D-211): no son copias guardadas. */
export const citasRepetidas = (
  e: EstadoHogar,
  dias = 60,
  opciones: { soloProxima?: boolean; recordatorioHasta?: FechaIso } = {},
) => eventosDeRepetidas(e.repetidas, e.hoy, sumarDias(e.hoy, dias), opciones);

const catalogo = (e: EstadoHogar) => new Map(e.ingredientes.map((i) => [i.id, i]));

/** Dónde se guarda lo que se compra: lo fresco, a la nevera; los congelados, al congelador. */
export function ubicacionDeCompra(ingrediente: Ingrediente): Ubicacion {
  if (ingrediente.seccion === "congelados") return "congelador";
  if (["carne", "pescado", "lacteos", "huevos", "fruta_verdura"].includes(ingrediente.seccion))
    return "nevera";
  return "despensa";
}

/** Lo que falta por comprar según el menú y los mínimos (ya descontado lo que hay y lo comprado). */
function pendientesCalculados(e: EstadoHogar): ArticuloCompra[] {
  return calcularCompra({
    comidas: [...e.comidas, ...almuerzosComoComidas(e)],
    despensa: e.despensa,
    ingredientes: catalogo(e),
    hoy: e.hoy,
  });
}

/** ¿Se ha revisado ya esta cantidad de lo que pide el menú? (D-157) */
const revisado = (e: EstadoHogar, a: ArticuloCompra) =>
  (e.compraRevisada[a.ingredienteId] ?? -1) >= a.cantidad;

/** Lo que falta por comprar (lo revisado y aceptado), con las cantidades cambiadas a mano. */
export function articulosPendientes(e: EstadoHogar): ArticuloCompra[] {
  return pendientesCalculados(e).flatMap((a) => {
    if (!revisado(e, a)) return [];
    const ajuste = e.ajustesCompra[a.ingredienteId];
    if (ajuste === undefined) return [a];
    if (ajuste <= 0) return [];
    return [{ ...a, cantidad: ajuste, calculada: a.cantidad }];
  });
}

/** Lo que se ha quitado de la lista a mano («no hace falta»), por si se quiere volver a poner. */
export function articulosQuitados(e: EstadoHogar): ArticuloCompra[] {
  return pendientesCalculados(e).filter(
    (a) => revisado(e, a) && e.ajustesCompra[a.ingredienteId] === 0,
  );
}

/** Lo que pide el menú y aún no se ha revisado (D-157): se propone, no entra solo en la lista. */
export function articulosPropuestos(e: EstadoHogar): ArticuloCompra[] {
  return pendientesCalculados(e).filter((a) => !revisado(e, a));
}

/** Todo lo que pide ahora el menú, como ya revisado (los estados de antes de D-157). */
export function todoRevisado(e: EstadoHogar): Record<string, number> {
  return Object.fromEntries(pendientesCalculados(e).map((a) => [a.ingredienteId, a.cantidad]));
}

/** Las comidas del mediodía con plato del catálogo, para que sus ingredientes entren en la compra. */
function almuerzosComoComidas(e: EstadoHogar): ComidaPlanificada[] {
  const raciones = e.personas.filter((p) => p.activa).reduce((x, p) => x + p.factorRacion, 0);
  return e.almuerzos.flatMap((a) => {
    const plato = a.platoId ? e.platos.find((p) => p.id === a.platoId) : undefined;
    return plato && a.fecha >= e.hoy
      ? [{ etiqueta: `Comida del ${nombreDia(a.fecha)}`, fecha: a.fecha, plato, raciones }]
      : [];
  });
}

export function repartoDeLaSemana(e: EstadoHogar): Reparto {
  return calcularReparto({
    personas: e.personas,
    cargas: e.cargas,
    turnos: e.turnos,
    semana: semanaDe(e.hoy),
  });
}

/** Cenas que se planifican: desde hoy hasta el domingo (o 15 días). Entre semana, 30 min; el fin de semana, 60. */
/** Condiciones de una cena concreta: tiempo disponible y lo que comieron las niñas en el cole. */
export function diaMenuDe(e: EstadoHogar, fecha: FechaIso): DiaMenu {
  const laborable = diaSemanaIso(fecha) <= 5;
  return {
    fecha,
    minutosMax: e.llegoTarde.includes(fecha) ? 15 : laborable ? 30 : 60,
    cole: mediodiaPorDia(e)[fecha] ?? null,
  };
}

/**
 * Lo que se comió al mediodía cada día (D-128): el menú del cole y, donde se haya apuntado una
 * comida de casa con un plato del catálogo (fines de semana, fiestas…), esa: lo apuntado a mano
 * manda sobre el cole ese día. Es lo que usan el recomendador, el equilibrio semanal y la nota de
 * compatibilidad. La pantalla del cole sigue usando solo el menú real.
 */
export function mediodiaPorDia(e: EstadoHogar): Record<FechaIso, MenuCole> {
  const deCasa = new Map<FechaIso, Array<{ grupo: GrupoPlato; nombre: string }>>();
  for (const a of e.almuerzos) {
    const plato = a.platoId ? e.platos.find((p) => p.id === a.platoId) : undefined;
    if (plato) deCasa.set(a.fecha, [...(deCasa.get(a.fecha) ?? []), plato]);
  }
  const salida: Record<FechaIso, MenuCole> = { ...e.colegio };
  for (const [fecha, platos] of deCasa) {
    const menu = menuDeComidaEnCasa(platos);
    if (menu) salida[fecha] = menu;
  }
  return salida;
}

/** Si la cita no tiene hora pero el título acaba en una («cena 21:30»), la pasa a su sitio (D-134). */
function conHoraDelTitulo(
  titulo: string,
  hora: string | null,
): { titulo: string; hora: string | null } {
  if (hora !== null) return { titulo, hora };
  return separarHoraDelTitulo(titulo);
}

/** ¿Es una fecha `AAAA-MM-DD` que existe de verdad (no el 31 de abril)? */
const fechaIsoValida = (f: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(f) && new Date(`${f}T00:00:00Z`).toISOString().slice(0, 10) === f;

/** ¿Se puede planificar esa fecha? Desde hoy y hasta 60 días por delante. */
export const fechaPlanificable = (e: EstadoHogar, fecha: FechaIso): boolean =>
  fecha >= e.hoy && fecha <= sumarDias(e.hoy, 60);

/** ¿Se puede apuntar la comida del mediodía de esa fecha? Lo de los últimos 14 días y hasta 60 por delante. */
export const fechaApuntable = (e: EstadoHogar, fecha: FechaIso): boolean =>
  fecha >= sumarDias(e.hoy, -DIAS_ATRAS_COMIDA) && fecha <= sumarDias(e.hoy, 60);

/** Platos elegidos para una cena (puede haber varios si son pequeños). */
export const comidasDe = (e: EstadoHogar, fecha: FechaIso): ComidaPlanificada[] =>
  e.comidas.filter((c) => c.fecha === fecha);

/**
 * TODO el catálogo ordenado para una fecha: primero lo que encaja con el cole y con los días
 * vecinos (lo ya comido y lo ya planificado), después lo que no, con el motivo. Con `anadir`, se
 * buscan complementos para lo ya elegido.
 */
export function catalogoOrdenado(e: EstadoHogar, fecha: FechaIso, anadir = false) {
  if (!fechaPlanificable(e, fecha)) return [];
  const ya = comidasDe(e, fecha);
  const dia = diaMenuDe(e, fecha);
  if (anadir) {
    const usados = ya.reduce((suma, c) => suma + ((c.plato as PlatoMenu).minutosActivos ?? 0), 0);
    dia.minutosMax = Math.max(5, dia.minutosMax - usados);
  }
  return ordenarCatalogo({
    hoy: e.hoy,
    dias: [dia],
    catalogo: e.platos.filter((p) => !p.noProponer),
    despensa: e.despensa,
    excluirIngredientes: e.excluirIngredientes,
    colegio: mediodiaPorDia(e),
    elegidos: elegidosPrincipales(e, fecha),
    ...(anadir ? { complemento: true, excluirPlatos: ya.map((c) => c.plato.id) } : {}),
  });
}

/** Cumpleaños a menos de un mes con su urgencia (pensar, comprar, esta semana, hoy). */
export const cumplesProximos = (e: EstadoHogar, dias = 30) =>
  avisosDeCumples(e.cumples, e.hoy, dias);

/** Máximo de platos en una misma cena. */
export const MAX_PLATOS_POR_CENA = 3;

/** El plato que manda en la cena (el primero que no es pequeño): el motor se fija en él. */
const principal = (cs: readonly ComidaPlanificada[]): ComidaPlanificada | undefined =>
  cs.find((c) => !(c.plato as { ligero?: boolean }).ligero) ?? cs[0];

/** Fecha → plato principal de esa cena, sin contar `excepto`. */
function elegidosPrincipales(e: EstadoHogar, excepto?: FechaIso): Record<FechaIso, string> {
  const salida: Record<FechaIso, string> = {};
  for (const f of new Set(e.comidas.map((c) => c.fecha))) {
    if (f === excepto) continue;
    const p = principal(comidasDe(e, f));
    if (p) salida[f] = p.plato.id;
  }
  return salida;
}

/**
 * Opciones para una fecha cualquiera. Por defecto la elegida no cuenta (se ven alternativas); con
 * `anadir` se buscan complementos para lo ya elegido: platos pequeños que caben en el tiempo que
 * queda y que no se repiten.
 */
export function opcionesParaFecha(e: EstadoHogar, fecha: FechaIso, anadir = false) {
  if (!fechaPlanificable(e, fecha)) return [];
  const elegidos = elegidosPrincipales(e, fecha);
  const ya = comidasDe(e, fecha);
  const dia = diaMenuDe(e, fecha);
  if (anadir) {
    const usados = ya.reduce((suma, c) => suma + ((c.plato as PlatoMenu).minutosActivos ?? 0), 0);
    dia.minutosMax = Math.max(5, dia.minutosMax - usados);
  }
  return (
    proponerMenu({
      hoy: e.hoy,
      dias: [dia],
      ...(anadir ? { complemento: true, excluirPlatos: ya.map((c) => c.plato.id) } : {}),
      catalogo: e.platos.filter((p) => !p.noProponer),
      despensa: e.despensa,
      excluirIngredientes: e.excluirIngredientes,
      colegio: mediodiaPorDia(e),
      elegidos,
    }).dias[0]?.opciones ?? []
  );
}

export function diasDelMenu(e: EstadoHogar): DiaMenu[] {
  // Sábado o domingo: la «semana» que interesa es la siguiente, no los dos días que quedan.
  const iso = diaSemanaIso(e.hoy);
  const desde = e.horizonte === "semana" && iso >= 6 ? sumarDias(e.hoy, 8 - iso) : e.hoy;
  const hasta =
    e.horizonte === "mes"
      ? sumarDias(e.hoy, 29)
      : e.horizonte === "quincena"
        ? sumarDias(e.hoy, 14)
        : semanaDe(desde).hasta;
  const dias: DiaMenu[] = [];
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) {
    dias.push(diaMenuDe(e, f));
  }
  return dias;
}

/** Opciones de cada día. Las cenas ya elegidas se respetan; para ver alternativas de un día elegido, pásalo en `liberar`. */
export function menuDeLaSemana(e: EstadoHogar, liberar?: FechaIso): MenuPropuesto {
  const dias = diasDelMenu(e);
  const fechas = new Set(dias.map((d) => d.fecha));
  const elegidos: Record<FechaIso, string> = {};
  for (const [f, id] of Object.entries(elegidosPrincipales(e, liberar))) {
    if (fechas.has(f)) elegidos[f] = id;
  }
  return proponerMenu({
    hoy: e.hoy,
    dias,
    catalogo: e.platos.filter((p) => !p.noProponer),
    despensa: e.despensa,
    excluirIngredientes: e.excluirIngredientes,
    colegio: mediodiaPorDia(e),
    elegidos,
  });
}

/** Grupos de las cenas ya elegidas de cada día, sin contar la de `fecha` (para el equilibrio semanal). */
function cenasPorGrupoSin(e: EstadoHogar, fecha: FechaIso): Record<FechaIso, GrupoPlato[]> {
  const cenas: Record<FechaIso, GrupoPlato[]> = {};
  for (const c of e.comidas) {
    const grupo = e.platos.find((p) => p.id === c.plato.id)?.grupo;
    if (c.fecha !== fecha && grupo) (cenas[c.fecha] ??= []).push(grupo);
  }
  return cenas;
}

/** Compatibilidad de 1 a 5 de esa opción con el menú del cole de ese día (D-125), o `null` si no hay cole. */
export function compatibilidadDe(
  e: EstadoHogar,
  fecha: FechaIso,
  opcion: Opcion,
): Compatibilidad | null {
  return compatibilidadConCole({
    grupo: opcion.plato.grupo,
    cole: diaMenuDe(e, fecha).cole,
    semana: contarSemana(fecha, mediodiaPorDia(e), cenasPorGrupoSin(e, fecha)),
  });
}

/** Por qué se recomienda esa opción para ese día: cole, equilibrio de la semana, tiempo, caducidad, gusto. */
export function explicacionDe(e: EstadoHogar, fecha: FechaIso, opcion: Opcion): ExplicacionOpcion {
  const cenas = cenasPorGrupoSin(e, fecha);
  const nombres = new Map(e.ingredientes.map((i) => [i.id, i.nombre]));
  const usa = new Set(
    opcion.plato.ingredientes.filter((i) => !i.opcional).map((i) => i.ingredienteId),
  );
  const caducan = proximosACaducar(e.despensa, e.hoy, 3)
    .filter((i) => usa.has(i.ingredienteId) && i.caducaEn)
    .map((i) => ({
      nombre: nombres.get(i.ingredienteId) ?? i.ingredienteId,
      caducaEn: i.caducaEn as FechaIso,
    }));
  return explicarOpcion({
    plato: opcion.plato,
    motivos: opcion.motivos,
    dia: diaMenuDe(e, fecha),
    hoy: e.hoy,
    semana: contarSemana(fecha, mediodiaPorDia(e), cenas),
    caducan,
    faltan: faltanComponentes(
      opcion.plato.ingredientes
        .filter((i) => !i.opcional)
        .flatMap((i) => {
          const ing = e.ingredientes.find((x) => x.id === i.ingredienteId);
          return ing ? [ing] : [];
        }),
    ),
  });
}

/** Raciones de adulto equivalentes de quienes cenan en casa. */
export const racionesDelHogar = (e: EstadoHogar): number =>
  e.personas.filter((p) => p.activa).reduce((suma, p) => suma + p.factorRacion, 0);

/** Qué cenar hoy con lo que hay en casa, rápido (D-033). */
export function cenaDeEmergenciaHoy(e: EstadoHogar): OpcionEmergencia[] {
  return cenaDeEmergencia({
    catalogo: e.platos.filter((p) => !p.noProponer),
    despensa: e.despensa,
    hoy: e.hoy,
    raciones: racionesDelHogar(e),
    excluirIngredientes: e.excluirIngredientes,
    cole: mediodiaPorDia(e)[e.hoy] ?? null,
  });
}

const NOMBRE_MES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];
export const nombreMes = (fecha: FechaIso): string =>
  NOMBRE_MES[Number(fecha.slice(5, 7)) - 1] ?? "";

/** Primer día desde `fecha` (incluida) con menú del cole, hasta 10 días por delante. */
export function proximoDiaConCole(e: EstadoHogar, fecha: FechaIso): FechaIso | null {
  for (let i = 0; i <= 10; i++) {
    const f = sumarDias(fecha, i);
    if (e.colegio[f]) return f;
  }
  return null;
}

const NOMBRE_DIA = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
export const nombreDia = (fecha: FechaIso): string => NOMBRE_DIA[diaSemanaIso(fecha) - 1] ?? "";

// --------------------------------------------------------------------------------------------
// Reductor
// --------------------------------------------------------------------------------------------

/** La clave de la puntuación de una cita (D-152): su día y su título, sin mayúsculas ni tildes. */
export const NO_FUI = -1;

export const clavePuntuacion = (a: { fecha: FechaIso; titulo: string }) =>
  `${a.fecha}|${claveArticulo(a.titulo)}`;

/** Solo puntuaciones de 1 a 5 (o -1, «no fui») con una clave razonable; lo demás se descarta. */
function puntuacionesValidas(v: unknown): Record<string, number> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return {};
  return Object.fromEntries(
    Object.entries(v as Record<string, unknown>).filter(
      ([k, n]) =>
        k.length <= 140 &&
        /^\d{4}-\d{2}-\d{2}\|/.test(k) &&
        Number.isInteger(n) &&
        ((n as number) === NO_FUI || ((n as number) >= 1 && (n as number) <= 5)),
    ),
  ) as Record<string, number>;
}

/** Completa lo que un estado guardado por una versión anterior no trae (agenda, casa y almuerzos, D-075, D-078 y D-079). */
/**
 * Un estado de antes de D-157 no sabe qué se ha revisado: lo que ya estaba en su lista se da por
 * revisado, para que nadie vea su lista vacía de golpe. Lo que pida el menú a partir de ahí, se propone.
 */
export const normalizar = (e: EstadoHogar): EstadoHogar => {
  const n = normalizarCampos(e);
  return typeof n.compraRevisada === "object" &&
    n.compraRevisada !== null &&
    !Array.isArray(n.compraRevisada)
    ? n
    : { ...n, compraRevisada: todoRevisado(n) };
};

const normalizarCampos = (e: EstadoHogar): EstadoHogar =>
  Array.isArray(e.agenda) &&
  Array.isArray(e.casa) &&
  Array.isArray(e.almuerzos) &&
  typeof e.notasMenu === "object" &&
  e.notasMenu !== null &&
  Array.isArray(e.registro) &&
  Array.isArray(e.premios) &&
  Array.isArray(e.canjes) &&
  Array.isArray(e.mochila) &&
  e.mochila.every((c) => typeof c.soloConCole === "boolean") &&
  Array.isArray(e.medicacion) &&
  Array.isArray(e.gustosBarrio) &&
  Array.isArray(e.vencimientos) &&
  Array.isArray(e.pendientes) &&
  Array.isArray(e.tareasHogar) &&
  Array.isArray(e.objetivos) &&
  e.objetivos.every((o) => typeof o.creadoEn === "string" && o.cada !== undefined) &&
  Array.isArray(e.ajustesHoy) &&
  Array.isArray(e.repetidas) &&
  typeof e.modos === "object" &&
  e.modos !== null &&
  typeof e.laboratorio === "boolean" &&
  Array.isArray(e.notas) &&
  Array.isArray(e.lluviaPreparada) &&
  Array.isArray(e.cuidado) &&
  Array.isArray(e.diasCole) &&
  typeof e.puntuacionesCitas === "object" &&
  e.puntuacionesCitas !== null &&
  typeof e.ajustesCompra === "object" &&
  e.ajustesCompra !== null
    ? e
    : {
        ...e,
        ajustesCompra:
          typeof e.ajustesCompra === "object" && e.ajustesCompra !== null ? e.ajustesCompra : {},
        notasMenu: typeof e.notasMenu === "object" && e.notasMenu !== null ? e.notasMenu : {},
        registro: Array.isArray(e.registro) ? e.registro : [],
        premios: Array.isArray(e.premios) ? e.premios : [],
        canjes: Array.isArray(e.canjes) ? e.canjes : [],
        // Lo de antes de D-144 era todo del cole (la carpeta de piano, los patines).
        mochila: Array.isArray(e.mochila)
          ? e.mochila.map((c) =>
              typeof c.soloConCole === "boolean" ? c : { ...c, soloConCole: true },
            )
          : [],
        medicacion: Array.isArray(e.medicacion) ? e.medicacion : [],
        gustosBarrio: Array.isArray(e.gustosBarrio) ? e.gustosBarrio : [],
        vencimientos: Array.isArray(e.vencimientos) ? e.vencimientos : [],
        pendientes: Array.isArray(e.pendientes) ? e.pendientes : [],
        // Las tareas del hogar llegan con D-218: lo guardado antes no las trae.
        tareasHogar: Array.isArray(e.tareasHogar) ? e.tareasHogar : [],
        // Los objetivos de antes de D-198 no llevaban fecha de alta, paso ni repetición.
        objetivos: Array.isArray(e.objetivos)
          ? e.objetivos.map((o) => ({
              ...o,
              creadoEn: typeof o.creadoEn === "string" ? o.creadoEn : e.hoy,
              siguiente: o.siguiente ?? null,
              movidoEn: o.movidoEn ?? null,
              cada: o.cada ?? null,
            }))
          : [],
        ajustesHoy: Array.isArray(e.ajustesHoy) ? e.ajustesHoy : [],
        repetidas: Array.isArray(e.repetidas) ? e.repetidas : [],
        modos:
          typeof e.modos === "object" && e.modos !== null
            ? Object.fromEntries(Object.entries(e.modos).filter(([, m]) => esModo(m)))
            : {},
        // Antes de D-206 todo estaba encendido; al llegar, el laboratorio se apaga.
        laboratorio: typeof e.laboratorio === "boolean" ? e.laboratorio : false,
        notas: Array.isArray(e.notas) ? e.notas : [],
        lluviaPreparada: Array.isArray(e.lluviaPreparada) ? e.lluviaPreparada : [],
        cuidado: Array.isArray(e.cuidado) ? e.cuidado : [],
        diasCole: Array.isArray(e.diasCole) ? e.diasCole : [],
        puntuacionesCitas: puntuacionesValidas(e.puntuacionesCitas),
        agenda: Array.isArray(e.agenda) ? e.agenda : [],
        casa: Array.isArray(e.casa) ? e.casa : [],
        almuerzos: Array.isArray(e.almuerzos) ? e.almuerzos : [],
      };

const ok = (e: EstadoHogar, texto: string, operacionId?: string): Aviso => ({
  id: e.siguienteId,
  tipo: "ok",
  texto,
  ...(operacionId ? { operacionId } : {}),
});
const error = (e: EstadoHogar, texto: string): Aviso => ({
  id: e.siguienteId,
  tipo: "error",
  texto,
});

/** Aplica movimientos y registra la operación. Si no se puede, devuelve el estado con un aviso de error. */
function operar(
  e: EstadoHogar,
  tipo: Operacion["tipo"],
  descripcion: string,
  movimientos: readonly Movimiento[],
  mensajeOk: string,
  extra?: (operacionId: string) => Partial<EstadoHogar>,
): EstadoHogar {
  try {
    const { despensa, aplicados } = aplicarMovimientos(e.despensa, movimientos, e.hoy);
    const operacionId = `op-${e.siguienteId}`;
    const siguiente: EstadoHogar = {
      ...e,
      despensa,
      operaciones: [
        ...e.operaciones,
        { id: operacionId, tipo, descripcion, aplicados, deshecha: false },
      ],
      siguienteId: e.siguienteId + 1,
      ...extra?.(operacionId),
    };
    return { ...siguiente, aviso: ok({ ...siguiente }, mensajeOk, operacionId) };
  } catch (err) {
    const texto =
      err instanceof StockInsuficienteError
        ? "No hay stock suficiente para hacerlo."
        : err instanceof StockCaducadoError
          ? "Hay stock caducado en esa ubicación: tíralo antes de añadir más."
          : "No se ha podido completar la operación.";
    return { ...e, siguienteId: e.siguienteId + 1, aviso: error(e, texto) };
  }
}

/** Guarda lo de una persona en `cuidado` (la añade si aún no estaba). */
function conCuidado(e: EstadoHogar, c: Cuidado): EstadoHogar {
  return e.cuidado.some((x) => x.personaId === c.personaId)
    ? { ...e, cuidado: e.cuidado.map((x) => (x.personaId === c.personaId ? c : x)) }
    : { ...e, cuidado: [...e.cuidado, c] };
}

export function reducir(e: EstadoHogar, accion: Accion): EstadoHogar {
  switch (accion.tipo) {
    case "comprar": {
      const articulo = articulosPendientes(e).find((a) => a.ingredienteId === accion.ingredienteId);
      const ingrediente = catalogo(e).get(accion.ingredienteId);
      if (!articulo || !ingrediente) return e;
      const ubicacion = ubicacionDeCompra(ingrediente);
      const movimientos: Movimiento[] = [
        // Si había stock caducado en esa fila, se tira antes de meter el nuevo (el dominio lo exige).
        ...descartarCaducados(
          e.despensa.filter((i) => i.ingredienteId === ingrediente.id && i.ubicacion === ubicacion),
          e.hoy,
        ),
        { ingredienteId: ingrediente.id, ubicacion, delta: articulo.cantidad },
      ];
      return operar(
        e,
        "compra",
        `Compra: ${ingrediente.nombre}`,
        movimientos,
        `Comprado: ${ingrediente.nombre}.`,
        (operacionId) => ({
          compras: [
            ...e.compras,
            {
              id: `c-${e.siguienteId}`,
              ingredienteId: ingrediente.id,
              nombre: ingrediente.nombre,
              cantidad: articulo.cantidad,
              unidad: ingrediente.unidad,
              operacionId,
            },
          ],
          ajustesCompra: sinClave(e.ajustesCompra, ingrediente.id),
          // Comprado: si el menú vuelve a pedirlo, se propondrá otra vez (D-157).
          compraRevisada: sinClave(e.compraRevisada, ingrediente.id),
        }),
      );
    }

    case "compra/revisar": {
      const propuestos = new Map(articulosPropuestos(e).map((a) => [a.ingredienteId, a]));
      let compraRevisada = e.compraRevisada;
      let ajustesCompra = e.ajustesCompra;
      let anadidos = 0;
      for (const id of new Set(accion.anadir)) {
        const a = propuestos.get(id);
        if (!a) continue;
        compraRevisada = { ...compraRevisada, [id]: a.cantidad };
        ajustesCompra = sinClave(ajustesCompra, id);
        anadidos += 1;
      }
      for (const id of new Set(accion.descartar)) {
        const a = propuestos.get(id);
        if (!a || accion.anadir.includes(id)) continue;
        compraRevisada = { ...compraRevisada, [id]: a.cantidad };
        ajustesCompra = { ...ajustesCompra, [id]: 0 };
      }
      if (compraRevisada === e.compraRevisada) return e;
      return {
        ...e,
        compraRevisada,
        ajustesCompra,
        siguienteId: e.siguienteId + 1,
        aviso: ok(
          e,
          anadidos === 0
            ? "Nada añadido: lo descartado está en «No hace falta»."
            : `Añadido a la lista: ${anadidos} ${anadidos === 1 ? "cosa" : "cosas"}.`,
        ),
      };
    }

    case "compra/cantidad": {
      const bruto = pendientesCalculados(e).find((a) => a.ingredienteId === accion.ingredienteId);
      if (!bruto || !Number.isFinite(accion.cantidad) || accion.cantidad < 0) return e;
      const cantidad = Math.min(redondear(accion.cantidad, 2), 100000);
      return {
        ...e,
        ajustesCompra:
          cantidad === bruto.cantidad
            ? sinClave(e.ajustesCompra, accion.ingredienteId)
            : { ...e.ajustesCompra, [accion.ingredienteId]: cantidad },
        // Cambiar la cantidad (o quitarlo) es haberlo revisado.
        compraRevisada: {
          ...e.compraRevisada,
          [accion.ingredienteId]: Math.max(
            e.compraRevisada[accion.ingredienteId] ?? 0,
            bruto.cantidad,
          ),
        },
      };
    }

    case "compra/restablecer": {
      // Volver a poner algo quitado lo da por revisado con la cantidad de ahora.
      const bruto = pendientesCalculados(e).find((a) => a.ingredienteId === accion.ingredienteId);
      return {
        ...e,
        ajustesCompra: sinClave(e.ajustesCompra, accion.ingredienteId),
        compraRevisada: bruto
          ? { ...e.compraRevisada, [accion.ingredienteId]: bruto.cantidad }
          : e.compraRevisada,
      };
    }

    case "manual/importar": {
      // Artículos propuestos (p. ej. por la IA) y ya revisados por la persona: se validan igual.
      const yaEstan = new Set(
        e.manuales.filter((m) => !m.comprado).map((m) => claveArticulo(m.nombre)),
      );
      const nuevos: Array<{ nombre: string; cantidad: string; categoria: Categoria }> = [];
      for (const a of accion.articulos) {
        const nombre = a.nombre.replace(/\s+/g, " ").trim();
        const k = claveArticulo(nombre);
        if (nombre === "" || nombre.length > MAX_LARGO_ARTICULO || yaEstan.has(k)) continue;
        yaEstan.add(k);
        nuevos.push({
          nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1),
          cantidad: a.cantidad.replace(/\s+/g, " ").trim().slice(0, MAX_LARGO_CANTIDAD),
          categoria: CATEGORIAS.includes(a.categoria) ? a.categoria : clasificarArticulo(nombre),
        });
        if (nuevos.length >= 40) break;
      }
      if (nuevos.length === 0) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: ok(e, "Ya estaba todo en la lista."),
        };
      }
      return {
        ...e,
        manuales: [
          ...e.manuales,
          ...nuevos.map((n, i) => ({
            id: `m-${e.siguienteId}-${i}`,
            nombre: n.nombre,
            comprado: false,
            categoria: n.categoria,
            ...(n.cantidad ? { cantidad: n.cantidad } : {}),
          })),
        ],
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `Añadidos ${nuevos.length}: ${nuevos.map((n) => n.nombre).join(", ")}.`),
      };
    }

    case "manual/editar": {
      const actual = e.manuales.find((m) => m.id === accion.id);
      if (!actual) return e;
      const nombre =
        accion.nombre === undefined ? actual.nombre : accion.nombre.replace(/\s+/g, " ").trim();
      if (nombre === "" || nombre.length > MAX_LARGO_ARTICULO) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, `Escribe un nombre (hasta ${MAX_LARGO_ARTICULO} caracteres).`),
        };
      }
      const cantidad =
        accion.cantidad === undefined
          ? actual.cantidad
          : accion.cantidad.replace(/\s+/g, " ").trim().slice(0, MAX_LARGO_CANTIDAD);
      const { cantidad: _c, ...sinCantidad } = actual;
      void _c;
      return {
        ...e,
        manuales: e.manuales.map((m) =>
          m.id === actual.id
            ? {
                ...sinCantidad,
                nombre,
                categoria: nombre === actual.nombre ? actual.categoria : clasificarArticulo(nombre),
                ...(cantidad ? { cantidad } : {}),
              }
            : m,
        ),
      };
    }

    case "manual/anadir": {
      // Acepta varios artículos a la vez («leche, huevos y pan»): así sirve también para dictar.
      const nombres = partirDictado(accion.nombre);
      if (nombres.length === 0 || nombres.some((n) => n.length > MAX_LARGO_ARTICULO)) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, `Escribe un nombre (hasta ${MAX_LARGO_ARTICULO} caracteres).`),
        };
      }
      const yaEstan = new Set(
        e.manuales.filter((m) => !m.comprado).map((m) => claveArticulo(m.nombre)),
      );
      const separados = nombres.map(separarCantidad);
      const nuevos = separados.filter((n) => !yaEstan.has(claveArticulo(n.nombre)));
      if (nuevos.length === 0) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: ok(
            e,
            nombres.length === 1
              ? `${nombres[0]} ya estaba en la lista.`
              : "Ya estaba todo en la lista.",
          ),
        };
      }
      return {
        ...e,
        manuales: [
          ...e.manuales,
          ...nuevos.map(({ nombre, cantidad }, i) => ({
            id: `m-${e.siguienteId}-${i}`,
            nombre,
            comprado: false,
            categoria: clasificarArticulo(nombre),
            ...(cantidad ? { cantidad } : {}),
          })),
        ],
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `Añadido: ${nuevos.map((n) => n.nombre).join(", ")}.`),
      };
    }
    case "manual/alternar":
      return {
        ...e,
        manuales: e.manuales.map((m) => (m.id === accion.id ? { ...m, comprado: !m.comprado } : m)),
      };
    case "manual/borrar":
      return { ...e, manuales: e.manuales.filter((m) => m.id !== accion.id) };

    case "cocinar": {
      const plato = e.platos.find((p) => p.id === accion.platoId);
      if (!plato || !(accion.raciones > 0)) return e;
      const plan = planificarCocinado({
        plato,
        raciones: accion.raciones,
        despensa: e.despensa,
        hoy: e.hoy,
      });
      if (plan.movimientos.length === 0) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, "No hay nada en la despensa para cocinar este plato."),
        };
      }
      const nombres = new Map(e.ingredientes.map((i) => [i.id, i.nombre]));
      const falta = plan.faltantes.map((f) => nombres.get(f.ingredienteId) ?? f.ingredienteId);
      const texto =
        falta.length === 0
          ? `Cocinado: ${plato.nombre}. Descontado de la despensa.`
          : `Cocinado: ${plato.nombre}. Faltaba: ${falta.join(", ")}.`;
      return operar(e, "cocinar", `Cocinar: ${plato.nombre}`, plan.movimientos, texto);
    }

    case "ajustar": {
      const nombre = catalogo(e).get(accion.ingredienteId)?.nombre ?? "ingrediente";
      const movimientos: Movimiento[] = [
        ...(accion.delta > 0
          ? descartarCaducados(
              e.despensa.filter(
                (i) => i.ingredienteId === accion.ingredienteId && i.ubicacion === accion.ubicacion,
              ),
              e.hoy,
            )
          : []),
        { ingredienteId: accion.ingredienteId, ubicacion: accion.ubicacion, delta: accion.delta },
      ];
      return operar(e, "ajuste", `Ajuste: ${nombre}`, movimientos, `Ajustado: ${nombre}.`);
    }

    case "tirarCaducado": {
      const nombre = catalogo(e).get(accion.ingredienteId)?.nombre ?? "ingrediente";
      const movimientos = descartarCaducados(
        e.despensa.filter(
          (i) => i.ingredienteId === accion.ingredienteId && i.ubicacion === accion.ubicacion,
        ),
        e.hoy,
      );
      if (movimientos.length === 0) return e;
      return operar(
        e,
        "ajuste",
        `Tirar caducado: ${nombre}`,
        movimientos,
        `Tirado lo caducado: ${nombre}.`,
      );
    }

    case "deshacer": {
      const operacion = e.operaciones.find((o) => o.id === accion.operacionId);
      if (!operacion || operacion.deshecha) return e;
      try {
        const { despensa } = aplicarMovimientos(
          e.despensa,
          invertirMovimientos(operacion.aplicados),
          e.hoy,
        );
        return {
          ...e,
          despensa,
          operaciones: e.operaciones.map((o) =>
            o.id === operacion.id ? { ...o, deshecha: true } : o,
          ),
          compras: e.compras.filter((c) => c.operacionId !== operacion.id),
          // Deshacer una compra la devuelve a la lista, no a las propuestas (D-157).
          compraRevisada: {
            ...e.compraRevisada,
            ...Object.fromEntries(
              e.compras
                .filter((c) => c.operacionId === operacion.id)
                .map((c) => [c.ingredienteId, c.cantidad]),
            ),
          },
          siguienteId: e.siguienteId + 1,
          aviso: ok(e, "Deshecho."),
        };
      } catch {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, "No se puede deshacer: parte del stock ya se ha consumido."),
        };
      }
    }

    case "menu/elegir": {
      const plato = e.platos.find((p) => p.id === accion.platoId);
      if (!plato || !fechaPlanificable(e, accion.fecha)) return e;
      const raciones = e.personas
        .filter((p) => p.activa)
        .reduce((suma, p) => suma + p.factorRacion, 0);
      const comida: ComidaPlanificada = {
        etiqueta: `Cena del ${nombreDia(accion.fecha)}`,
        fecha: accion.fecha,
        plato,
        raciones,
      };
      return {
        ...e,
        comidas: [...e.comidas.filter((c) => c.fecha !== accion.fecha), comida].sort((a, b) =>
          a.fecha.localeCompare(b.fecha),
        ),
        siguienteId: e.siguienteId + 1,
        aviso: ok(
          e,
          `Elegido para el ${nombreDia(accion.fecha)}: ${plato.nombre}. Mira en la compra lo que pide.`,
        ),
      };
    }

    case "cumple/anadir": {
      const nombre = accion.nombre.trim();
      const maxDia = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][accion.mes - 1];
      if (
        nombre === "" ||
        nombre.length > 60 ||
        !maxDia ||
        !Number.isInteger(accion.dia) ||
        accion.dia < 1 ||
        accion.dia > maxDia
      ) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, "Revisa el nombre y la fecha."),
        };
      }
      if (
        e.cumples.some(
          (c) =>
            claveArticulo(c.nombre) === claveArticulo(nombre) &&
            c.dia === accion.dia &&
            c.mes === accion.mes,
        )
      ) {
        return { ...e, siguienteId: e.siguienteId + 1, aviso: ok(e, `${nombre} ya estaba.`) };
      }
      const persona =
        accion.personaId ??
        e.personas.find((p) => claveArticulo(p.nombre) === claveArticulo(nombre))?.id ??
        null;
      return {
        ...e,
        cumples: [
          ...e.cumples,
          {
            id: idNuevo(accion.idBase, "cumple", "0", `c-${e.siguienteId}`),
            nombre,
            dia: accion.dia,
            mes: accion.mes,
            anio: accion.anio ?? null,
            relacion: accion.relacion,
            personaId: persona,
            gustos: (accion.gustos ?? [])
              .map((g) => g.trim())
              .filter(Boolean)
              .slice(0, 10),
            ideas: [],
            estado: "sin-pensar",
            anioEstado: null,
          },
        ],
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `Cumpleaños de ${nombre} guardado.`),
      };
    }

    case "persona/guardar": {
      const nombre = accion.nombre.replace(/\s+/g, " ").trim();
      const factor = Math.round(accion.factorRacion * 100) / 100;
      if (
        nombre === "" ||
        nombre.length > MAX_LARGO_NOMBRE_PERSONA ||
        !(factor > 0 && factor <= 2) ||
        (accion.personaTipo !== "adulto" && accion.personaTipo !== "nino")
      ) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(
            e,
            `Escribe un nombre (hasta ${MAX_LARGO_NOMBRE_PERSONA} letras) y una ración entre 0,1 y 2.`,
          ),
        };
      }
      const repetida = e.personas.some(
        (p) => p.id !== accion.id && claveArticulo(p.nombre) === claveArticulo(nombre),
      );
      if (repetida) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, `Ya hay alguien que se llama ${nombre}.`),
        };
      }
      if (accion.id) {
        if (!e.personas.some((p) => p.id === accion.id)) return e;
        return {
          ...e,
          personas: e.personas.map((p) =>
            p.id === accion.id
              ? { ...p, nombre, tipo: accion.personaTipo, factorRacion: factor }
              : p,
          ),
          aviso: ok(e, `${nombre} guardado.`),
        };
      }
      return {
        ...e,
        personas: [
          ...e.personas,
          {
            id: idNuevo(accion.idBase, "persona", "0", `p-${e.siguienteId}`),
            nombre,
            tipo: accion.personaTipo,
            factorRacion: factor,
            activa: true,
          },
        ],
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `${nombre} añadido a la familia.`),
      };
    }

    case "persona/activar": {
      const persona = e.personas.find((p) => p.id === accion.id);
      if (!persona || persona.activa === accion.activa) return e;
      // Siempre debe quedar alguien que coma en casa.
      if (!accion.activa && e.personas.filter((p) => p.activa).length <= 1) {
        return { ...e, aviso: error(e, "Tiene que quedar al menos una persona en casa.") };
      }
      return {
        ...e,
        personas: e.personas.map((p) => (p.id === accion.id ? { ...p, activa: accion.activa } : p)),
        aviso: ok(
          e,
          accion.activa ? `${persona.nombre} vuelve a contar.` : `${persona.nombre} ya no cuenta.`,
        ),
      };
    }

    case "cumple/importar": {
      const { validos, erroneos } = parsearCumples(accion.texto);
      let actual = e;
      validos.forEach((v, i) => {
        actual = reducir(actual, {
          tipo: "cumple/anadir",
          relacion: accion.relacion,
          ...v,
          ...(accion.idBase ? { idBase: idDerivado(accion.idBase, `importar:${i}`) } : {}),
        });
      });
      const nuevos = actual.cumples.length - e.cumples.length;
      const texto =
        erroneos.length > 0
          ? `Guardados ${nuevos}. No he entendido: ${erroneos.join("; ")}.`
          : `Guardados ${nuevos} cumpleaños.`;
      return {
        ...actual,
        siguienteId: actual.siguienteId + 1,
        aviso: nuevos === 0 && erroneos.length > 0 ? error(actual, texto) : ok(actual, texto),
      };
    }

    case "agenda/anadir": {
      const { conFecha, sinFecha, erroneos } = parsearAgenda(accion.texto, e.hoy);
      const clave = (f: string, t: string) => `${f}|${claveArticulo(t)}`;
      const ya = new Set(e.agenda.map((a) => clave(a.fecha, a.titulo)));
      const nuevos = conFecha.filter((a) => {
        const k = clave(a.fecha, a.titulo);
        if (ya.has(k)) return false;
        ya.add(k);
        return true;
      });
      const persona = e.personas.find((p) => p.id === accion.personaId && p.activa);
      const yaTarea = new Set(
        e.tareas.filter((t) => t.personaId === persona?.id).map((t) => claveArticulo(t.texto)),
      );
      const tareasNuevas = persona ? sinFecha.filter((t) => !yaTarea.has(claveArticulo(t))) : [];
      const sinDueno = persona ? [] : sinFecha;
      const partes = [
        nuevos.length > 0 ? `${nuevos.length} ${nuevos.length === 1 ? "apunte" : "apuntes"}` : "",
        tareasNuevas.length > 0
          ? `${tareasNuevas.length} ${tareasNuevas.length === 1 ? "tarea" : "tareas"}`
          : "",
      ].filter(Boolean);
      const noEntendido = [...erroneos, ...sinDueno];
      const texto =
        (partes.length > 0
          ? `Apuntado: ${partes.join(" y ")}.`
          : "No había nada nuevo que apuntar.") +
        (noEntendido.length > 0 ? ` No he entendido: ${noEntendido.join("; ")}.` : "");
      return {
        ...e,
        agenda: [
          ...e.agenda,
          ...nuevos.map((a, i) => ({
            id: idNuevo(accion.idBase, "agenda", String(i), `a-${e.siguienteId}-${i}`),
            ...a,
            ...(accion.secreta || esSorpresa(a.titulo) ? { secreta: true } : {}),
          })),
        ],
        tareas: [
          ...e.tareas,
          ...tareasNuevas.map((t, i) => ({
            id: idNuevo(accion.idBase, "tarea", `a${i}`, `t-${e.siguienteId}-a${i}`),
            personaId: persona?.id ?? "",
            texto: t,
            frecuencia: "puntual" as const,
            hechas: [],
          })),
        ],
        siguienteId: e.siguienteId + 1,
        aviso: partes.length === 0 && noEntendido.length > 0 ? error(e, texto) : ok(e, texto),
      };
    }

    case "almuerzo/anadir": {
      const plato = accion.platoId ? e.platos.find((p) => p.id === accion.platoId) : undefined;
      const texto = (plato?.nombre ?? accion.texto ?? "").replace(/\s+/g, " ").trim();
      if (
        texto === "" ||
        texto.length > MAX_LARGO_ALMUERZO ||
        (accion.platoId && !plato) ||
        !fechaApuntable(e, accion.fecha)
      ) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(
            e,
            `Escribe qué se come (hasta ${MAX_LARGO_ALMUERZO} caracteres), en un día de los últimos ${DIAS_ATRAS_COMIDA} días o de los próximos 60.`,
          ),
        };
      }
      const k = claveArticulo(texto);
      if (e.almuerzos.some((a) => a.fecha === accion.fecha && claveArticulo(a.texto) === k)) {
        return { ...e, siguienteId: e.siguienteId + 1, aviso: ok(e, "Ya estaba apuntado.") };
      }
      return {
        ...e,
        almuerzos: [
          ...e.almuerzos,
          {
            id: idNuevo(accion.idBase, "almuerzo", "0", `m-${e.siguienteId}`),
            fecha: accion.fecha,
            texto,
            platoId: plato?.id ?? null,
          },
        ],
        siguienteId: e.siguienteId + 1,
        aviso: ok(
          e,
          `Comida del ${nombreDia(accion.fecha)}: ${texto}.${plato ? " Mira en la compra lo que pide." : ""}`,
        ),
      };
    }

    case "almuerzo/borrar":
      return { ...e, almuerzos: e.almuerzos.filter((a) => a.id !== accion.id) };

    case "almuerzo/editar": {
      const actual = e.almuerzos.find((a) => a.id === accion.id);
      const plato = accion.platoId ? e.platos.find((p) => p.id === accion.platoId) : undefined;
      const texto = (plato?.nombre ?? accion.texto ?? "").replace(/\s+/g, " ").trim();
      if (
        !actual ||
        texto === "" ||
        texto.length > MAX_LARGO_ALMUERZO ||
        (accion.platoId && !plato) ||
        !fechaApuntable(e, accion.fecha)
      ) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(
            e,
            `Escribe qué se come (hasta ${MAX_LARGO_ALMUERZO} caracteres), en un día de los últimos ${DIAS_ATRAS_COMIDA} días o de los próximos 60.`,
          ),
        };
      }
      const k = claveArticulo(texto);
      if (
        e.almuerzos.some(
          (a) => a.id !== accion.id && a.fecha === accion.fecha && claveArticulo(a.texto) === k,
        )
      ) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, `Ya estaba apuntado «${texto}» ese día.`),
        };
      }
      return {
        ...e,
        almuerzos: e.almuerzos.map((a) =>
          a.id === accion.id ? { ...a, fecha: accion.fecha, texto, platoId: plato?.id ?? null } : a,
        ),
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `Comida del ${nombreDia(accion.fecha)}: ${texto}.`),
      };
    }

    case "casa/anadir": {
      const titulo = accion.titulo.replace(/\s+/g, " ").trim();
      if (titulo === "" || titulo.length > MAX_LARGO_ARTICULO || !(accion.cadaDias >= 1)) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, `Escribe qué hay que hacer (hasta ${MAX_LARGO_ARTICULO} caracteres).`),
        };
      }
      if (e.casa.some((t) => claveArticulo(t.titulo) === claveArticulo(titulo))) {
        return { ...e, siguienteId: e.siguienteId + 1, aviso: ok(e, "Ya estaba en la lista.") };
      }
      const responsable = e.personas.some((p) => p.id === accion.responsableId && p.activa)
        ? accion.responsableId
        : null;
      return {
        ...e,
        casa: [
          ...e.casa,
          {
            id: idNuevo(accion.idBase, "casa", "0", `c-${e.siguienteId}`),
            titulo,
            emoji: "🏠",
            cadaDias: Math.round(accion.cadaDias),
            responsableId: responsable,
            ultimaVez: null,
            desde: e.hoy,
          },
        ],
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `Apuntado: ${titulo}.`),
      };
    }

    case "casa/editar": {
      const actual = e.casa.find((t) => t.id === accion.id);
      const titulo = accion.titulo.replace(/\s+/g, " ").trim();
      const cadaDias = Math.round(accion.cadaDias);
      const emoji = accion.emoji?.trim();
      if (
        !actual ||
        titulo === "" ||
        titulo.length > MAX_LARGO_ARTICULO ||
        !(cadaDias >= 1 && cadaDias <= 3650) ||
        (emoji !== undefined && (emoji === "" || emoji.length > 8))
      ) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(
            e,
            `Escribe qué hay que hacer (hasta ${MAX_LARGO_ARTICULO} caracteres) y cada cuántos días (de 1 a 3650).`,
          ),
        };
      }
      if (
        e.casa.some((t) => t.id !== accion.id && claveArticulo(t.titulo) === claveArticulo(titulo))
      ) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, `Ya hay otra tarea «${titulo}».`),
        };
      }
      return {
        ...e,
        casa: e.casa.map((t) =>
          t.id === accion.id ? { ...t, titulo, cadaDias, ...(emoji ? { emoji } : {}) } : t,
        ),
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `Cambiado: ${titulo}.`),
      };
    }

    case "casa/plantilla": {
      const ya = new Set(e.casa.map((t) => claveArticulo(t.titulo)));
      const conjunto = accion.conjunto ?? "casa";
      const nuevas = PLANTILLAS[conjunto].filter((p) => !ya.has(claveArticulo(p.titulo)));
      return {
        ...e,
        casa: [
          ...e.casa,
          ...nuevas.map((p, i) => ({
            id: idNuevo(accion.idBase, "casa", String(i), `c-${e.siguienteId}-${i}`),
            titulo: p.titulo,
            emoji: p.emoji,
            cadaDias: p.cadaDias,
            responsableId: null,
            ultimaVez: null,
            desde: sumarDias(e.hoy, p.empiezaEn),
            compra: p.compra ?? null,
          })),
        ],
        siguienteId: e.siguienteId + 1,
        aviso: ok(
          e,
          nuevas.length > 0
            ? `Añadidas ${nuevas.length} tareas${conjunto === "gatos" ? " de los gatos" : " de la casa"}. Cámbialas o quita las que no os valgan.`
            : "Ya estaba toda la plantilla.",
        ),
      };
    }

    case "casa/aListaCompra": {
      const t = e.casa.find((x) => x.id === accion.id);
      if (!t?.compra) return e;
      return reducir(e, { tipo: "manual/anadir", nombre: t.compra });
    }

    case "casa/hecha":
      return { ...e, casa: e.casa.map((t) => (t.id === accion.id ? marcarHecha(t, e.hoy) : t)) };

    case "casa/aplazar":
      return { ...e, casa: e.casa.map((t) => (t.id === accion.id ? aplazarUnDia(t, e.hoy) : t)) };

    case "casa/asignar": {
      const valido = e.personas.some((p) => p.id === accion.responsableId && p.activa);
      return {
        ...e,
        casa: e.casa.map((t) =>
          t.id === accion.id ? { ...t, responsableId: valido ? accion.responsableId : null } : t,
        ),
      };
    }

    case "casa/repartir": {
      const adultos = e.personas.filter((p) => p.tipo === "adulto" && p.activa).map((p) => p.id);
      const repartidas = repartirEntre(e.casa, adultos);
      const cambiadas = repartidas.filter((t, i) => t.responsableId !== e.casa[i]?.responsableId);
      return {
        ...e,
        casa: repartidas,
        siguienteId: e.siguienteId + 1,
        aviso:
          cambiadas.length > 0
            ? ok(e, `Repartidas ${cambiadas.length} entre los dos. Cambia las que no os cuadren.`)
            : ok(e, "No había nada sin responsable que repartir."),
      };
    }

    case "casa/borrar":
      return { ...e, casa: e.casa.filter((t) => t.id !== accion.id) };

    case "agenda/cita": {
      const { titulo, hora } = conHoraDelTitulo(
        accion.titulo.replace(/\s+/g, " ").trim(),
        accion.hora && accion.hora !== "" ? accion.hora : null,
      );
      const hasta = accion.hasta && accion.hasta !== "" ? accion.hasta : null;
      const fechaValida = /^\d{4}-\d{2}-\d{2}$/.test(accion.fecha);
      const mal =
        titulo === "" ||
        titulo.length > 120 ||
        !fechaValida ||
        (hora !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) ||
        (hasta !== null && !(/^\d{4}-\d{2}-\d{2}$/.test(hasta) && hasta > accion.fecha));
      if (mal) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(
            e,
            "Para apuntar una cita hace falta un título (hasta 120 letras), un día y, si la pones, una hora válida o un último día posterior.",
          ),
        };
      }
      const k = `${accion.fecha}|${claveArticulo(titulo)}`;
      if (e.agenda.some((a) => `${a.fecha}|${claveArticulo(a.titulo)}` === k)) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: ok(e, `${titulo} ya estaba apuntado.`),
        };
      }
      return {
        ...e,
        agenda: [
          ...e.agenda,
          {
            id: idNuevo(accion.idBase, "agenda", "cita", `a-${e.siguienteId}-c`),
            fecha: accion.fecha,
            hasta,
            hora,
            titulo,
          },
        ],
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `Apuntado: ${titulo}.`),
      };
    }

    case "agenda/borrar": {
      const borrada = e.agenda.find((a) => a.id === accion.id);
      const puntuacionesCitas = { ...e.puntuacionesCitas };
      if (borrada) delete puntuacionesCitas[clavePuntuacion(borrada)];
      return { ...e, agenda: e.agenda.filter((a) => a.id !== accion.id), puntuacionesCitas };
    }

    case "agenda/valorar": {
      const a = e.agenda.find((x) => x.id === accion.id);
      const n = Math.round(accion.estrellas);
      // Solo lo que ya ha empezado (desde el mismo día) y de 0 a 5.
      if (!a || a.fecha > e.hoy || !((n >= 0 && n <= 5) || n === NO_FUI)) return e;
      const resto = { ...e.puntuacionesCitas };
      delete resto[clavePuntuacion(a)];
      return {
        ...e,
        puntuacionesCitas: n === 0 ? resto : { ...resto, [clavePuntuacion(a)]: n },
      };
    }

    case "agenda/editar": {
      const actual = e.agenda.find((a) => a.id === accion.id);
      const { titulo, hora } = conHoraDelTitulo(
        accion.titulo.replace(/\s+/g, " ").trim(),
        accion.hora && accion.hora !== "" ? accion.hora : null,
      );
      const hasta = accion.hasta && accion.hasta !== "" ? accion.hasta : null;
      const mal =
        !actual ||
        titulo === "" ||
        titulo.length > 120 ||
        !fechaIsoValida(accion.fecha) ||
        (hora !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) ||
        (hasta !== null && !(fechaIsoValida(hasta) && hasta > accion.fecha));
      if (mal) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(
            e,
            "Para cambiar una cita hace falta un título (hasta 120 letras), un día y, si la pones, una hora válida o un último día posterior.",
          ),
        };
      }
      const k = `${accion.fecha}|${claveArticulo(titulo)}`;
      if (
        e.agenda.some((a) => a.id !== accion.id && `${a.fecha}|${claveArticulo(a.titulo)}` === k)
      ) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, `Ya hay otra cita «${titulo}» ese día.`),
        };
      }
      // La puntuación va con la cita aunque cambie de día o de título.
      const antes = clavePuntuacion(actual);
      const { [antes]: puntos, ...otras } = e.puntuacionesCitas;
      const puntuacionesCitas =
        puntos === undefined
          ? e.puntuacionesCitas
          : { ...otras, [clavePuntuacion({ fecha: accion.fecha, titulo })]: puntos };
      return {
        ...e,
        puntuacionesCitas,
        agenda: e.agenda.map((a) => {
          if (a.id !== accion.id) return a;
          const resto: Apunte = { ...a };
          delete resto.secreta;
          const secreta = accion.secreta ?? a.secreta ?? false;
          return {
            ...resto,
            titulo,
            fecha: accion.fecha,
            hasta,
            hora,
            ...(secreta ? { secreta } : {}),
          };
        }),
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `Cambiado: ${titulo}.`),
      };
    }

    case "agenda/secreta": {
      if (!e.agenda.some((a) => a.id === accion.id)) return e;
      return {
        ...e,
        agenda: e.agenda.map((a) => {
          if (a.id !== accion.id) return a;
          const resto: Apunte = { ...a };
          delete resto.secreta;
          return accion.secreta ? { ...resto, secreta: true } : resto;
        }),
      };
    }

    case "agenda/arreglarHoras": {
      let cambiado = false;
      const agenda = e.agenda.map((a) => {
        if (a.hora !== null) return a;
        const separada = separarHoraDelTitulo(a.titulo);
        if (separada.hora === null) return a;
        cambiado = true;
        return { ...a, titulo: separada.titulo, hora: separada.hora };
      });
      // Sin nada que arreglar se devuelve el mismo estado: no hay cambio que guardar.
      return cambiado ? { ...e, agenda } : e;
    }

    case "cumple/borrar":
      return { ...e, cumples: e.cumples.filter((c) => c.id !== accion.id) };

    case "cumple/editar": {
      const actual = e.cumples.find((c) => c.id === accion.id);
      const nombre = accion.nombre.replace(/\s+/g, " ").trim();
      const maxDia = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][accion.mes - 1];
      const anio = accion.anio ?? null;
      const anioHoy = Number(e.hoy.slice(0, 4));
      if (
        !actual ||
        nombre === "" ||
        nombre.length > 60 ||
        !maxDia ||
        !Number.isInteger(accion.dia) ||
        accion.dia < 1 ||
        accion.dia > maxDia ||
        (anio !== null && !(Number.isInteger(anio) && anio >= 1900 && anio <= anioHoy))
      ) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, "Revisa el nombre, la fecha y el año."),
        };
      }
      if (
        e.cumples.some(
          (c) =>
            c.id !== accion.id &&
            claveArticulo(c.nombre) === claveArticulo(nombre) &&
            c.dia === accion.dia &&
            c.mes === accion.mes,
        )
      ) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, `Ya hay otro cumpleaños de ${nombre} ese día.`),
        };
      }
      // Si no estaba ligado a nadie y ahora el nombre es el de una persona del hogar, se liga.
      const persona =
        actual.personaId ??
        e.personas.find((p) => claveArticulo(p.nombre) === claveArticulo(nombre))?.id ??
        null;
      return {
        ...e,
        cumples: e.cumples.map((c) =>
          c.id === accion.id
            ? {
                ...c,
                nombre,
                dia: accion.dia,
                mes: accion.mes,
                anio,
                relacion: accion.relacion,
                personaId: persona,
                ...(accion.gustos !== undefined
                  ? {
                      gustos: accion.gustos
                        .map((g) => g.trim())
                        .filter(Boolean)
                        .slice(0, 10),
                    }
                  : {}),
              }
            : c,
        ),
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `Cumpleaños de ${nombre} cambiado.`),
      };
    }

    case "cumple/idea": {
      const texto = accion.texto.trim().slice(0, 120);
      if (texto === "") return e;
      return {
        ...e,
        cumples: e.cumples.map((c) =>
          c.id === accion.id && !c.ideas.some((i) => claveArticulo(i) === claveArticulo(texto))
            ? {
                ...c,
                ideas: [...c.ideas, texto].slice(0, 30),
                estado: c.estado === "sin-pensar" ? "idea" : c.estado,
              }
            : c,
        ),
      };
    }

    case "cumple/quitarIdea":
      return {
        ...e,
        cumples: e.cumples.map((c) =>
          c.id === accion.id ? { ...c, ideas: c.ideas.filter((i) => i !== accion.texto) } : c,
        ),
      };

    case "cumple/estado":
      return {
        ...e,
        cumples: e.cumples.map((c) =>
          c.id === accion.id
            ? {
                ...c,
                estado: accion.estado,
                anioEstado: Number(proximaFecha(c, e.hoy).slice(0, 4)),
              }
            : c,
        ),
      };

    case "tarea/anadir": {
      const persona = e.personas.find((p) => p.id === accion.personaId && p.activa);
      const textos = partirDictado(accion.texto).filter((t) => t.length <= MAX_LARGO_ARTICULO);
      if (!persona || textos.length === 0) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, `Escribe la tarea (hasta ${MAX_LARGO_ARTICULO} caracteres).`),
        };
      }
      const ya = new Set(
        e.tareas
          .filter((t) => t.personaId === persona.id)
          .map((t) => `${t.frecuencia}|${claveArticulo(t.texto)}`),
      );
      const nuevas = textos.filter((t) => !ya.has(`${accion.frecuencia}|${claveArticulo(t)}`));
      if (nuevas.length === 0) {
        return { ...e, siguienteId: e.siguienteId + 1, aviso: ok(e, "Ya estaba en la lista.") };
      }
      return {
        ...e,
        tareas: [
          ...e.tareas,
          ...nuevas.map((texto, i) => ({
            id: idNuevo(accion.idBase, "tarea", String(i), `t-${e.siguienteId}-${i}`),
            personaId: persona.id,
            texto,
            frecuencia: accion.frecuencia,
            hechas: [],
          })),
        ],
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `Añadido a ${persona.nombre}: ${nuevas.join(", ")}.`),
      };
    }

    case "tarea/editar": {
      const actual = e.tareas.find((t) => t.id === accion.id);
      const texto = accion.texto.replace(/\s+/g, " ").trim();
      const personaId = accion.personaId ?? actual?.personaId;
      const persona = e.personas.find((p) => p.id === personaId && p.activa);
      if (
        !actual ||
        !persona ||
        texto === "" ||
        texto.length > MAX_LARGO_ARTICULO ||
        (accion.frecuencia !== "diaria" && accion.frecuencia !== "puntual")
      ) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, `Escribe la tarea (hasta ${MAX_LARGO_ARTICULO} caracteres).`),
        };
      }
      if (
        e.tareas.some(
          (t) =>
            t.id !== accion.id &&
            t.personaId === persona.id &&
            t.frecuencia === accion.frecuencia &&
            claveArticulo(t.texto) === claveArticulo(texto),
        )
      ) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, `${persona.nombre} ya tiene «${texto}».`),
        };
      }
      return {
        ...e,
        tareas: e.tareas.map((t) =>
          t.id === accion.id
            ? {
                ...t,
                texto,
                personaId: persona.id,
                frecuencia: accion.frecuencia,
                // Si cambia de «cada día» a «una vez» (o al revés), lo hecho deja de valer.
                hechas: t.frecuencia === accion.frecuencia ? t.hechas : [],
              }
            : t,
        ),
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `Cambiado: ${texto}.`),
      };
    }

    case "tarea/alternar":
      return {
        ...e,
        tareas: e.tareas.map((t) => (t.id === accion.id ? alternarTarea(t, e.hoy) : t)),
      };

    case "tarea/borrar":
      return { ...e, tareas: e.tareas.filter((t) => t.id !== accion.id) };

    case "mochila/anadir":
    case "mochila/editar": {
      const texto = accion.texto.replace(/\s+/g, " ").trim();
      const persona = e.personas.find((p) => p.id === accion.personaId && p.activa);
      const dias = [...new Set(accion.dias)].filter((d) => Number.isInteger(d) && d >= 1 && d <= 7);
      const fecha = accion.fecha && accion.fecha !== "" ? accion.fecha : null;
      const antes = Math.trunc(accion.antes);
      const fallo = (t: string): EstadoHogar => ({
        ...e,
        siguienteId: e.siguienteId + 1,
        aviso: error(e, t),
      });
      if (!persona) return fallo("Elige para quién es.");
      if (texto === "" || texto.length > MAX_LARGO_ARTICULO) {
        return fallo(`Escribe qué hay que llevar (hasta ${MAX_LARGO_ARTICULO} caracteres).`);
      }
      if (fecha !== null && !fechaIsoValida(fecha)) return fallo("Ese día no existe.");
      if (fecha === null && dias.length === 0) {
        return fallo("Elige algún día de la semana o un día concreto.");
      }
      if (!(antes >= 0 && antes <= MAX_ANTES)) return fallo("La antelación va de 0 a 7 días.");
      const datos = {
        personaId: persona.id,
        texto,
        dias: fecha ? [] : dias.sort((a, b) => a - b),
        fecha,
        antes,
        // Si no se dice, lo de antes (al editar) o del cole (al añadir).
        soloConCole:
          accion.soloConCole ??
          (accion.tipo === "mochila/editar"
            ? e.mochila.find((c) => c.id === accion.id)?.soloConCole
            : undefined) ??
          true,
      };
      const clave = (c: { personaId: string; texto: string }) =>
        `${c.personaId}|${claveArticulo(c.texto)}`;
      if (accion.tipo === "mochila/anadir") {
        if (e.mochila.some((c) => clave(c) === clave(datos) && c.fecha === fecha)) {
          return { ...e, siguienteId: e.siguienteId + 1, aviso: ok(e, "Ya estaba apuntado.") };
        }
        const id = idNuevo(accion.idBase, "mochila", "0", `m-${e.siguienteId}`);
        return {
          ...e,
          mochila: [...e.mochila, { id, ...datos, preparadas: [] }],
          siguienteId: e.siguienteId + 1,
          aviso: ok(e, `Apuntado: ${texto}.`),
        };
      }
      const actual = e.mochila.find((c) => c.id === accion.id);
      if (!actual) return e;
      if (
        e.mochila.some((c) => c.id !== actual.id && clave(c) === clave(datos) && c.fecha === fecha)
      ) {
        return fallo("Ya hay otra igual.");
      }
      return {
        ...e,
        mochila: e.mochila.map((c) => (c.id === actual.id ? { ...actual, ...datos } : c)),
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, "Guardado."),
      };
    }

    case "mochila/borrar":
      return { ...e, mochila: e.mochila.filter((c) => c.id !== accion.id) };

    case "mochila/preparar": {
      if (!fechaIsoValida(accion.para)) return e;
      return {
        ...e,
        mochila: e.mochila.map((c) => {
          if (c.id !== accion.id) return c;
          const podada = podarPreparadas(c, e.hoy);
          return {
            ...podada,
            preparadas: podada.preparadas.includes(accion.para)
              ? podada.preparadas.filter((f) => f !== accion.para)
              : [...podada.preparadas, accion.para],
          };
        }),
      };
    }

    case "medicacion/guardar": {
      const nombre = accion.nombre.replace(/\s+/g, " ").trim();
      const persona = e.personas.find((p) => p.id === accion.personaId && p.activa);
      const dias = [...new Set(accion.dias)]
        .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
        .sort((a, b) => a - b);
      const fallo = (t: string): EstadoHogar => ({
        ...e,
        siguienteId: e.siguienteId + 1,
        aviso: error(e, t),
      });
      if (!persona) return fallo("Elige quién lo toma.");
      if (nombre === "" || nombre.length > MAX_NOMBRE_MEDICAMENTO) {
        return fallo(`Escribe cómo lo llamas (hasta ${MAX_NOMBRE_MEDICAMENTO} letras).`);
      }
      if (!Number.isInteger(accion.hora) || accion.hora < 0 || accion.hora > 23) {
        return fallo("La hora va de 0 a 23.");
      }
      if (dias.length === 0) return fallo("Elige algún día de la semana.");
      const datos = { personaId: persona.id, nombre, hora: accion.hora, dias };
      if (accion.id === undefined) {
        const id = idNuevo(accion.idBase, "medicacion", "0", `med-${e.siguienteId}`);
        return {
          ...e,
          medicacion: [...e.medicacion, { id, ...datos, tomadas: [] }],
          siguienteId: e.siguienteId + 1,
          aviso: ok(e, `Apuntado: ${nombre}.`),
        };
      }
      if (!e.medicacion.some((m) => m.id === accion.id)) return e;
      return {
        ...e,
        medicacion: e.medicacion.map((m) => (m.id === accion.id ? { ...m, ...datos } : m)),
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, "Guardado."),
      };
    }

    case "pendiente/anadir":
    case "pendiente/editar": {
      const fallo = (t: string): EstadoHogar => ({
        ...e,
        siguienteId: e.siguienteId + 1,
        aviso: error(e, t),
      });
      const r = validarPendiente(accion, new Set(e.personas.map((p) => p.id)));
      if (!r.ok) return fallo(r.motivo);
      if (accion.tipo === "pendiente/editar") {
        if (!e.pendientes.some((x) => x.id === accion.id)) return e;
        return {
          ...e,
          pendientes: e.pendientes.map((x) => (x.id === accion.id ? { ...x, ...r.datos } : x)),
        };
      }
      const vivos = sinHechosViejos(e.pendientes, e.hoy);
      if (vivos.length >= MAX_PENDIENTES)
        return fallo("Ya hay demasiados pendientes: haz o quita alguno.");
      const id = idNuevo(accion.idBase, "pendiente", "0", `pen-${e.siguienteId}`);
      return {
        ...e,
        pendientes: [...vivos, { id, ...r.datos, creadoEn: e.hoy, hechoEn: null }],
        siguienteId: e.siguienteId + 1,
      };
    }

    case "pendiente/hecho":
      return {
        ...e,
        pendientes: sinHechosViejos(
          e.pendientes.map((x) =>
            x.id === accion.id ? { ...x, hechoEn: accion.hecho ? e.hoy : null } : x,
          ),
          e.hoy,
        ),
      };

    case "cuidado/agua":
    case "cuidado/habito":
    case "cuidado/ejercicio": {
      if (!fechaIsoValida(accion.fecha)) return e;
      if (!e.personas.some((p) => p.id === accion.personaId && p.activa)) return e;
      const actual = podarDias(cuidadoDe(e.cuidado, accion.personaId), e.hoy);
      const dia = diaDe(actual, accion.fecha);
      let nuevo = dia;
      if (accion.tipo === "cuidado/agua") {
        nuevo = { ...dia, agua: Math.min(MAX_VASOS_AL_DIA, Math.max(0, dia.agua + accion.delta)) };
      } else if (accion.tipo === "cuidado/habito") {
        if (!actual.habitos.some((h) => h.id === accion.id)) return e;
        nuevo = {
          ...dia,
          habitos: dia.habitos.includes(accion.id)
            ? dia.habitos.filter((h) => h !== accion.id)
            : [...dia.habitos, accion.id],
        };
      } else {
        nuevo = { ...dia, ejercicio: !dia.ejercicio };
      }
      return conCuidado(e, { ...actual, dias: { ...actual.dias, [accion.fecha]: nuevo } });
    }

    case "cuidado/avisos": {
      if (!e.personas.some((p) => p.id === accion.personaId && p.activa)) return e;
      const actual = cuidadoDe(e.cuidado, accion.personaId);
      return conCuidado(e, {
        ...actual,
        avisos: accion.avisos === true,
        avisosCfg: limpiarCfg(accion.cfg),
      });
    }

    case "cuidado/ajustes": {
      if (!e.personas.some((p) => p.id === accion.personaId && p.activa)) return e;
      const datos = validarAjustes(accion);
      if (!datos) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(
            e,
            `Revisa los ajustes: meta de 1 a 20 vasos y hasta ${MAX_HABITOS} cosas cortas en la lista.`,
          ),
        };
      }
      const actual = cuidadoDe(e.cuidado, accion.personaId);
      // Un hábito con el mismo nombre conserva su id (y lo ya marcado).
      const habitos = datos.habitos.map((nombre, i) => {
        const previo = actual.habitos.find((h) => h.nombre === nombre);
        const desde = previo ? previo.desde : e.hoy;
        const bloque = datos.bloques[i];
        return {
          id: previo?.id ?? `h${e.siguienteId}-${i}`,
          nombre,
          ...(desde ? { desde } : {}),
          ...(bloque ? { bloque } : {}),
        };
      });
      const vivos = new Set(habitos.map((h) => h.id));
      const dias = Object.fromEntries(
        Object.entries(actual.dias).map(([f, d]) => [
          f,
          { ...d, habitos: d.habitos.filter((id) => vivos.has(id)) },
        ]),
      );
      return {
        ...conCuidado(e, {
          ...actual,
          metaAgua: datos.metaAgua,
          habitos,
          ejercicio: datos.ejercicio,
          avisos: datos.avisos,
          avisoDia: accion.avisoDia === undefined ? actual.avisoDia : datos.avisoDia,
          dias,
        }),
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, "Guardado."),
      };
    }

    case "lluvia/preparar": {
      if (!fechaIsoValida(accion.para)) return e;
      const ya = e.lluviaPreparada.includes(accion.para);
      // Solo se guardan los días de las dos últimas semanas en adelante.
      const desde = sumarDias(e.hoy, -14);
      return {
        ...e,
        lluviaPreparada: (ya
          ? e.lluviaPreparada.filter((f) => f !== accion.para)
          : [...e.lluviaPreparada, accion.para]
        )
          .filter((f) => f >= desde)
          .sort(),
      };
    }

    case "objetivo/anadir":
    case "objetivo/importar": {
      const fallo = (t: string): EstadoHogar => ({
        ...e,
        siguienteId: e.siguienteId + 1,
        aviso: error(e, t),
      });
      const personas = new Set(e.personas.map((p) => p.id));
      if (!personas.has(accion.personaId)) return fallo("Esa persona no está en la familia.");
      let nuevos: Array<{ texto: string; hasta: FechaIso; cada: number | null }>;
      if (accion.tipo === "objetivo/anadir") {
        const r = validarObjetivo(accion, personas);
        if (!r.ok) return fallo(r.motivo);
        nuevos = [{ texto: r.datos.texto, hasta: r.datos.hasta, cada: r.datos.cada }];
      } else {
        const r = leerLista(accion.texto, e.hoy);
        if (!r.ok) return fallo(r.motivo);
        nuevos = r.grupos.flatMap((g) =>
          g.items.map((it) => ({ texto: it.texto, hasta: g.hasta, cada: it.cada })),
        );
      }
      const suyos = e.objetivos.filter((o) => o.personaId === accion.personaId);
      const sinRepetir = nuevos.filter((n) => !suyos.some((o) => mismoObjetivo(n, o)));
      if (sinRepetir.length === 0) return fallo("Eso ya lo tenías apuntado.");
      if (e.objetivos.length + sinRepetir.length > MAX_OBJETIVOS)
        return fallo("Ya hay demasiados objetivos: quita alguno.");
      return {
        ...e,
        objetivos: [
          ...e.objetivos,
          ...sinRepetir.map((n, i) => ({
            id: `obj-${e.siguienteId}-${i}`,
            personaId: accion.personaId,
            texto: n.texto,
            hasta: n.hasta,
            hechoEn: null,
            creadoEn: e.hoy,
            siguiente: null,
            movidoEn: null,
            cada: n.cada,
          })),
        ],
        siguienteId: e.siguienteId + 1,
      };
    }

    case "nota/anadir": {
      const fallo = (t: string): EstadoHogar => ({
        ...e,
        siguienteId: e.siguienteId + 1,
        aviso: error(e, t),
      });
      const r = validarNota(
        {
          personaId: accion.personaId,
          tipo: accion.nota,
          texto: accion.texto,
          sobre: accion.sobre,
        },
        new Set(e.personas.map((p) => p.id)),
      );
      if (!r.ok) return fallo(r.motivo);
      if (e.notas.length >= MAX_NOTAS)
        return fallo("Ya hay demasiadas notas: borra o archiva alguna.");
      return {
        ...e,
        notas: [
          ...e.notas,
          {
            id: `nota-${e.siguienteId}`,
            personaId: r.datos.personaId,
            tipo: r.datos.tipo,
            texto: r.datos.texto,
            sobre: r.datos.sobre,
            creadoEn: e.hoy,
            procesadaEn: null,
          },
        ],
        siguienteId: e.siguienteId + 1,
      };
    }

    case "nota/a-pendiente": {
      const nota = e.notas.find((n) => n.id === accion.id);
      if (!nota || nota.tipo !== "idea") return e;
      const vivos = sinHechosViejos(e.pendientes, e.hoy);
      if (vivos.length >= MAX_PENDIENTES)
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, "Ya hay demasiados pendientes: haz o quita alguno."),
        };
      const linea = nota.texto.replace(/\s+/g, " ").trim();
      const texto =
        linea.length > MAX_TEXTO_PENDIENTE ? `${linea.slice(0, MAX_TEXTO_PENDIENTE - 1)}…` : linea;
      return {
        ...e,
        pendientes: [
          ...vivos,
          {
            id: `pen-${e.siguienteId}`,
            texto,
            personaId: nota.personaId,
            importante: false,
            creadoEn: e.hoy,
            hechoEn: null,
          },
        ],
        notas: e.notas.map((n) => (n.id === nota.id ? { ...n, procesadaEn: e.hoy } : n)),
        siguienteId: e.siguienteId + 1,
      };
    }

    case "nota/archivar":
      return {
        ...e,
        notas: e.notas.map((n) =>
          n.id === accion.id && n.tipo === "idea"
            ? { ...n, procesadaEn: accion.archivada ? e.hoy : null }
            : n,
        ),
      };

    case "nota/borrar":
      return { ...e, notas: e.notas.filter((n) => n.id !== accion.id) };

    case "persona/modo":
      if (!e.personas.some((p) => p.id === accion.personaId) || !esModo(accion.modo)) return e;
      return { ...e, modos: { ...e.modos, [accion.personaId]: accion.modo } };

    case "hogar/laboratorio":
      return { ...e, laboratorio: accion.encendido === true };

    case "repetida/anadir": {
      const fallo = (t: string): EstadoHogar => ({
        ...e,
        siguienteId: e.siguienteId + 1,
        aviso: error(e, t),
      });
      const r = validarRepetida(
        accion,
        (f) => /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(Date.parse(f)),
      );
      if (!r.ok) return fallo(r.motivo);
      if (e.repetidas.length >= MAX_REPETIDAS)
        return fallo("Ya hay demasiadas fechas que se repiten: quita alguna.");
      const id = idNuevo(accion.idBase, "repetida", "0", `rep-${e.siguienteId}`);
      return {
        ...e,
        repetidas: [...e.repetidas, { id, ...r.datos, creadoEn: e.hoy }],
        siguienteId: e.siguienteId + 1,
      };
    }

    case "repetida/posponer":
      return {
        ...e,
        repetidas: e.repetidas.map((r) => (r.id === accion.id ? posponerUnaSemana(r, e.hoy) : r)),
      };

    case "repetida/borrar":
      return { ...e, repetidas: e.repetidas.filter((r) => r.id !== accion.id) };

    case "hoy/ajustar": {
      if (!e.personas.some((p) => p.id === accion.personaId)) return e;
      const ajuste = limpiarAjuste(accion.personaId, accion.orden, accion.ocultas);
      return {
        ...e,
        ajustesHoy: [...e.ajustesHoy.filter((a) => a.personaId !== accion.personaId), ajuste],
      };
    }

    case "hoy/restablecer":
      return { ...e, ajustesHoy: e.ajustesHoy.filter((a) => a.personaId !== accion.personaId) };

    case "objetivo/paso": {
      const o = e.objetivos.find((x) => x.id === accion.id);
      if (!o) return e;
      let siguiente: string | null = null;
      if (accion.texto !== null) {
        const r = validarPaso(accion.texto);
        if (!r.ok) return { ...e, siguienteId: e.siguienteId + 1, aviso: error(e, r.motivo) };
        siguiente = r.texto;
      }
      return {
        ...e,
        objetivos: e.objetivos.map((x) => (x.id === accion.id ? { ...x, siguiente } : x)),
      };
    }

    case "objetivo/movido":
      return {
        ...e,
        objetivos: e.objetivos.map((x) =>
          x.id === accion.id ? { ...x, movidoEn: e.hoy, siguiente: null } : x,
        ),
      };

    case "objetivo/hecho":
      return {
        ...e,
        objetivos: e.objetivos.map((o) =>
          o.id === accion.id ? { ...o, hechoEn: accion.hecho ? e.hoy : null } : o,
        ),
      };

    case "objetivo/borrar":
      return { ...e, objetivos: e.objetivos.filter((o) => o.id !== accion.id) };

    case "pendiente/borrar":
      return { ...e, pendientes: e.pendientes.filter((x) => x.id !== accion.id) };

    case "pendiente/limpiar":
      return { ...e, pendientes: e.pendientes.filter((x) => x.hechoEn === null) };

    case "tarea-hogar/guardar": {
      const fallo = (t: string): EstadoHogar => ({
        ...e,
        siguienteId: e.siguienteId + 1,
        aviso: error(e, t),
      });
      const r = validarTareaHogar(accion);
      if (!r.ok) return fallo(r.motivo);
      if (accion.id) {
        if (!e.tareasHogar.some((x) => x.id === accion.id)) return e;
        return {
          ...e,
          tareasHogar: e.tareasHogar.map((x) => (x.id === accion.id ? { ...x, ...r.datos } : x)),
        };
      }
      const vivas = sinHechasViejasTareaHogar(e.tareasHogar, e.hoy);
      if (vivas.length >= MAX_TAREAS_HOGAR)
        return fallo("Ya hay demasiadas tareas del hogar: haz o quita alguna.");
      const id = idNuevo(accion.idBase, "tarea-hogar", "0", `tho-${e.siguienteId}`);
      return {
        ...e,
        tareasHogar: [
          ...vivas,
          { id, ...r.datos, estado: "pendiente" as const, creadoEn: e.hoy, hechoEn: null },
        ],
        siguienteId: e.siguienteId + 1,
      };
    }

    case "tarea-hogar/estado": {
      if (!e.tareasHogar.some((x) => x.id === accion.id)) return e;
      return {
        ...e,
        tareasHogar: sinHechasViejasTareaHogar(
          e.tareasHogar.map((x) =>
            x.id === accion.id
              ? {
                  ...x,
                  estado: accion.estado,
                  hechoEn: accion.estado === "hecha" ? e.hoy : null,
                }
              : x,
          ),
          e.hoy,
        ),
      };
    }

    case "tarea-hogar/borrar":
      return { ...e, tareasHogar: e.tareasHogar.filter((x) => x.id !== accion.id) };

    case "tarea-hogar/limpiar":
      return { ...e, tareasHogar: e.tareasHogar.filter((x) => x.estado !== "hecha") };

    case "vencimiento/guardar": {
      const fallo = (t: string): EstadoHogar => ({
        ...e,
        siguienteId: e.siguienteId + 1,
        aviso: error(e, t),
      });
      const r = validarDatos(
        {
          titulo: accion.titulo,
          categoria: accion.categoria,
          personaId: accion.personaId,
          fecha: accion.fecha,
          repiteMeses: accion.repiteMeses,
          avisos: accion.avisos,
          notas: accion.notas,
        },
        new Set(e.personas.map((p) => p.id)),
      );
      if (!r.ok) return fallo(r.motivo);
      if (accion.id === undefined) {
        if (e.vencimientos.length >= MAX_VENCIMIENTOS) return fallo("Ya hay demasiados apuntados.");
        const id = idNuevo(accion.idBase, "vencimiento", "0", `ven-${e.siguienteId}`);
        return {
          ...e,
          vencimientos: [...e.vencimientos, { id, ...r.datos, hechoEn: null, renovado: [] }],
          siguienteId: e.siguienteId + 1,
          aviso: ok(e, `Apuntado: ${r.datos.titulo}.`),
        };
      }
      if (!e.vencimientos.some((v) => v.id === accion.id)) return e;
      return {
        ...e,
        vencimientos: e.vencimientos.map((v) => (v.id === accion.id ? { ...v, ...r.datos } : v)),
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, "Guardado."),
      };
    }

    case "vencimiento/renovar": {
      const v = e.vencimientos.find((x) => x.id === accion.id);
      if (!v) return e;
      if (!esFechaValida(accion.fecha) || accion.fecha > "2200-12-31") {
        return { ...e, siguienteId: e.siguienteId + 1, aviso: error(e, "Elige la nueva fecha.") };
      }
      if (accion.fecha <= v.fecha) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, "La nueva fecha tiene que ser posterior a la que había."),
        };
      }
      return {
        ...e,
        vencimientos: e.vencimientos.map((x) => (x.id === v.id ? renovar(x, accion.fecha) : x)),
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `Renovado: ${v.titulo}.`),
      };
    }

    case "vencimiento/hecho":
      return {
        ...e,
        vencimientos: e.vencimientos.map((v) =>
          v.id === accion.id ? { ...v, hechoEn: accion.hecho ? e.hoy : null } : v,
        ),
      };

    case "vencimiento/borrar":
      return { ...e, vencimientos: e.vencimientos.filter((v) => v.id !== accion.id) };

    case "barrio/voto": {
      if (
        typeof accion.id !== "string" ||
        accion.id === "" ||
        accion.id.length > 80 ||
        !Array.isArray(accion.rasgos) ||
        ![1, -1, 0].includes(accion.voto)
      ) {
        return e;
      }
      return { ...e, gustosBarrio: conVoto(e.gustosBarrio, accion) };
    }

    case "medicacion/borrar":
      return { ...e, medicacion: e.medicacion.filter((m) => m.id !== accion.id) };

    case "medicacion/tomada": {
      if (!fechaIsoValida(accion.fecha)) return e;
      return {
        ...e,
        medicacion: e.medicacion.map((m) => {
          if (m.id !== accion.id) return m;
          const podada = podarTomadas(m, e.hoy);
          return {
            ...podada,
            tomadas: podada.tomadas.includes(accion.fecha)
              ? podada.tomadas.filter((f) => f !== accion.fecha)
              : [...podada.tomadas, accion.fecha].sort(),
          };
        }),
      };
    }

    case "cole/dia": {
      if (!fechaIsoValida(accion.fecha)) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, "Elige un día que exista."),
        };
      }
      const motivo = (accion.motivo ?? "").replace(/\s+/g, " ").trim();
      if (!accion.hay && motivo.length > MAX_LARGO_MOTIVO) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, `El motivo, hasta ${MAX_LARGO_MOTIVO} caracteres.`),
        };
      }
      const oficial = diaOficial(accion.fecha);
      if (oficial.origen === "fin-de-semana") {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, "Ese día es fin de semana: nunca hay cole."),
        };
      }
      const resto = e.diasCole.filter((a) => a.fecha !== accion.fecha);
      // Si coincide con lo oficial (y no cambia el motivo), no hace falta apuntarlo.
      const igualQueOficial = accion.hay
        ? oficial.hay
        : !oficial.hay && (motivo === "" || motivo === oficial.motivo);
      const diasCole = igualQueOficial
        ? resto
        : [
            ...resto,
            {
              fecha: accion.fecha,
              hay: accion.hay,
              motivo: accion.hay ? "" : motivo || "No hay cole",
            },
          ].sort((a, b) => a.fecha.localeCompare(b.fecha));
      return {
        ...e,
        diasCole,
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, accion.hay ? "Apuntado: ese día hay cole." : "Apuntado: ese día no hay cole."),
      };
    }

    case "cole/oficial":
      return { ...e, diasCole: e.diasCole.filter((a) => a.fecha !== accion.fecha) };

    case "menu/anadir": {
      const plato = e.platos.find((p) => p.id === accion.platoId);
      const ya = comidasDe(e, accion.fecha);
      if (!plato || !fechaPlanificable(e, accion.fecha) || e.saltados.includes(accion.fecha))
        return e;
      if (ya.length >= MAX_PLATOS_POR_CENA || ya.some((c) => c.plato.id === plato.id)) return e;
      const comida: ComidaPlanificada = {
        etiqueta: `Cena del ${nombreDia(accion.fecha)}`,
        fecha: accion.fecha,
        plato,
        raciones: racionesDelHogar(e),
      };
      return {
        ...e,
        comidas: [...e.comidas, comida].sort((a, b) => a.fecha.localeCompare(b.fecha)),
        siguienteId: e.siguienteId + 1,
        aviso: ok(
          e,
          `Añadido al ${nombreDia(accion.fecha)}: ${plato.nombre}. Mira en la compra lo que pide.`,
        ),
      };
    }

    case "menu/quitar":
      return {
        ...e,
        comidas: e.comidas.filter(
          (c) =>
            c.fecha !== accion.fecha ||
            (accion.platoId !== undefined && c.plato.id !== accion.platoId),
        ),
        siguienteId: e.siguienteId + 1,
        aviso: ok(
          e,
          `Cena del ${nombreDia(accion.fecha)} sin decidir. La compra se ha actualizado.`,
        ),
      };

    case "menu/llegoTarde":
      return {
        ...e,
        llegoTarde: e.llegoTarde.includes(accion.fecha)
          ? e.llegoTarde.filter((f) => f !== accion.fecha)
          : [...e.llegoTarde, accion.fecha],
      };

    case "menu/nota": {
      const texto = accion.texto.replace(/\s+/g, " ").trim().slice(0, MAX_LARGO_NOTA_MENU);
      const { [accion.fecha]: _antes, ...resto } = e.notasMenu;
      void _antes;
      return { ...e, notasMenu: texto === "" ? resto : { ...resto, [accion.fecha]: texto } };
    }

    case "registro/alternar": {
      const que = limpiarQue(accion.que);
      const persona = e.personas.find((p) => p.id === accion.personaId && p.activa);
      if (que.length < 2 || !persona) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, "Escribe qué se hizo (mínimo 2 letras) y elige quién."),
        };
      }
      const id = idDeEntrada(accion.fecha, que, persona.id);
      const ya = e.registro.some((r) => r.id === id);
      if (ya) return { ...e, registro: e.registro.filter((r) => r.id !== id) };
      const nuevo: EntradaRegistro = { id, fecha: accion.fecha, que, personaId: persona.id };
      return { ...e, registro: [...e.registro, nuevo].slice(-MAX_ENTRADAS_REGISTRO) };
    }

    case "premio/guardar": {
      const nombre = limpiarNombrePremio(accion.nombre);
      const coste = Math.round(accion.coste);
      if (nombre.length < 2 || !costeValido(coste)) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(
            e,
            `Pon un nombre y un coste de ${COSTE_MINIMO} a ${COSTE_MAXIMO} estrellas.`,
          ),
        };
      }
      const clave = clavePremio(nombre);
      if (e.premios.some((p) => p.id !== accion.id && clavePremio(p.nombre) === clave)) {
        return { ...e, siguienteId: e.siguienteId + 1, aviso: error(e, "Ya hay un premio así.") };
      }
      if (!accion.id && e.premios.length >= MAX_PREMIOS) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, `Como mucho ${MAX_PREMIOS} premios.`),
        };
      }
      const emoji = accion.emoji.trim().slice(0, 8) || "🎁";
      const id = accion.id ?? idNuevo(accion.idBase, "premio", "0", `pr-${e.siguienteId}`);
      const premio: Premio = { id, nombre, coste, emoji };
      const existe = e.premios.some((p) => p.id === id);
      return {
        ...e,
        siguienteId: e.siguienteId + 1,
        premios: existe ? e.premios.map((p) => (p.id === id ? premio : p)) : [...e.premios, premio],
      };
    }

    case "premio/borrar":
      return { ...e, premios: e.premios.filter((p) => p.id !== accion.id) };

    case "premio/ejemplos": {
      const tengo = new Set(e.premios.map((p) => clavePremio(p.nombre)));
      const nuevos = premiosDeEjemplo().filter((p) => !tengo.has(clavePremio(p.nombre)));
      return { ...e, premios: [...e.premios, ...nuevos].slice(0, MAX_PREMIOS) };
    }

    case "premio/canjear": {
      const premio = e.premios.find((p) => p.id === accion.premioId);
      const persona = e.personas.find((p) => p.id === accion.personaId && p.activa);
      if (!premio || !persona) return e;
      const saldo = saldoDeEstrellas(e.tareas, e.canjes, persona.id);
      if (saldo < premio.coste) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(
            e,
            `A ${persona.nombre} le faltan ${premio.coste - saldo} ⭐ para ${premio.nombre}.`,
          ),
        };
      }
      const canje: Canje = {
        id: idNuevo(accion.idBase, "canje", "0", `cj-${e.siguienteId}`),
        premioId: premio.id,
        nombre: premio.nombre,
        coste: premio.coste,
        personaId: persona.id,
        fecha: e.hoy,
      };
      return {
        ...e,
        siguienteId: e.siguienteId + 1,
        canjes: [...e.canjes, canje],
        aviso: ok(e, `🎉 ${persona.nombre} ha conseguido: ${premio.nombre}.`),
      };
    }

    case "premio/devolver":
      return { ...e, canjes: e.canjes.filter((c) => c.id !== accion.canjeId) };

    case "plato/rapido": {
      const nombre = accion.nombre.replace(/\s+/g, " ").trim();
      if (nombre.length < 2 || nombre.length > 120) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, "El nombre del plato necesita entre 2 y 120 letras."),
        };
      }
      const clave = normalizarNombre(nombre);
      if (e.platos.some((p) => normalizarNombre(p.nombre) === clave)) {
        return { ...e, siguienteId: e.siguienteId + 1, aviso: ok(e, `${nombre} ya estaba.`) };
      }
      // Sin ingredientes todavía: no se propone solo, pero se puede elegir a mano. Al guardarle
      // ingredientes desde «Platos» pasa a proponerse (ver `plato/guardar`).
      const nuevo: PlatoMenu = {
        id: accion.idBase ? idDePlatoRapido(accion.idBase) : `p-${e.siguienteId}`,
        nombre,
        grupo: accion.grupo,
        minutosActivos: 20,
        ingredientes: [],
        ultimaVez: null,
        valoracion: null,
        noProponer: true,
      };
      return {
        ...e,
        platos: [...e.platos, nuevo],
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `${nombre} añadido a vuestros platos. Completa sus ingredientes en «Platos».`),
      };
    }

    case "plato/guardar": {
      const r = validarPlato(accion.plato, new Set(e.ingredientes.map((i) => i.id)));
      if (!r.ok) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, r.errores[0] ?? "El plato no es válido."),
        };
      }
      const nombre = normalizarNombre(r.valor.nombre);
      if (e.platos.some((p) => p.id !== accion.id && normalizarNombre(p.nombre) === nombre)) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, "Ya tienes un plato con ese nombre."),
        };
      }
      const existente = accion.id ? e.platos.find((p) => p.id === accion.id) : undefined;
      if (accion.id && !existente) return e;
      const guardado: PlatoMenu = {
        ...r.valor,
        id: existente?.id ?? `p-${e.siguienteId}`,
        ultimaVez: existente?.ultimaVez ?? null,
        valoracion: existente?.valoracion ?? null,
        // Un plato creado «al vuelo» (sin ingredientes) empieza sin proponerse; al completarlo, sí.
        ...(existente?.noProponer && existente.ingredientes.length > 0 ? { noProponer: true } : {}),
        ...(r.valor.ligero ? { ligero: true } : {}),
      };
      const platos = existente
        ? e.platos.map((p) => (p.id === existente.id ? guardado : p))
        : [...e.platos, guardado];
      return {
        ...e,
        platos,
        // Las cenas ya elegidas con este plato se actualizan para que la compra refleje los cambios.
        comidas: e.comidas.map((c) => (c.plato.id === guardado.id ? { ...c, plato: guardado } : c)),
        siguienteId: e.siguienteId + 1,
        aviso: ok(
          e,
          existente ? `Plato guardado: ${guardado.nombre}.` : `Plato añadido: ${guardado.nombre}.`,
        ),
      };
    }

    case "plato/proponer": {
      const plato = e.platos.find((p) => p.id === accion.id);
      if (!plato) return e;
      return {
        ...e,
        platos: e.platos.map((p) =>
          p.id === plato.id ? { ...p, noProponer: !accion.proponer } : p,
        ),
        siguienteId: e.siguienteId + 1,
        aviso: ok(
          e,
          accion.proponer
            ? `«${plato.nombre}» volverá a aparecer en las propuestas.`
            : `«${plato.nombre}» no se volverá a proponer.`,
        ),
      };
    }

    case "plato/borrar": {
      const plato = e.platos.find((p) => p.id === accion.id);
      if (!plato) return e;
      if (e.comidas.some((c) => c.plato.id === plato.id)) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(
            e,
            "Está elegido en el menú: quítalo de ahí primero (o deja de proponerlo).",
          ),
        };
      }
      const valoraciones = Object.fromEntries(
        Object.entries(e.valoraciones).filter(([id]) => id !== plato.id),
      );
      return {
        ...e,
        platos: e.platos.filter((p) => p.id !== plato.id),
        valoraciones,
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `Plato borrado: ${plato.nombre}.`),
      };
    }

    case "ingrediente/crear": {
      const r = ingredienteNuevoSchema.safeParse(accion.ingrediente);
      if (!r.success) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, r.error.issues[0]?.message ?? "Ingrediente no válido."),
        };
      }
      if (
        e.ingredientes.some((i) => normalizarNombre(i.nombre) === normalizarNombre(r.data.nombre))
      ) {
        return {
          ...e,
          siguienteId: e.siguienteId + 1,
          aviso: error(e, "Ese ingrediente ya existe."),
        };
      }
      return {
        ...e,
        ingredientes: [...e.ingredientes, { id: `i-${e.siguienteId}`, ...r.data }],
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `Ingrediente añadido: ${r.data.nombre}.`),
      };
    }

    case "emergencia/cocinar": {
      // Elige el plato para hoy y lo cocina: se descuenta de la despensa y se puede deshacer.
      const elegido = reducir(e, { tipo: "menu/elegir", fecha: e.hoy, platoId: accion.platoId });
      if (elegido === e) return e;
      return reducir(elegido, {
        tipo: "cocinar",
        platoId: accion.platoId,
        raciones: racionesDelHogar(e),
      });
    }

    case "hogar/hoy":
      return e.hoy === accion.fecha ? e : { ...e, hoy: accion.fecha };

    case "menu/saltar":
      return {
        ...e,
        saltados: e.saltados.includes(accion.fecha)
          ? e.saltados.filter((f) => f !== accion.fecha)
          : [...e.saltados, accion.fecha],
        // Un día sin cena en casa no puede tener cena elegida.
        comidas: e.saltados.includes(accion.fecha)
          ? e.comidas
          : e.comidas.filter((c) => c.fecha !== accion.fecha),
      };

    case "menu/autocompletar": {
      // Rellena los días laborables sin cena (ni evento, ni saltados) con la mejor opción de cada
      // día, de uno en uno: cada elección condiciona las siguientes (no repetir, no mismo grupo).
      let actual = e;
      let rellenados = 0;
      for (const dia of diasDelMenu(e)) {
        const f = dia.fecha;
        if (diaSemanaIso(f) > 5 || e.saltados.includes(f) || e.eventos[f]) continue;
        if (actual.comidas.some((c) => c.fecha === f)) continue;
        const mejor = opcionesParaFecha(actual, f)[0];
        if (!mejor) continue;
        const siguiente = reducir(actual, {
          tipo: "menu/elegir",
          fecha: f,
          platoId: mejor.plato.id,
        });
        if (siguiente !== actual) rellenados++;
        actual = siguiente;
      }
      return {
        ...actual,
        siguienteId: actual.siguienteId + 1,
        aviso:
          rellenados > 0
            ? ok(
                actual,
                `He propuesto ${rellenados} ${rellenados === 1 ? "cena" : "cenas"}. Cambia las que quieras.`,
              )
            : error(actual, "No hay días sin cena que rellenar."),
      };
    }

    case "valorar": {
      const plato = e.platos.find((p) => p.id === accion.platoId);
      const persona = e.personas.find((p) => p.id === accion.personaId && p.activa);
      if (!plato || !persona || !Number.isInteger(accion.puntos)) return e;
      if (accion.puntos < 0 || accion.puntos > 5) return e;
      const delPlato = { ...(e.valoraciones[plato.id] ?? {}) };
      // Pulsar de nuevo la misma puntuación (o 0) la quita.
      if (accion.puntos === 0 || delPlato[persona.id] === accion.puntos)
        delete delPlato[persona.id];
      else delPlato[persona.id] = accion.puntos;
      const valores = Object.values(delPlato);
      const media =
        valores.length === 0
          ? null
          : redondear(valores.reduce((a, b) => a + b, 0) / valores.length, 2);
      return {
        ...e,
        valoraciones: { ...e.valoraciones, [plato.id]: delPlato },
        platos: e.platos.map((p) => (p.id === plato.id ? { ...p, valoracion: media } : p)),
      };
    }

    case "menu/horizonte":
      return { ...e, horizonte: accion.horizonte };

    case "cole/importar":
      return {
        ...e,
        colegio: { ...e.colegio, ...accion.dias },
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `Menú del cole guardado: ${Object.keys(accion.dias).length} días.`),
      };

    case "hogar/sustituir":
      // Lo guardado antes de existir la agenda no la trae: se parte de una lista vacía.
      return normalizar(accion.estado);

    case "aviso/error":
      return { ...e, siguienteId: e.siguienteId + 1, aviso: error(e, accion.texto) };

    case "cerrarAviso":
      return e.aviso === null ? e : { ...e, aviso: null };

    case "reparto/asignarResponsable":
      return {
        ...e,
        cargas: e.cargas.map((c) =>
          c.id === accion.cargaId ? { ...c, responsableId: accion.personaId } : c,
        ),
      };

    case "reparto/estadoTurno":
      return {
        ...e,
        turnos: e.turnos.map((t) =>
          t.cargaId === accion.cargaId && t.fecha === accion.fecha
            ? { ...t, estado: accion.estado }
            : t,
        ),
      };

    case "reparto/proponerRotacion": {
      // Lo ya hecho o saltado no se toca; se reparte solo lo pendiente.
      const cerrados = e.turnos.filter((t) => t.estado !== "pendiente");
      const hechas = new Set(cerrados.map((t) => `${t.cargaId}|${t.fecha}`));
      const propuesta = proponerRotacion({
        personas: e.personas,
        cargas: e.cargas,
        ocurrencias: e.ocurrencias.filter((o) => !hechas.has(`${o.cargaId}|${o.fecha}`)),
        turnosExistentes: cerrados,
      });
      return {
        ...e,
        turnos: [...cerrados, ...propuesta.turnos],
        siguienteId: e.siguienteId + 1,
        aviso: ok(e, `Rotación propuesta: ${propuesta.turnos.length} turnos repartidos.`),
      };
    }
  }
}
