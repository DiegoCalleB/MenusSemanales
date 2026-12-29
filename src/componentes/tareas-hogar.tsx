"use client";

import { type FormEvent, useState } from "react";
import {
  CATEGORIAS_TAREA_HOGAR,
  ESTADOS_TAREA_HOGAR,
  MAX_ESPERA_TAREA_HOGAR,
  MAX_TITULO_TAREA_HOGAR,
  NIVELES_TAREA_HOGAR,
  TEXTO_CUADRANTE,
  type CategoriaTareaHogar,
  type EstadoTareaHogar,
  type NivelTareaHogar,
  type TareaHogar,
  cuadrante,
  emojiCategoria,
  filtrarTareasHogar,
  gruposLimpiezaMental,
  textoCategoria,
  textoCuando,
} from "@/dominio/tareas-hogar";
import { BotonEditar, Campo, Formulario, useGuardar } from "./editar";
import { useHogar } from "./proveedor-hogar";

/**
 * Tareas del hogar (D-218): la vista de limpieza mental. Arriba, lo que se puede avanzar
 * (lo vencido y lo de hoy primero); apartado, lo que está en espera y a qué se espera; y lo
 * hecho, para ver que la lista también se vacía. No es lo mismo que los «pendientes sin
 * fecha» de Próximas: aquello es apuntar rápido lo de «algún día»; esto lleva categoría,
 * urgencia, importancia y fecha.
 */
