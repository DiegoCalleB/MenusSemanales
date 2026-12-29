import type { ComponentType, SVGProps } from "react";
import { IconoAgenda, IconoCasa, IconoHoy, IconoMenu, IconoOpciones } from "./iconos";

/**
 * La estructura de la app en cuatro pilares más «Más» (D-081, plan de reorganización): cada uno
 * responde a una pregunta y agrupa las pantallas que ya existían. Las URL no cambian.
 */
export interface Pestana {
  href: string;
  texto: string;
}
export interface Pilar {
  id: "hoy" | "comer" | "casa" | "fechas" | "mas";
  texto: string;
  /** Adónde lleva el botón del pilar. */
  href: string;
  Icono: ComponentType<SVGProps<SVGSVGElement>>;
  /** Pantallas del pilar (vacío: no lleva pestañas). */
  pestanas: readonly Pestana[];
}

export const PILARES: readonly Pilar[] = [
  { id: "hoy", texto: "Hoy", href: "/", Icono: IconoHoy, pestanas: [] },
  {
    id: "comer",
    texto: "Comer",
    href: "/menu",
    Icono: IconoMenu,
    pestanas: [
      { href: "/menu", texto: "Cena" },
      { href: "/menu/cole", texto: "Cole" },
      { href: "/compra", texto: "Compra" },
      { href: "/despensa", texto: "Despensa" },
      { href: "/menu/platos", texto: "Platos" },
    ],
  },
  {
    id: "casa",
    texto: "Casa",
    href: "/casa",
    Icono: IconoCasa,
    pestanas: [
      { href: "/casa", texto: "Recurrente" },
      { href: "/tareas", texto: "Por persona" },
      { href: "/tareas-hogar", texto: "Tareas hogar" },
      { href: "/mochila", texto: "Mochila" },
      { href: "/medicacion", texto: "Medicación" },
      { href: "/reparto", texto: "Reparto" },
    ],
  },
  {
    id: "fechas",
    texto: "Fechas",
    href: "/fechas",
    Icono: IconoAgenda,
    pestanas: [
      { href: "/fechas", texto: "Próximas" },
      { href: "/calendario", texto: "Calendario" },
      { href: "/cumples", texto: "Cumples" },
      { href: "/barrio", texto: "Barrio" },
      { href: "/papeles", texto: "Papeles" },
    ],
  },
  {
    id: "mas",
    texto: "Más",
    href: "/cuenta",
    Icono: IconoOpciones,
    pestanas: [
      { href: "/cuenta", texto: "Cuenta" },
      { href: "/personas", texto: "Familia" },
      { href: "/yo", texto: "Yo" },
      { href: "/compartir", texto: "Enviar" },
    ],
  },
];

/** Pantallas que cuelgan de otra pestaña (D-206): lo personal está en «Yo». */
const DENTRO_DE: Record<string, string> = {
  "/objetivos": "/yo",
  "/notas": "/yo",
  "/avisos": "/yo",
};

/** Las pestañas del laboratorio (D-206): solo se ven con él encendido. */
export const PESTANAS_LABORATORIO = ["/barrio", "/reparto"] as const;

/**
 * Los pilares tal como los ve cada uno (D-206): sin «Yo» en modo familia y sin las pestañas del
 * laboratorio si está apagado.
 */
export function pilaresPara(modo: "familia" | "completo", laboratorio: boolean): Pilar[] {
  return PILARES.map((p) => ({
    ...p,
    pestanas: p.pestanas.filter(
      (t) =>
        !(modo === "familia" && t.href === "/yo") &&
        !(!laboratorio && (PESTANAS_LABORATORIO as readonly string[]).includes(t.href)),
    ),
  }));
}

const coincide = (ruta: string, href: string) =>
  href === "/" ? ruta === "/" : ruta === href || ruta.startsWith(`${href}/`);

/** A qué pilar pertenece una ruta (la portada es «Hoy»). */
export function pilarDe(ruta: string, pilares: readonly Pilar[] = PILARES): Pilar | null {
  const base = Object.entries(DENTRO_DE).find(([r]) => coincide(ruta, r))?.[1];
  if (base) return pilarDe(base, pilares);
  if (ruta === "/") return pilares[0] ?? null;
  // «Llego tarde» ya no es una pestaña (se llega desde la portada y desde Cena), pero sigue siendo de Comer.
  if (ruta === "/menu/emergencia") return pilares.find((p) => p.id === "comer") ?? null;
  // Lo compartido desde otra app acaba en fechas; el plan de la semana es de «Hoy».
  if (ruta === "/compartido") return pilares.find((p) => p.id === "fechas") ?? null;
  if (ruta === "/semana") return pilares[0] ?? null;
  return (
    pilares.find((p) => p.pestanas.some((t) => coincide(ruta, t.href))) ??
    // Una pestaña escondida (laboratorio, «Yo» en modo familia) sigue siendo de su pilar.
    PILARES.find((p) => p.pestanas.some((t) => coincide(ruta, t.href))) ??
    null
  );
}

/** La pestaña que está abierta: la de ruta más específica (/menu/cole gana a /menu). */
export function pestanaActiva(pilar: Pilar, ruta: string): Pestana | null {
  const base = Object.entries(DENTRO_DE).find(([r]) => coincide(ruta, r))?.[1];
  if (base) return pestanaActiva(pilar, base);
  return (
    pilar.pestanas
      .filter((t) => coincide(ruta, t.href))
      .sort((a, b) => b.href.length - a.href.length)[0] ?? null
  );
}
