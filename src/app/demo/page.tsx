import type { Metadata } from "next";
import {
  compraDemoPublica,
  equilibrioDemoPublica,
  estadoDemoPublica,
  FECHAS_DEMO_PUBLICA,
  semanaDemoPublica,
  tareasDemoPublica,
} from "@/aplicacion/datos-demo-publica";
import type { EstadoEquilibrio } from "@/dominio/equilibrio";
import { diaSemanaIso } from "@/dominio/fechas";
import { emojiCategoria, textoCategoria, textoCuando } from "@/dominio/tareas-hogar";

export const metadata: Metadata = {
  title: "Demo",
  description:
    "Demostración pública de ¡Hecho! con datos ficticios: menú semanal, fechas y tareas del hogar.",
  robots: { index: false, follow: false },
};

const DIAS: readonly string[] = [
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
  "domingo",
];
const MESES: readonly string[] = [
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

function fechaLarga(iso: string): string {
  const partes = iso.split("-").map(Number);
  const dia = DIAS[diaSemanaIso(iso) - 1] ?? "";
  return `${dia} ${partes[2]} de ${MESES[(partes[1] ?? 1) - 1] ?? ""}`;
}

const TEXTO_ESTADO: Record<EstadoEquilibrio, string> = {
  falta: "todavía falta",
  bien: "vamos bien",
  completo: "completo",
};

const CLASE_ESTADO: Record<EstadoEquilibrio, string> = {
  falta: "bg-suave-2",
  bien: "bg-suave-3",
  completo: "bg-suave-1",
};

/**
 * Demo pública de ¡Hecho! (D-219): sin cuenta, sin nube y sin una sola escritura.
 *
 * Es un componente de servidor que pinta el estado ficticio de `datos-demo-publica` con la
 * lógica de dominio de la propia app. No monta el proveedor del hogar ni toca Supabase: no hay
 * nada que guardar ni ningún dato real que se pueda filtrar. La app de verdad sigue siendo
 * privada; esto es el escaparate.
 */
export default function PaginaDemo() {
  const estado = estadoDemoPublica();
  const semana = semanaDemoPublica(estado);
  const equilibrio = equilibrioDemoPublica(estado);
  const tareas = tareasDemoPublica(estado);
  const compra = compraDemoPublica(estado);

  return (
    <div className="bg-fondo text-tinta min-h-dvh">
      <p className="bg-marca text-sobre-marca sticky top-0 z-30 px-4 py-2.5 text-center text-sm font-bold">
        Modo demo · datos ficticios, solo lectura
      </p>

      <div className="mx-auto w-full max-w-3xl px-4 pt-6 pb-16">
        <header className="flex flex-col gap-3">
          <p className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="bg-suave-1 flex size-11 items-center justify-center rounded-2xl text-2xl"
            >
              ✅
            </span>
            <span className="text-marca text-2xl font-extrabold tracking-tight">¡Hecho!</span>
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight">El hogar, sin carga mental</h1>
          <p className="text-tinta-suave text-base">
            Esto es ¡Hecho! por dentro, con la familia inventada de la demo —la familia Ortega—:
            el menú de la semana se decide sabiendo lo que comen en el cole, las fechas están a
            la vista y las tareas de casa dejan de ocupar la cabeza. La app real es privada; esta
            demo no guarda nada ni se conecta a ninguna cuenta.
          </p>
          <nav aria-label="Secciones de la demo" className="flex flex-wrap gap-2 pt-1">
            {[
              ["#semana", "Semana"],
              ["#fechas", "Fechas"],
              ["#tareas", "Tareas del hogar"],
              ["#compra", "La compra"],
            ].map(([href, texto]) => (
              <a
                key={href}
                href={href}
                className="bg-superficie text-tinta inline-flex min-h-11 items-center rounded-full px-4 text-sm font-bold shadow-sm"
              >
                {texto}
              </a>
            ))}
          </nav>
        </header>

        <section id="semana" aria-labelledby="titulo-semana" className="scroll-mt-20 pt-10">
          <h2 id="titulo-semana" className="text-2xl font-extrabold tracking-tight">
            La semana, resuelta
          </h2>
          <p className="text-tinta-suave pt-1 text-base">
            El cole ya ha puesto su menú; la cena de casa completa lo que falta, sin repetir lo
            que ya han comido.
          </p>

          <ul aria-label="Equilibrio de la semana" className="flex flex-wrap gap-2 pt-4">
            {equilibrio.map((g) => (
              <li
                key={g.grupo}
                className={`${CLASE_ESTADO[g.estado]} rounded-full px-3.5 py-2 text-sm font-semibold`}
              >
                {g.nombre}: {g.n} de {g.min}–{g.max} · {TEXTO_ESTADO[g.estado]}
              </li>
            ))}
          </ul>

          <ol className="flex flex-col gap-3 pt-4">
            {semana.map((d) => (
              <li key={d.fecha} className="tarjeta flex flex-col gap-1.5">
                <p className="text-base font-extrabold capitalize">{d.nombreDia}</p>
                {d.cole ? (
                  <p className="text-base">
                    <span aria-hidden="true">🏫 </span>
                    En el cole: {d.cole.primero}
                    {d.cole.segundo ? ` y ${d.cole.segundo.toLowerCase()}` : ""}
                    {d.cole.postre ? ` · Postre: ${d.cole.postre.toLowerCase()}` : ""}
                  </p>
                ) : (
                  <p className="text-tinta-suave text-base">Sin menú del cole este día.</p>
                )}
                {d.cena ? (
                  <p className="text-base">
                    <span aria-hidden="true">🍽️ </span>
                    Cena en casa: {d.cena}
                  </p>
                ) : (
                  <p className="text-tinta-suave text-base">Cena aún sin decidir.</p>
                )}
              </li>
            ))}
          </ol>
        </section>

        <section id="fechas" aria-labelledby="titulo-fechas" className="scroll-mt-20 pt-10">
          <h2 id="titulo-fechas" className="text-2xl font-extrabold tracking-tight">
            Fechas a la vista
          </h2>
          <p className="text-tinta-suave pt-1 text-base">
            Todo lo que viene, apuntado una vez y visible para toda la familia.
          </p>
          <ol className="flex flex-col gap-3 pt-4">
            {FECHAS_DEMO_PUBLICA.map((f) => (
              <li key={f.id} className="tarjeta flex flex-col gap-1">
                <p className="text-marca text-sm font-bold capitalize">
                  {fechaLarga(f.fecha)}
                  {f.hora ? ` · ${f.hora}` : ""}
                </p>
                <p className="text-base font-semibold">{f.titulo}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="tareas" aria-labelledby="titulo-tareas" className="scroll-mt-20 pt-10">
          <h2 id="titulo-tareas" className="text-2xl font-extrabold tracking-tight">
            Tareas del hogar
          </h2>
          <p className="text-tinta-suave pt-1 text-base">
            Lo que hay que hacer en casa, con la urgencia y la importancia por separado: la vista
            para vaciar la cabeza.
          </p>

          <h3 className="pt-5 text-lg font-extrabold">Puedes avanzar</h3>
          <ol className="flex flex-col gap-3 pt-3">
            {tareas.avanzar.map((t) => (
              <li key={t.id} className="tarjeta flex flex-col gap-1">
                <p className="text-base font-semibold">
                  <span aria-hidden="true">{emojiCategoria(t.categoria)} </span>
                  {t.titulo}
                </p>
                <p className="text-tinta-suave text-sm">
                  {textoCategoria(t.categoria)} · {textoCuando(t, estado.hoy)} · urgencia{" "}
                  {t.urgencia}, importancia {t.importancia}
                  {t.estado === "en-curso" ? " · en curso" : ""}
                </p>
              </li>
            ))}
          </ol>

          {tareas.enEspera.length > 0 && (
            <>
              <h3 className="pt-5 text-lg font-extrabold">En espera</h3>
              <ol className="flex flex-col gap-3 pt-3">
                {tareas.enEspera.map((t) => (
                  <li key={t.id} className="tarjeta flex flex-col gap-1">
                    <p className="text-base font-semibold">
                      <span aria-hidden="true">{emojiCategoria(t.categoria)} </span>
                      {t.titulo}
                    </p>
                    <p className="text-tinta-suave text-sm">
                      Esperando {t.esperaA ? `a ${t.esperaA}` : "a que se pueda"}: no ocupa la
                      cabeza, pero no se pierde.
                    </p>
                  </li>
                ))}
              </ol>
            </>
          )}

          {tareas.hechas.length > 0 && (
            <>
              <h3 className="pt-5 text-lg font-extrabold">Ya hecho</h3>
              <ol className="flex flex-col gap-3 pt-3">
                {tareas.hechas.map((t) => (
                  <li key={t.id} className="tarjeta flex flex-col gap-1">
                    <p className="text-base font-semibold">
                      <span aria-hidden="true">✅ </span>
                      {t.titulo}
                    </p>
                    <p className="text-tinta-suave text-sm">{textoCategoria(t.categoria)}</p>
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>

        <section id="compra" aria-labelledby="titulo-compra" className="scroll-mt-20 pt-10">
          <h2 id="titulo-compra" className="text-2xl font-extrabold tracking-tight">
            La compra
          </h2>
          <p className="text-tinta-suave pt-1 text-base">
            La lista sale sola del menú y de la despensa: lo que baja del mínimo, entra.
          </p>
          <ol className="flex flex-col gap-3 pt-4">
            {compra.map((c) => (
              <li key={c.nombre} className="tarjeta flex flex-col gap-1">
                <p className="text-base font-semibold">
                  <span aria-hidden="true">🛒 </span>
                  {c.nombre}
                </p>
                <p className="text-tinta-suave text-sm">{c.detalle}</p>
              </li>
            ))}
          </ol>
        </section>

        <footer className="text-tinta-suave pt-12 text-sm">
          <p>
            Demostración con datos ficticios de la familia Ortega. ¡Hecho! es la app privada de
            una familia real: sin cuentas para visitas, sin registro y sin guardar nada de lo que
            se ve aquí.
          </p>
        </footer>
      </div>
    </div>
  );
}
