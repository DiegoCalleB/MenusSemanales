"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { accionesDeCaptura } from "@/aplicacion/captura";
import { reducir, type Accion, type EstadoHogar } from "@/aplicacion/estado";
import {
  DESTINO_CAPTURA,
  capturaDeRespaldo,
  destinosDeMovida,
  esGuardadoDirecto,
  itemEnDestino,
} from "@/dominio/captura-directa";
import {
  type ItemCaptura,
  type TipoCaptura,
  MAX_TEXTO_CAPTURA,
  TEXTO_TIPO_CAPTURA,
} from "@/dominio/ia-captura";
import { fechaLegible } from "@/aplicacion/buscar";
import { useHogar } from "./proveedor-hogar";
import { constructorVoz, nadie, problemaDeVoz } from "./voz";

type Fase = "escribir" | "pensando" | "revisar";

/** Lo que se acaba de apuntar sin revisión (D-220): qué era, dónde fue y qué se creó (para deshacer). */
interface Banda {
  item: ItemCaptura;
  ids: string[];
  yaEstaba: boolean;
}

function detalleDe(i: ItemCaptura, quien: string | null): string {
  const partes = [
    i.fecha
      ? `${fechaLegible(i.fecha)}${i.hasta ? ` – ${fechaLegible(i.hasta)}` : ""}${i.hora ? ` · ${i.hora}` : ""}`
      : "",
    quien ?? "",
    i.importante ? "⭐ importante" : "",
    i.repiteMeses
      ? `se repite cada ${i.repiteMeses === 12 ? "año" : `${i.repiteMeses} meses`}`
      : "",
  ].filter(Boolean);
  return partes.join(" · ");
}

/** La acción que quita lo creado en cada sitio (para Deshacer y para Mover a…). */
function accionDeBorrar(tipo: TipoCaptura, id: string): Accion {
  switch (tipo) {
    case "compra":
      return { tipo: "manual/borrar", id };
    case "evento":
      return { tipo: "agenda/borrar", id };
    case "papel":
      return { tipo: "vencimiento/borrar", id };
    case "pendiente":
      return { tipo: "pendiente/borrar", id };
  }
}

/** Los identificadores que hay en el sitio de un tipo de captura. */
function idsDe(e: EstadoHogar, tipo: TipoCaptura): string[] {
  switch (tipo) {
    case "compra":
      return e.manuales.map((m) => m.id);
    case "evento":
      return e.agenda.map((a) => a.id);
    case "papel":
      return e.vencimientos.map((v) => v.id);
    case "pendiente":
      return e.pendientes.map((p) => p.id);
  }
}

/**
 * Una sola caja para apuntarlo todo (D-178): se escribe o se dicta («pañales y leche, el jueves a las
 * seis pediatra de Alba, llamar al fontanero…») y la IA lo reparte en compra, citas, pendientes y
 * papeles. Desde D-220, si es una sola cosa se apunta al momento, con banda de «Apuntado» para
 * deshacer o moverla; si son varias, se elige antes como siempre. Y si la IA no responde, mandan
 * los lectores de siempre (agenda a mano y listas de Keep) por la misma vía.
 */
