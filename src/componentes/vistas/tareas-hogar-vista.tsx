"use client";

import Link from "next/link";
import { TareasHogar } from "@/componentes/tareas-hogar";

/**
 * Tareas del hogar (D-218): el gestor de lo que hay que hacer en casa. No es el «día de
 * zafarrancho» (las rutinas de cada persona, en «Por persona») ni los «pendientes sin fecha»
 * de Próximas (apuntes rápidos de «algún día»): aquí cada tarea lleva categoría, urgencia,
 * importancia y fecha, y la pantalla la ordena para vaciar la cabeza.
 */
export function TareasHogarVista() {
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold tracking-tight">
          Tareas del hogar <span aria-hidden="true">🧺</span>
        </h1>
        <p className="text-tinta-suave text-base">
          Todo lo que hay que hacer en casa, fuera de la cabeza: qué puedes avanzar, qué está en
          espera y qué ya está hecho.
        </p>
        <Link href="/fechas#sin-fecha" className="boton-suave w-fit">
          ¿Solo algo rápido y sin fecha? Pendientes sin fecha →
        </Link>
      </header>
      <TareasHogar />
    </div>
  );
}
