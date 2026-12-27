# Pruebas unitarias: estado y huecos (2026-12-27)

Auditoría de la suite unitaria (Vitest, `src/**/*.test.ts`) y cierre de los huecos de lógica
crítica que quedaban en la capa de aplicación. La CI ya ejecutaba la suite en cada push y PR
(`pnpm test:coverage`, con umbrales del 90 % para `src/dominio`): no hizo falta tocar ningún
workflow.

## Foto antes y después

|                          | Antes   | Después |
| ------------------------ | ------- | ------- |
| Ficheros de test         | 134     | 138     |
| Tests                    | 1.254   | 1.302   |
| Cobertura total (líneas) | 95,78 % | 97,24 % |

Ejecutado en local contra el código real de `main` (SHA `932056b`), con `pnpm install
--frozen-lockfile`, `pnpm test:coverage`, `pnpm typecheck`, `pnpm lint` y `pnpm format:check`
sobre los ficheros tocados: todo en verde.

## Qué se ha cubierto

- **`src/aplicacion/buscar.ts`** (estaba al ~8 %; ahora 100 % de líneas): `fechaLegible` y
  `elementosBuscables` enteros — citas (con rango y último día), fechas señaladas, cumpleaños
  (próxima fecha, también al año siguiente), papeles (hechos fuera, de quién son, vencidos),
  pendientes, planes del barrio, casa, tareas, mochila, platos (búsqueda por ingredientes),
  la **desduplicación de la compra** entre lo apuntado a mano y lo que pide el menú (sin mirar
  mayúsculas; si lo de mano se compra, lo del menú vuelve), la despensa (lo de un ingrediente
  borrado se salta) y la garantía de privacidad: **la medicación y las ideas de regalo no
  aparecen en el buscador**.
- **`src/aplicacion/avisos.ts`** (76 % → 100 % de líneas): el mapeo `entradaDeEstado` campo a
  campo (cena de hoy/mañana, mañana sin cena por día saltado, comida de hoy, días con cena sin
  repetir, citas intactas, nombre de la mochila con cadena vacía si la persona ya no está, y los
  cumpleaños reducidos a nombre/día/mes: ni ideas ni estado del regalo llegan a los avisos).
- **`src/aplicacion/compartir.ts`** (71 % → 98,8 % de sentencias): `seccionesDeCompra` en su parte de
  lo apuntado a mano — clasificación por nombre si no hay categoría, la categoría manda si la
  hay, lo comprado no sale, y la fusión con la sección automática del mismo nombre sin
  duplicarla.
- **`src/aplicacion/semana.ts`**: `planDeLaSemana` en lo que faltaba — «llevar» por día,
  cumpleaños con id, lo de la casa atrasado que sale el primer día, comida del mediodía, orden
  de citas por hora (sin hora, primero) y `porComprar`/`propuestasCompra`; y `textoDelPlan` con
  evento, día sin cole, cumple, comida, cena y casa.
- **`src/aplicacion/preguntar.ts`**: la sección de la casa en el contexto para la IA (atrasada /
  toca hoy / toca en N días), la de la mochila (día suelto con fecha y semanal con días), los
  planes del barrio (fuera las series, lo pasado y lo de más de 3 semanas), `hoyLegible`, y el
  **corte por secciones enteras** al llegar a `MAX_CONTEXTO` (una sección que no cabe no entra
  ni ella ni las siguientes, y el texto nunca acaba a mitad de línea).
- **`src/dominio/momento.ts`** (sin test propio): los bordes de hora de `momentoDeHora`
  (4/13/20), `esMomento` y que `SUBEN` no repite tarjetas.
- **`src/infraestructura/env.ts`**: `envPublico()` lee las variables una sola vez y cachea
  (cambiar el entorno después no cambia lo leído).

## Comportamientos peculiares fijados por test (a confirmar si son intencionados)

1. **Pendiente de una persona que ya no está** (`buscar.ts`): el detalle queda
   `"de ayer · "` — con el separador colgando y sin nombre. Lo mismo pasa en tareas
   (`" · cada día"` cuando la persona no existe). En la mochila de los avisos, en cambio, el
   mismo caso se resuelve con cadena vacía y sin separador.
2. **Plato con un ingrediente borrado** (`buscar.ts`): el ingrediente aporta un hueco vacío al
   `extra` del buscable (p. ej. `"Pasta "` con espacio final, o doble espacio en medio).
3. **`seccionesDeCompra` siempre devuelve `manuales: []`**: calcula el mapa de artículos
   manuales, lo fusiona en las secciones… y el campo `manuales` de la respuesta vuelve vacío
   siempre. Si la interfaz lo espera para algo, hoy recibe una lista vacía aunque haya
   artículos de mano en las secciones.

## Huecos que quedan (conscientes)

- `src/aplicacion/preguntar.ts` conserva líneas sin cubrir en las secciones de familia, cenas
  con comedor del cole y ordenación de citas/cumpleaños (cubiertas solo en parte por los tests
  de humo anteriores). Sin riesgo conocido: son formato del mismo estilo que lo ya fijado.
- `src/aplicacion/tablas.ts` (80 % de líneas) y el resto de adaptadores de infraestructura
  (`supabase/nube-*.ts`, `avisos/claves.ts`, `ia/acceso.ts`…) no tienen test propio: son
  adaptadores finos contra servicios externos; su lógica compartida vive en el dominio, que sí
  está por encima del 96 %.
- `src/aplicacion/almacen.ts` es solo la interfaz `AlmacenHogar` (sin código que ejecutar):
  sus implementaciones (`infraestructura/almacen-local.ts`) sí tienen test.

## Hallazgos

Ningún bug nuevo. Los tres comportamientos de arriba son cosméticos o de contrato interno, no
rompen nada visible; quedan fijados por test para que, si se corrigen, el cambio sea una
decisión y no un accidente.
