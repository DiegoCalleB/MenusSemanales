import type { Metadata } from "next";
import { TareasHogarVista } from "@/componentes/vistas/tareas-hogar-vista";

export const metadata: Metadata = { title: "Tareas del hogar" };

export default function PaginaTareasHogar() {
  return <TareasHogarVista />;
}