export function TareasHogar() {
  const { estado, despachar } = useHogar();
  const hoy = estado.hoy;
  const grupos = gruposLimpiezaMental(estado.tareasHogar, hoy);
  const [categoria, setCategoria] = useState<CategoriaTareaHogar | "todas">("todas");
  const [filtroEstado, setFiltroEstado] = useState<"abiertas" | "todas">("abiertas");
  const conFiltro = categoria !== "todas" || filtroEstado !== "abiertas";
  const avanzar = filtrarTareasHogar(grupos.avanzar, { categoria, estado: "abiertas" });
  const enEspera = filtrarTareasHogar(grupos.enEspera, { categoria, estado: "en-espera" });
  const hechas = filtrarTareasHogar(grupos.hechas, { categoria, estado: "hecha" });
  const sinTareas = estado.tareasHogar.length === 0;
  const vencidas = grupos.urgentesHoy.filter((t) => t.fecha !== null && t.fecha < hoy).length;
  const deHoy = grupos.urgentesHoy.length - vencidas;

  return (
    <div className="flex flex-col gap-4">
      <NuevaTareaHogar />

      <div className="flex flex-col gap-2">
        <div role="group" aria-label="Filtrar por categoría" className="flex flex-wrap gap-2">
          <button
            type="button"
            className={categoria === "todas" ? "boton" : "boton-suave"}
            aria-pressed={categoria === "todas"}
            onClick={() => setCategoria("todas")}
          >
            Todas
          </button>
          {CATEGORIAS_TAREA_HOGAR.map((c) => (
            <button
              key={c.id}
              type="button"
              className={categoria === c.id ? "boton" : "boton-suave"}
              aria-pressed={categoria === c.id}
              onClick={() => setCategoria(c.id)}
            >
              <span aria-hidden="true">{c.emoji} </span>
              {c.texto}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-2">
          {(
            [
              ["abiertas", "Sin hacer"],
              ["todas", "Con las hechas"],
            ] as const
          ).map(([id, texto]) => (
            <button
              key={id}
              type="button"
              className={filtroEstado === id ? "boton" : "boton-suave"}
              aria-pressed={filtroEstado === id}
              onClick={() => setFiltroEstado(id)}
            >
              {texto}
            </button>
          ))}
        </div>
      </div>

      <section aria-labelledby="th-avanzar" className="tarjeta flex flex-col gap-2">
        <h2 id="th-avanzar" className="text-lg font-extrabold">
          <span aria-hidden="true">🧠 </span>Puedes avanzar
          <span className="text-tinta-suave text-base font-medium"> · {avanzar.length}</span>
        </h2>
        {grupos.urgentesHoy.length > 0 && categoria === "todas" && (
          <p className="text-base" role="status">
            {vencidas > 0 && (
              <strong className="text-peligro-texto">
                {vencidas} vencida{vencidas === 1 ? "" : "s"}
                {deHoy > 0 ? " · " : ""}
              </strong>
            )}
            {deHoy > 0 && (
              <strong>
                {deHoy} de hoy
                {vencidas > 0 ? " · " : ""}
              </strong>
            )}{" "}
            van las primeras de la lista.
          </p>
        )}
        {avanzar.length === 0 ? (
          <p className="text-tinta-suave text-base">
            {conFiltro
              ? "Nada que avanzar con ese filtro."
              : sinTareas
                ? "Todavía no has apuntado ninguna tarea. Apunta la primera con el botón de arriba y la verás aquí, ordenada por lo que más prisa corre."
                : "Cabeza despejada: no hay nada esperando que lo hagas. 🎉"}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {avanzar.map((t) => (
              <FilaTareaHogar key={t.id} t={t} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="th-espera" className="tarjeta flex flex-col gap-2">
        <h2 id="th-espera" className="text-lg font-extrabold">
          <span aria-hidden="true">⏳ </span>En espera
          <span className="text-tinta-suave text-base font-medium"> · {enEspera.length}</span>
        </h2>
        <p className="text-tinta-suave text-base">
          No depende de ti ahora mismo: está apuntado a qué se espera, para que no te ocupe la
          cabeza.
        </p>
        {enEspera.length === 0 ? (
          <p className="text-tinta-suave text-base">Nada en espera.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {enEspera.map((t) => (
              <FilaTareaHogar key={t.id} t={t} />
            ))}
          </ul>
        )}
      </section>

      {(filtroEstado === "todas" || hechas.length > 0) && hechas.length > 0 && (
        <details className="tarjeta">
          <summary className="min-h-11 cursor-pointer text-base font-bold">
            Hechas ({hechas.length})
          </summary>
          <ul className="mt-2 flex flex-col gap-2">
            {hechas.map((t) => (
              <FilaTareaHogar key={t.id} t={t} />
            ))}
          </ul>
          <button
            type="button"
            className="boton-suave mt-2 w-fit"
            onClick={() => despachar({ tipo: "tarea-hogar/limpiar" })}
          >
            Borrar las hechas
          </button>
        </details>
      )}
    </div>
  );
}

function SelectorNivel({
  etiqueta,
  valor,
  alCambiar,
}: {
  etiqueta: string;
  valor: NivelTareaHogar;
  alCambiar: (n: NivelTareaHogar) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-base font-semibold">{etiqueta}</span>
      <div role="group" aria-label={etiqueta} className="flex flex-wrap gap-2">
        {NIVELES_TAREA_HOGAR.map((n) => (
          <button
            key={n.id}
            type="button"
            className={valor === n.id ? "boton" : "boton-suave"}
            aria-pressed={valor === n.id}
            onClick={() => alCambiar(n.id)}
          >
            {n.texto}
          </button>
        ))}
      </div>
    </div>
  );
}

function CamposTarea({
  autoFoco = false,
  titulo,
  setTitulo,
  categoria,
  setCategoria,
  urgencia,
  setUrgencia,
  importancia,
  setImportancia,
  fecha,
  setFecha,
  esperaA,
  setEsperaA,
}: {
  autoFoco?: boolean;
  titulo: string;
  setTitulo: (v: string) => void;
  categoria: CategoriaTareaHogar;
  setCategoria: (v: CategoriaTareaHogar) => void;
  urgencia: NivelTareaHogar;
  setUrgencia: (v: NivelTareaHogar) => void;
  importancia: NivelTareaHogar;
  setImportancia: (v: NivelTareaHogar) => void;
  fecha: string;
  setFecha: (v: string) => void;
  esperaA: string;
  setEsperaA: (v: string) => void;
}) {
  return (
    <>
      <Campo texto="¿Qué hay que hacer?">
        <input
          className="campo"
          value={titulo}
          autoFocus={autoFoco}
          maxLength={MAX_TITULO_TAREA_HOGAR}
          placeholder="Cambiar el filtro de la campana, pedir cita…"
          onChange={(e) => setTitulo(e.target.value)}
        />
      </Campo>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-base font-semibold">Categoría</span>
        <div role="group" aria-label="Categoría" className="flex flex-wrap gap-2">
          {CATEGORIAS_TAREA_HOGAR.map((c) => (
            <button
              key={c.id}
              type="button"
              className={categoria === c.id ? "boton" : "boton-suave"}
              aria-pressed={categoria === c.id}
              onClick={() => setCategoria(c.id)}
            >
              <span aria-hidden="true">{c.emoji} </span>
              {c.texto}
            </button>
          ))}
        </div>
      </div>
      <SelectorNivel etiqueta="Urgencia" valor={urgencia} alCambiar={setUrgencia} />
      <SelectorNivel etiqueta="Importancia" valor={importancia} alCambiar={setImportancia} />
      <Campo texto="Día (si tiene)">
        <input
          className="campo"
          type="date"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
        />
      </Campo>
      <Campo texto="Si queda en espera, ¿a qué o a quién? (opcional)">
        <input
          className="campo"
          value={esperaA}
          maxLength={MAX_ESPERA_TAREA_HOGAR}
          placeholder="A que conteste el casero, a que llegue el paquete…"
          onChange={(e) => setEsperaA(e.target.value)}
        />
      </Campo>
    </>
  );
}

function NuevaTareaHogar() {
  const guardar = useGuardar();
  const [abierta, setAbierta] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [categoria, setCategoria] = useState<CategoriaTareaHogar>("casa");
  const [urgencia, setUrgencia] = useState<NivelTareaHogar>("media");
  const [importancia, setImportancia] = useState<NivelTareaHogar>("media");
  const [fecha, setFecha] = useState("");
  const [esperaA, setEsperaA] = useState("");
  const [problema, setProblema] = useState("");

  function enviar(e: FormEvent) {
    e.preventDefault();
    const motivo = guardar({
      tipo: "tarea-hogar/guardar",
      titulo,
      categoria,
      urgencia,
      importancia,
      fecha: fecha === "" ? null : fecha,
      esperaA,
      idBase: crypto.randomUUID(),
    });
    setProblema(motivo ?? "");
    if (!motivo) {
      setTitulo("");
      setFecha("");
      setEsperaA("");
      setAbierta(false);
    }
  }

  if (!abierta) {
    return (
      <button type="button" className="boton w-fit" onClick={() => setAbierta(true)}>
        ＋ Apuntar una tarea
      </button>
    );
  }

  return (
    <form
      onSubmit={enviar}
      noValidate
      aria-label="Apuntar una tarea del hogar"
      className="border-borde bg-superficie flex flex-col gap-3 rounded-2xl border p-3"
    >
      <CamposTarea
        autoFoco
        titulo={titulo}
        setTitulo={setTitulo}
        categoria={categoria}
        setCategoria={setCategoria}
        urgencia={urgencia}
        setUrgencia={setUrgencia}
        importancia={importancia}
        setImportancia={setImportancia}
        fecha={fecha}
        setFecha={setFecha}
        esperaA={esperaA}
        setEsperaA={setEsperaA}
      />
      {problema && (
        <p role="alert" className="bg-aviso-fondo text-aviso-texto rounded-2xl p-2 text-sm">
          {problema}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="boton w-fit">
          ＋ Apuntar
        </button>
        <button type="button" className="boton-suave w-fit" onClick={() => setAbierta(false)}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function FilaTareaHogar({ t }: { t: TareaHogar }) {
  const { estado, despachar } = useHogar();
  const guardar = useGuardar();
  const [modo, setModo] = useState<"ver" | "editar" | "quitar">("ver");
  const hecha = t.estado === "hecha";
  const cuando = textoCuando(t, estado.hoy);
  const vencida = !hecha && t.fecha !== null && t.fecha < estado.hoy;
  const esHoy = !hecha && t.fecha !== null && t.fecha === estado.hoy;
  const colorFila = vencida
    ? "bg-peligro-fondo border-transparent"
    : esHoy
      ? "bg-aviso-fondo border-transparent"
      : "bg-fondo border-borde";

  if (modo === "editar") {
    return (
      <li>
        <EditarTareaHogar t={t} alCerrar={() => setModo("ver")} />
      </li>
    );
  }
  return (
    <li className={`flex flex-col gap-1 rounded-2xl border p-1.5 ${colorFila}`}>
      <div className="flex items-center gap-2">
        <p
          className={`min-w-0 flex-1 px-1 text-base ${hecha ? "text-tinta-suave line-through" : ""}`}
        >
          <span aria-hidden="true">{emojiCategoria(t.categoria)} </span>
          <strong>{t.titulo}</strong>
          <span className="text-tinta-suave block text-sm">
            {textoCategoria(t.categoria)} · {cuando}
            {vencida && <span className="text-peligro-texto font-bold"> · vencida</span>}
            {!hecha && (
              <>
                {" "}
                · urgencia {t.urgencia} · importancia {t.importancia} ·{" "}
                {TEXTO_CUADRANTE[cuadrante(t)]}
              </>
            )}
            {t.estado === "en-espera" && <> · en espera{t.esperaA ? `: ${t.esperaA}` : ""}</>}
            {t.estado === "en-curso" && <> · en curso</>}
            {hecha && <> · hecha</>}
          </span>
        </p>
        {!hecha && (
          <span className="flex shrink-0 gap-1">
            <BotonEditar nombre={t.titulo} alPulsar={() => setModo("editar")} />
            <button
              type="button"
              className="boton-icono"
              aria-label={`Quitar ${t.titulo}`}
              title="Quitar"
              onClick={() => setModo("quitar")}
            >
              <span aria-hidden="true">🗑️</span>
            </button>
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 px-1 pb-1">
        <label className="sr-only" htmlFor={`estado-${t.id}`}>
          Estado de {t.titulo}
        </label>
        <select
          id={`estado-${t.id}`}
          className="campo w-fit"
          value={t.estado}
          onChange={(e) =>
            despachar({
              tipo: "tarea-hogar/estado",
              id: t.id,
              estado: e.target.value as EstadoTareaHogar,
            })
          }
        >
          {ESTADOS_TAREA_HOGAR.map((e) => (
            <option key={e.id} value={e.id}>
              {e.texto}
            </option>
          ))}
        </select>
        {hecha && (
          <button
            type="button"
            className="boton-suave"
            onClick={() => guardar({ tipo: "tarea-hogar/borrar", id: t.id })}
          >
            Quitar
          </button>
        )}
      </div>
      {modo === "quitar" && (
        <div
          className="flex flex-wrap items-center gap-2 px-1 pb-1"
          role="group"
          aria-label={`¿Quitar ${t.titulo}?`}
        >
          <span className="text-sm font-semibold">¿Quitarla sin hacerla?</span>
          <button
            type="button"
            className="boton"
            onClick={() => guardar({ tipo: "tarea-hogar/borrar", id: t.id })}
          >
            Sí, quitar
          </button>
          <button type="button" className="boton-suave" onClick={() => setModo("ver")}>
            No
          </button>
        </div>
      )}
    </li>
  );
}

function EditarTareaHogar({ t, alCerrar }: { t: TareaHogar; alCerrar: () => void }) {
  const guardar = useGuardar();
  const [titulo, setTitulo] = useState(t.titulo);
  const [categoria, setCategoria] = useState<CategoriaTareaHogar>(t.categoria);
  const [urgencia, setUrgencia] = useState<NivelTareaHogar>(t.urgencia);
  const [importancia, setImportancia] = useState<NivelTareaHogar>(t.importancia);
  const [fecha, setFecha] = useState(t.fecha ?? "");
  const [esperaA, setEsperaA] = useState(t.esperaA);
  return (
    <Formulario
      nombre={`Editar ${t.titulo}`}
      alCerrar={alCerrar}
      alGuardar={() =>
        guardar({
          tipo: "tarea-hogar/guardar",
          id: t.id,
          titulo,
          categoria,
          urgencia,
          importancia,
          fecha: fecha === "" ? null : fecha,
          esperaA,
        })
      }
    >
      <CamposTarea
        titulo={titulo}
        setTitulo={setTitulo}
        categoria={categoria}
        setCategoria={setCategoria}
        urgencia={urgencia}
        setUrgencia={setUrgencia}
        importancia={importancia}
        setImportancia={setImportancia}
        fecha={fecha}
        setFecha={setFecha}
        esperaA={esperaA}
        setEsperaA={setEsperaA}
      />
    </Formulario>
  );
}