export function CapturaRapida({
  alTerminar,
  inicial = "",
}: {
  alTerminar: () => void;
  /** Lo que ya se escribió en la barra de la portada (D-188). */
  inicial?: string;
}) {
  const { estado, despachar } = useHogar();
  const [fase, setFase] = useState<Fase>("escribir");
  const [texto, setTexto] = useState(inicial);
  const [items, setItems] = useState<ItemCaptura[]>([]);
  const [elegidos, setElegidos] = useState<Set<number>>(new Set());
  const [problema, setProblema] = useState("");
  const [pasados, setPasados] = useState(0);
  const [sinIA, setSinIA] = useState(false);
  const [banda, setBanda] = useState<Banda | null>(null);
  const [moviendo, setMoviendo] = useState(false);
  const [problemaBanda, setProblemaBanda] = useState("");
  const [escuchando, setEscuchando] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);
  const temporizador = useRef<number | null>(null);
  const hayVoz = useSyncExternalStore(
    nadie,
    () => constructorVoz() !== null,
    () => false,
  );
  const personas = estado.personas.filter((p) => p.activa);

  useEffect(
    () => () => {
      if (temporizador.current !== null) window.clearTimeout(temporizador.current);
    },
    [],
  );

  function mostrarBanda(b: Banda) {
    setBanda(b);
    setMoviendo(false);
    setProblemaBanda("");
    if (temporizador.current !== null) window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => {
      setBanda(null);
      alTerminar();
    }, 8000);
  }

  function cerrarBanda() {
    if (temporizador.current !== null) window.clearTimeout(temporizador.current);
    temporizador.current = null;
    setBanda(null);
  }

  /**
   * Apunta una sola cosa sin revisión (D-220). Antes de despachar se prueba en seco con el
   * reductor: si no se puede (o ya estaba), no se toca nada que no sea de esta captura.
   */
  function guardarDirecto(item: ItemCaptura, deRespaldo: boolean) {
    const [accion] = accionesDeCaptura([item], estado.personas, () => crypto.randomUUID());
    if (!accion) return;
    const siguiente = reducir(estado, accion);
    if (siguiente.aviso?.tipo === "error") {
      // No se pudo guardar solo: pasa a la revisión, para corregirlo a mano.
      setItems([item]);
      setElegidos(new Set([0]));
      setSinIA(deRespaldo);
      setProblema(siguiente.aviso.texto);
      setFase("revisar");
      return;
    }
    despachar(accion);
    const antes = new Set(idsDe(estado, item.tipo));
    const ids = idsDe(siguiente, item.tipo).filter((id) => !antes.has(id));
    setTexto("");
    setProblema("");
    setFase("escribir");
    mostrarBanda({ item, ids, yaEstaba: ids.length === 0 });
  }

  function deshacer() {
    if (!banda) return;
    banda.ids.forEach((id) => despachar(accionDeBorrar(banda.item.tipo, id)));
    cerrarBanda();
    alTerminar();
  }

  function mover(destino: TipoCaptura) {
    if (!banda || banda.ids.length === 0) return;
    const nuevo = itemEnDestino(banda.item, destino);
    // Primero se prueba todo en seco (quitar de aquí y poner allí) y solo si vale, se despacha.
    let prueba = estado;
    for (const id of banda.ids) prueba = reducir(prueba, accionDeBorrar(banda.item.tipo, id));
    const [accion] = accionesDeCaptura([nuevo], estado.personas, () => crypto.randomUUID());
    if (!accion) return;
    const siguiente = reducir(prueba, accion);
    if (siguiente.aviso?.tipo === "error") {
      setProblemaBanda(siguiente.aviso.texto);
      return;
    }
    banda.ids.forEach((id) => despachar(accionDeBorrar(banda.item.tipo, id)));
    despachar(accion);
    const antes = new Set(idsDe(prueba, destino));
    const ids = idsDe(siguiente, destino).filter((id) => !antes.has(id));
    mostrarBanda({ item: nuevo, ids, yaEstaba: ids.length === 0 });
  }

  function aRevisar(lista: ItemCaptura[], deRespaldo: boolean, pasadosIA: number) {
    setItems(lista);
    setElegidos(new Set(lista.map((_, i) => i)));
    setPasados(pasadosIA);
    setSinIA(deRespaldo);
    setFase("revisar");
  }

  async function entender() {
    const t = texto.trim();
    if (t.length < 3) {
      setProblema("Escribe algo para apuntar.");
      return;
    }
    setProblema("");
    setSinIA(false);
    cerrarBanda();
    setFase("pensando");
    let lista: ItemCaptura[] | null = null;
    let pasadosIA = 0;
    try {
      const r = await fetch("/api/ia/captura", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto: t, personas: personas.map((p) => p.nombre) }),
      });
      if (r.ok) {
        const j = (await r.json().catch(() => null)) as {
          items?: ItemCaptura[];
          pasados?: number;
        } | null;
        if (j && Array.isArray(j.items)) {
          lista = j.items;
          pasadosIA = j.pasados ?? 0;
        }
      }
    } catch {
      lista = null;
    }
    if (lista !== null && lista.length > 0) {
      if (esGuardadoDirecto(lista) && pasadosIA === 0) {
        guardarDirecto(lista[0]!, false);
        return;
      }
      aRevisar(lista, false, pasadosIA);
      return;
    }
    if (lista !== null && pasadosIA > 0) {
      setProblema("Lo que has dicho ya pasó. Cuéntamelo con otra fecha.");
      setFase("escribir");
      return;
    }
    // La IA no ha podido (red, cuota, respuesta que no vale o nada que apuntar): sin IA, con los
    // lectores de siempre, y por la misma vía — directo si es una cosa, revisión si son varias.
    const respaldo = capturaDeRespaldo(t, estado.hoy);
    if (esGuardadoDirecto(respaldo)) {
      guardarDirecto(respaldo[0]!, true);
      return;
    }
    aRevisar(respaldo, true, 0);
  }

  function apuntar() {
    const indices = items.map((_, i) => i).filter((i) => elegidos.has(i));
    const acciones = accionesDeCaptura(
      indices.map((i) => items[i]!),
      estado.personas,
      () => crypto.randomUUID(),
    );
    let estadoPrueba = estado;
    let hechas = 0;
    const fallidos: number[] = [];
    let motivo = "";
    acciones.forEach((accion, k) => {
      const siguiente = reducir(estadoPrueba, accion);
      if (siguiente.aviso?.tipo === "error") {
        fallidos.push(indices[k]!);
        motivo ||= siguiente.aviso.texto;
        return;
      }
      despachar(accion);
      estadoPrueba = siguiente;
      hechas += 1;
    });
    if (fallidos.length > 0) {
      // Se quedan en la lista solo las que no se pudieron apuntar, para corregirlas o dejarlas.
      setProblema(`Apunté ${hechas} y no pude apuntar ${fallidos.length}: ${motivo}`);
      setItems(fallidos.map((i) => items[i]!));
      setElegidos(new Set(fallidos.map((_, k) => k)));
      return;
    }
    setTexto("");
    setItems([]);
    alTerminar();
  }

  function dictar() {
    const Voz = constructorVoz();
    if (!Voz) return;
    setProblema("");
    const r = new Voz();
    r.lang = "es-ES";
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      const dicho = e.results[0]?.[0]?.transcript ?? "";
      if (dicho.trim() !== "")
        setTexto((t) => `${t.trim()}${t.trim() ? ". " : ""}${dicho}`.slice(0, MAX_TEXTO_CAPTURA));
    };
    r.onerror = (e) => {
      setProblema(problemaDeVoz(e.error ?? ""));
      campo.current?.focus();
    };
    r.onend = () => setEscuchando(false);
    setEscuchando(true);
    try {
      r.start();
    } catch {
      setEscuchando(false);
    }
  }

  if (fase === "revisar") {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-base font-bold">Esto es lo que he entendido</p>
        {sinIA && (
          <p className="text-tinta-suave text-sm">
            Sin IA ahora: lo he repartido con las reglas de siempre —la fecha al principio y las
            listas, a la compra—.
          </p>
        )}
        <ul aria-label="Lo que se va a apuntar" className="flex flex-col gap-1">
          {items.map((i, n) => {
            const t = TEXTO_TIPO_CAPTURA[i.tipo];
            const quien = i.persona
              ? (personas.find((p) => p.nombre.toLowerCase() === i.persona?.toLowerCase())
                  ?.nombre ?? i.persona)
              : null;
            const d = detalleDe(i, quien);
            return (
              <li key={`${n}-${i.titulo}`}>
                <label className="border-borde bg-fondo flex min-h-11 items-start gap-3 rounded-2xl border p-2 text-base">
                  <input
                    type="checkbox"
                    className="mt-1 size-6 shrink-0 accent-[var(--marca)]"
                    checked={elegidos.has(n)}
                    onChange={() =>
                      setElegidos((s) => {
                        const nuevo = new Set(s);
                        if (nuevo.has(n)) nuevo.delete(n);
                        else nuevo.add(n);
                        return nuevo;
                      })
                    }
                  />
                  <span>
                    <span className="text-tinta-suave text-sm font-semibold">
                      <span aria-hidden="true">{t.emoji} </span>
                      {t.texto}
                    </span>
                    <strong className="block">{i.titulo}</strong>
                    {d && <span className="text-tinta-suave block text-sm">{d}</span>}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        {pasados > 0 && (
          <p className="text-tinta-suave text-sm">
            {pasados === 1
              ? "Había 1 cita que ya pasó y no la incluyo."
              : `Había ${pasados} citas que ya pasaron y no las incluyo.`}
          </p>
        )}
        {problema && (
          <p role="alert" className="bg-aviso-fondo text-aviso-texto rounded-2xl p-2 text-sm">
            {problema}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="boton" disabled={elegidos.size === 0} onClick={apuntar}>
            Apuntar {elegidos.size} {elegidos.size === 1 ? "cosa" : "cosas"}
          </button>
          <button
            type="button"
            className="boton-suave"
            onClick={() => {
              setFase("escribir");
              setProblema("");
            }}
          >
            ← Cambiar el texto
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {banda && (
        <div
          role="status"
          className="border-borde bg-fondo flex flex-col gap-2 rounded-2xl border p-3"
        >
          <p className="text-base font-bold">
            {banda.yaEstaba
              ? `Ya estaba en ${DESTINO_CAPTURA[banda.item.tipo]}: ${banda.item.titulo}`
              : `✓ Apuntado en ${DESTINO_CAPTURA[banda.item.tipo]}: ${banda.item.titulo}`}
          </p>
          {problemaBanda && (
            <p role="alert" className="bg-aviso-fondo text-aviso-texto rounded-2xl p-2 text-sm">
              {problemaBanda}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {!banda.yaEstaba && (
              <button type="button" className="boton-suave" onClick={deshacer}>
                Deshacer
              </button>
            )}
            {!banda.yaEstaba &&
              (moviendo ? (
                destinosDeMovida(banda.item).map((d) => (
                  <button
                    key={d}
                    type="button"
                    className="boton-suave"
                    onClick={() => mover(d)}
                  >
                    {TEXTO_TIPO_CAPTURA[d].emoji} {DESTINO_CAPTURA[d]}
                  </button>
                ))
              ) : (
                <button type="button" className="boton-suave" onClick={() => setMoviendo(true)}>
                  Mover a…
                </button>
              ))}
            <button
              type="button"
              className="boton"
              onClick={() => {
                cerrarBanda();
                alTerminar();
              }}
            >
              Hecho
            </button>
          </div>
        </div>
      )}
      <form
        className="flex flex-col gap-2"
        aria-label="Apuntar de todo"
        onSubmit={(e) => {
          e.preventDefault();
          void entender();
        }}
      >
        <label className="flex flex-col gap-1 text-base font-semibold">
          <span className="sr-only">Qué quieres apuntar</span>
          <textarea
            ref={campo}
            className="campo min-h-24 py-2"
            value={texto}
            maxLength={MAX_TEXTO_CAPTURA}
            disabled={fase === "pensando"}
            placeholder="Pañales y leche, el jueves a las seis pediatra de Alba, llamar al fontanero…"
            onChange={(e) => setTexto(e.target.value)}
          />
        </label>
        <p className="text-tinta-suave text-sm">
          Escribe o dicta lo que quieras, todo junto. Lo reparto entre compra, citas, pendientes y
          papeles: si es una sola cosa, se apunta al momento y puedes deshacerlo; si son varias,
          eliges qué se apunta.
        </p>
        {problema && (
          <p role="alert" className="bg-aviso-fondo text-aviso-texto rounded-2xl p-2 text-sm">
            {problema}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="boton" disabled={fase === "pensando"}>
            {fase === "pensando" ? "Pensando…" : "✨ Entender"}
          </button>
          {hayVoz && (
            <button
              type="button"
              className={escuchando ? "boton" : "boton-suave"}
              aria-pressed={escuchando}
              aria-label="Dictar por voz"
              disabled={fase === "pensando"}
              onClick={dictar}
            >
              <span aria-hidden="true">🎤</span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
