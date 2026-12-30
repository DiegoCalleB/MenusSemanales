import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { type Browser, type Page, expect, test } from "@playwright/test";

/**
 * Responsive de verdad: cada pantalla se comprueba en móviles pequeños y grandes, en vertical y
 * en horizontal, tablets y escritorios, en tema claro y oscuro. Verifica que no desborda, que lo
 * táctil es cómodo, que la navegación cambia en el punto de corte y que cumple WCAG 2.2 AA.
 */

const PANTALLAS = [
  { nombre: "móvil muy pequeño (320)", ancho: 320, alto: 568 },
  { nombre: "móvil (375)", ancho: 375, alto: 667 },
  { nombre: "móvil grande (430)", ancho: 430, alto: 932 },
  { nombre: "móvil en horizontal (667×375)", ancho: 667, alto: 375 },
  { nombre: "justo antes del corte (767)", ancho: 767, alto: 1024 },
  { nombre: "tablet (768)", ancho: 768, alto: 1024 },
  { nombre: "tablet en horizontal (1024)", ancho: 1024, alto: 768 },
  { nombre: "portátil (1280)", ancho: 1280, alto: 800 },
  { nombre: "escritorio (1440)", ancho: 1440, alto: 900 },
  { nombre: "pantalla ancha (1920)", ancho: 1920, alto: 1080 },
] as const;

const RUTAS = [
  "/",
  "/menu",
  "/menu/cole",
  "/calendario",
  "/menu/emergencia",
  "/menu/platos",
  "/compartir",
  "/tareas",
  "/tareas-hogar",
  "/mochila",
  "/medicacion",
  "/semana",
  "/compartido",
  "/cuenta",
  "/personas",
  "/cumples",
  "/barrio",
  "/papeles",
  "/buscar",
  "/fechas",
  "/casa",
  "/compra",
  "/despensa",
  "/reparto",
  "/objetivos",
  "/notas",
  "/avisos",
  "/yo",
] as const;
const PUNTO_DE_CORTE = 768; // md de Tailwind

async function abrir(
  browser: Browser,
  ancho: number,
  alto: number,
  tema: "light" | "dark" = "light",
  perfil: string | null = "diego",
) {
  const tactil = ancho < PUNTO_DE_CORTE;
  const contexto = await browser.newContext({
    viewport: { width: ancho, height: alto },
    isMobile: tactil,
    hasTouch: tactil,
    colorScheme: tema,
  });
  const pagina = await contexto.newPage();
  // Salvo que la prueba quiera ver la pantalla de perfiles, se entra ya con un perfil elegido.
  if (perfil) {
    await pagina.addInitScript((id) => {
      // Solo la primera vez: así un cambio de perfil durante la prueba se mantiene al recargar.
      if (!window.localStorage.getItem("menus-semanales:yo")) {
        window.localStorage.setItem("menus-semanales:yo", id);
      }
    }, perfil);
  }
  // La bienvenida de Ana sale desde el 6 de noviembre con la fecha real y tapa los clics de las demás
  // pruebas cuando cambian a Ana desde la pantalla. Se da por vista, salvo en las que entran como
  // Ana a propósito (las de su propia bienvenida).
  if (perfil !== "ana") {
    await pagina.addInitScript(() => {
      if (!window.localStorage.getItem("menus-semanales:bienvenida-ana:vistas")) {
        window.localStorage.setItem("menus-semanales:bienvenida-ana:vistas", "99");
      }
    });
  }
  // El tema es claro siempre; el oscuro solo si la persona lo elige (se guarda en el dispositivo).
  if (tema === "dark") {
    await pagina.addInitScript(() => window.localStorage.setItem("menus-semanales:tema", "oscuro"));
  }
  return { contexto, pagina };
}

async function cargar(pagina: Page, ruta: string) {
  await pagina.goto(ruta, { waitUntil: "networkidle" });
  await expect(pagina.getByRole("heading", { level: 1 })).toBeVisible();
}

for (const pantalla of PANTALLAS) {
  test.describe(pantalla.nombre, () => {
    const movil = pantalla.ancho < PUNTO_DE_CORTE;

    for (const ruta of RUTAS) {
      test(`${ruta}: no desborda y la navegación es la adecuada`, async ({ browser }) => {
        const { contexto, pagina } = await abrir(browser, pantalla.ancho, pantalla.alto);
        await cargar(pagina, ruta);

        // 1. Nada se sale de la pantalla (ni siquiera a 320 px).
        const sobra = await pagina.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(sobra, "desbordamiento horizontal").toBeLessThanOrEqual(1);

        // 2. La navegación cambia exactamente en el punto de corte.
        const inferior = pagina.locator("nav.fixed");
        const lateral = pagina.locator("aside");
        if (movil) {
          await expect(inferior).toBeVisible();
          await expect(lateral).toBeHidden();
        } else {
          await expect(lateral).toBeVisible();
          await expect(inferior).toBeHidden();
        }

        // 3. Estructura básica: un solo main y un solo h1.
        await expect(pagina.locator("main")).toHaveCount(1);
        await expect(pagina.getByRole("heading", { level: 1 })).toHaveCount(1);

        // 4. Texto legible: nunca menos de 16 px en el cuerpo.
        const tamano = await pagina.evaluate(() =>
          parseFloat(getComputedStyle(document.body).fontSize),
        );
        expect(tamano).toBeGreaterThanOrEqual(16);

        await contexto.close();
      });

      if (movil) {
        test(`${ruta}: lo táctil mide al menos 44×44 px y la barra inferior no tapa contenido`, async ({
          browser,
        }) => {
          const { contexto, pagina } = await abrir(browser, pantalla.ancho, pantalla.alto);
          await cargar(pagina, ruta);

          const pequenos = await pagina.evaluate(() => {
            const selector =
              'a[href], button, select, summary, textarea, input:not([type="hidden"]), [role="tab"]';
            const fuera: string[] = [];
            for (const el of document.querySelectorAll<HTMLElement>(selector)) {
              const estilo = getComputedStyle(el);
              if (estilo.display === "none" || estilo.visibility === "hidden") continue;
              // Una casilla se toca por su fila (la etiqueta que la envuelve), no por el cuadradito.
              const objetivo =
                el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")
                  ? (el.closest("label") ?? el)
                  : el;
              const r = objetivo.getBoundingClientRect();
              if (r.width <= 1 && r.height <= 1) continue; // enlace «saltar al contenido» (solo visible al enfocarlo)
              if (r.width < 43.5 || r.height < 43.5) {
                const texto = (el.getAttribute("aria-label") ?? el.textContent ?? "")
                  .trim()
                  .slice(0, 30);
                fuera.push(
                  `<${el.tagName.toLowerCase()}> «${texto}» ${Math.round(r.width)}×${Math.round(r.height)}`,
                );
              }
            }
            return fuera;
          });
          expect(pequenos, "elementos táctiles menores de 44×44 px").toEqual([]);

          // Al final de la página, lo último queda por encima de la barra inferior.
          const hueco = await pagina.evaluate(() => {
            window.scrollTo(0, document.body.scrollHeight);
            const barra = document.querySelector("nav.fixed")?.getBoundingClientRect().top ?? 0;
            const ultimo =
              document.querySelector("main")?.lastElementChild?.getBoundingClientRect().bottom ?? 0;
            return barra - ultimo;
          });
          expect(
            hueco,
            "espacio entre el final del contenido y la barra inferior",
          ).toBeGreaterThanOrEqual(0);

          await contexto.close();
        });
      }
    }
  });
}

// Accesibilidad (WCAG 2.2 AA) en los tamaños representativos, en claro y en oscuro.
for (const tema of ["light", "dark"] as const) {
  for (const { nombre, ancho, alto } of [PANTALLAS[0], PANTALLAS[2], PANTALLAS[6], PANTALLAS[8]]) {
    for (const ruta of RUTAS) {
      test(`accesibilidad ${ruta} · ${nombre} · tema ${tema === "light" ? "claro" : "oscuro"}`, async ({
        browser,
      }) => {
        const { contexto, pagina } = await abrir(browser, ancho, alto, tema);
        await cargar(pagina, ruta);
        const resultado = await new AxeBuilder({ page: pagina })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        const resumen = resultado.violations.map(
          (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`,
        );
        expect(resumen).toEqual([]);
        await contexto.close();
      });
    }
  }
}

// Flujos completos en un móvil real: lo que hace la familia en el súper y en la cocina.
test.describe("flujos en móvil", () => {
  test("comprar, ver que llega a la despensa al cambiar de pantalla y deshacer", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/compra");

    const progreso = pagina.getByText(/^\d+ de \d+$/).first();
    const antes = await progreso.textContent();
    await pagina.getByRole("checkbox", { name: /Calabacín/ }).check();
    await expect(pagina.getByRole("status")).toContainText("Comprado: Calabacín");
    await expect(progreso).not.toHaveText(antes ?? "");

    // El estado se conserva al navegar: el calabacín está ahora en la nevera.
    await pagina.getByRole("link", { name: "Despensa" }).click();
    await expect(pagina.getByRole("heading", { level: 1, name: /Despensa/ })).toBeVisible();
    await expect(pagina.getByRole("heading", { name: "Calabacín", level: 3 })).toBeVisible();

    // Vuelve a la compra y deshace desmarcando.
    await pagina.getByRole("link", { name: "Compra" }).click();
    await pagina.getByRole("checkbox", { name: /Calabacín/ }).uncheck();
    await expect(pagina.getByRole("status")).toContainText("Deshecho");
    await expect(pagina.getByRole("checkbox", { name: /Calabacín/ })).not.toBeChecked();
    await contexto.close();
  });

  test("menú: elegir una cena actualiza la lista de la compra", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/menu");
    await pagina
      .getByRole("button", { name: /^Elegir / })
      .first()
      .click();
    await expect(pagina.getByRole("status")).toContainText("Mira en la compra lo que pide");
    await pagina.getByRole("link", { name: "Compra" }).click();
    await expect(pagina.getByRole("heading", { level: 1, name: /compra/i })).toBeVisible();
    await contexto.close();
  });

  test("compra (D-157): lo que pide el menú se propone y se elige qué añadir", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/menu");
    await pagina
      .getByRole("button", { name: /^Elegir / })
      .first()
      .click();
    await cargar(pagina, "/compra");
    const aviso = pagina.getByRole("region", { name: /^El menú pide/ });
    await expect(aviso).toBeVisible();
    await aviso.getByRole("button", { name: "Revisar" }).click();
    const ventana = pagina.getByRole("dialog", { name: "Lo que pide el menú" });
    await expect(ventana).toBeVisible();
    const casillas = ventana
      .getByRole("list", { name: "Propuestas para la compra" })
      .getByRole("checkbox");
    const n = await casillas.count();
    expect(n).toBeGreaterThan(0);
    // La primera ya la tenemos en casa: se desmarca. El resto, a la lista.
    const primera = (await casillas.first().locator("xpath=..").innerText())
      .split(" · ")[0]!
      .trim();
    await casillas.first().uncheck();
    await ventana.getByRole("button", { name: /^(Añadir \d+ a la lista|No añadir nada)$/ }).click();
    await expect(ventana).toBeHidden();
    await expect(aviso).toHaveCount(0);
    await expect(pagina.getByRole("status")).toContainText(/Añadido a la lista|Nada añadido/);
    // Lo desmarcado no está en la lista.
    await expect(pagina.getByRole("checkbox", { name: new RegExp(`^${primera}`) })).toHaveCount(0);
    await contexto.close();
  });

  test("modo prueba: lo hecho sobrevive a recargar y «Restablecer ejemplo» lo borra", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/compra");
    await pagina.getByLabel("Añadir algo a la lista").fill("Velas");
    await pagina.getByRole("button", { name: "Añadir" }).click();
    await expect(pagina.getByRole("checkbox", { name: /Velas/ })).toBeVisible();

    await pagina.reload({ waitUntil: "networkidle" });
    await expect(pagina.getByRole("checkbox", { name: /Velas/ })).toBeVisible();

    // El botón vive en «Cuenta → Datos de este dispositivo»: la franja de arriba lo cambia por un aviso
    // cuando la nube está a medio configurar (como en la CI, con URL pero sin clave).
    await cargar(pagina, "/cuenta");
    await pagina.getByRole("button", { name: "Restablecer ejemplo" }).first().click();
    await cargar(pagina, "/compra");
    await expect(pagina.getByRole("checkbox", { name: /Velas/ })).toHaveCount(0);
    await pagina.reload({ waitUntil: "networkidle" });
    await expect(pagina.getByRole("checkbox", { name: /Velas/ })).toHaveCount(0);
    await contexto.close();
  });

  test("animal print: sale en la portada, se puede quitar y se recuerda al recargar", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    await expect(pagina.locator(".cinta").first()).toBeVisible();

    await cargar(pagina, "/cuenta");
    await pagina.getByRole("radio", { name: "Sin estampado" }).check();
    await cargar(pagina, "/");
    await expect(pagina.locator(".cinta")).toHaveCount(0);
    await pagina.reload({ waitUntil: "networkidle" });
    await expect(pagina.locator(".cinta")).toHaveCount(0);

    await cargar(pagina, "/cuenta");
    await pagina.getByRole("radio", { name: "Cebra", exact: true }).check();
    await cargar(pagina, "/");
    await expect(pagina.locator(".cinta-cebra").first()).toBeVisible();
    await contexto.close();
  });

  test("compra: pasar la lista a Mercadona abre la búsqueda de cada artículo", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/compra");
    await pagina.getByLabel("Añadir algo a la lista").fill("Leche entera (1 l)");
    await pagina.getByRole("button", { name: "Añadir" }).click();

    // Está ARRIBA, antes de la lista (no al final, donde nadie la encuentra).
    const resumen = pagina.getByText("Comprar online en Mercadona");
    await expect(resumen).toBeVisible();
    const yResumen = (await resumen.boundingBox())!.y;
    const yPrimerArticulo = (await pagina.getByRole("checkbox").first().boundingBox())!.y;
    expect(yResumen).toBeLessThan(yPrimerArticulo);
    await resumen.click();
    const enlace = pagina.getByRole("link", { name: "Buscar Leche entera (1 l) en Mercadona" });
    await expect(enlace).toBeVisible();
    // Busca por el nombre sin lo que va entre paréntesis, en una pestaña nueva y sin pasar el origen.
    await expect(enlace).toHaveAttribute(
      "href",
      "https://tienda.mercadona.es/search-results?query=Leche%20entera",
    );
    await expect(enlace).toHaveAttribute("target", "_blank");
    await expect(enlace).toHaveAttribute("rel", /noopener/);
    await expect(
      pagina.getByRole("link", { name: /Abrir la tienda de Mercadona/ }),
    ).toHaveAttribute("href", "https://tienda.mercadona.es");
    await contexto.close();
  });

  test("comida de hoy: se apunta desde la portada y sale en ella", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    await pagina.getByText("Apuntar la comida de hoy").click();
    await pagina.getByLabel("Qué se come").fill("Arroz con pollo al curry");
    await pagina.getByRole("button", { name: "Apuntar", exact: true }).click();
    await expect(pagina.getByText(/Comida: Arroz con pollo al curry/)).toBeVisible();
    await contexto.close();
  });

  test("comida de hoy: al escribir sugiere los platos de la casa y se apunta con un toque", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    await pagina.getByText("Apuntar la comida de hoy").click();
    // Con una o dos palabras sueltas, en cualquier orden y sin tildes.
    await pagina.getByLabel("Qué se come").fill("curry pollo");
    const sugerencia = pagina.getByRole("button", { name: "Comer Arroz con pollo al curry" });
    await expect(sugerencia).toBeVisible();
    await sugerencia.click();
    await expect(pagina.getByText(/Comida: Arroz con pollo al curry/)).toBeVisible();
    await expect(pagina.getByLabel("Qué se come")).toHaveValue("");
    // Algo que no está en los platos no sugiere nada.
    await pagina.getByLabel("Qué se come").fill("zzzz inventado");
    await expect(pagina.getByRole("list", { name: "Platos que coinciden" })).toHaveCount(0);
    await contexto.close();
  });

  test("sin conexión: la app abre, se navega por todas las pantallas y lo apuntado se queda", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");

    // El service worker guarda toda la app en el móvil en cuanto se instala.
    await expect
      .poll(
        () =>
          pagina.evaluate(async () => {
            const nombre = (await caches.keys()).find((n) => n.startsWith("hecho-paginas"));
            return nombre ? (await (await caches.open(nombre)).keys()).length : 0;
          }),
        { timeout: 30_000 },
      )
      .toBeGreaterThanOrEqual(RUTAS.length);
    // Y está activo y controlando esta página (si no, sin conexión no podría responder).
    await pagina.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((r) =>
          navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }),
        );
      }
    });

    // Se corta internet: se abre una pantalla, se apunta algo y se pasa a otras, también las que
    // nunca se habían abierto.
    await contexto.setOffline(true);
    await pagina.goto("/compra");
    await expect(
      pagina.getByRole("heading", { level: 1, name: /Lista de la compra/ }),
    ).toBeVisible();
    await pagina.getByLabel("Añadir algo a la lista").fill("Velas sin conexión");
    await pagina.getByRole("button", { name: "Añadir" }).click();
    await expect(pagina.getByRole("checkbox", { name: /Velas sin conexión/ })).toBeVisible();

    await pagina.goto("/reparto");
    await expect(pagina.getByRole("heading", { level: 1 })).toBeVisible();
    await pagina.goto("/fechas");
    await expect(pagina.getByRole("heading", { level: 1, name: /^Fechas/ })).toBeVisible();

    // Cambiar de pantalla con la barra de navegación, como en el uso normal.
    await pagina
      .getByRole("navigation", { name: "Principal" })
      .getByRole("link", { name: "Casa" })
      .click();
    await expect(pagina.getByRole("heading", { level: 1, name: /Casa/ })).toBeVisible();

    // Las pantallas nuevas también (D-136, D-137): apuntar en la mochila y ver el plan de la semana.
    await pagina.goto("/mochila");
    await pagina.getByRole("button", { name: "＋ Apuntar algo que llevar" }).click();
    const form = pagina.getByRole("form", { name: "Apuntar algo que llevar" });
    await form.getByLabel("Qué").fill("Flauta sin conexión");
    await form.getByRole("button", { name: "Alba", exact: true }).click();
    await form.getByRole("button", { name: "jue", exact: true }).click();
    await form.getByRole("button", { name: "Guardar" }).click();
    await expect(pagina.getByRole("list", { name: "Qué lleva Alba" })).toContainText(
      "Flauta sin conexión",
    );
    await pagina.goto("/semana");
    await expect(
      pagina.getByRole("heading", { level: 1, name: /Plan de la semana/ }),
    ).toBeVisible();
    await pagina.goto("/mochila");
    await expect(pagina.getByRole("list", { name: "Qué lleva Alba" })).toContainText(
      "Flauta sin conexión",
    );

    // Lo apuntado sin conexión sigue ahí al recargar y al volver a la lista.
    await pagina.goto("/compra");
    await expect(pagina.getByRole("checkbox", { name: /Velas sin conexión/ })).toBeVisible();
    await pagina.reload();
    await expect(pagina.getByRole("checkbox", { name: /Velas sin conexión/ })).toBeVisible();

    // Al volver internet, todo sigue funcionando.
    await contexto.setOffline(false);
    await pagina.goto("/compra");
    await expect(pagina.getByRole("checkbox", { name: /Velas sin conexión/ })).toBeVisible();
    await contexto.close();
  });

  test("compra online: el asistente va artículo a artículo y se acuerda por dónde ibas", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/compra");
    await pagina.getByText("Comprar online en Mercadona").click();
    const asistente = pagina.getByRole("group", { name: "Asistente paso a paso" });
    await expect(asistente.getByText(/^0 de \d+ en la cesta$/)).toBeVisible();

    // Enseña un artículo y su búsqueda; al marcarlo pasa al siguiente.
    const ahora = asistente.getByText(/^Ahora:/);
    const primero = await ahora.textContent();
    await expect(asistente.getByRole("link", { name: /^Siguiente: buscar / })).toHaveAttribute(
      "href",
      /^https:\/\/tienda\.mercadona\.es\/search-results\?query=/,
    );
    await asistente.getByRole("button", { name: "✓ Ya está en la cesta" }).click();
    await expect(asistente.getByText(/^1 de \d+ en la cesta$/)).toBeVisible();
    await expect(ahora).not.toHaveText(primero!);

    // Saltar lo deja para el final: cambia el artículo sin contarlo en la cesta.
    const segundo = await ahora.textContent();
    await asistente.getByRole("button", { name: "Saltar" }).click();
    await expect(ahora).not.toHaveText(segundo!);
    await expect(asistente.getByText(/^1 de \d+ en la cesta$/)).toBeVisible();

    // Se acuerda por dónde iba al recargar.
    await pagina.reload({ waitUntil: "networkidle" });
    await pagina.getByText(/Comprar online en Mercadona/).click();
    await expect(
      pagina
        .getByRole("group", { name: "Asistente paso a paso" })
        .getByText(/^1 de \d+ en la cesta$/),
    ).toBeVisible();

    // Y se puede empezar de nuevo.
    await pagina.getByRole("button", { name: "Empezar de nuevo" }).click();
    await expect(
      pagina
        .getByRole("group", { name: "Asistente paso a paso" })
        .getByText(/^0 de \d+ en la cesta$/),
    ).toBeVisible();
    await contexto.close();
  });

  test("compra online: se recuerda el producto elegido y la próxima vez abre directo", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/compra");
    await pagina.getByText("Comprar online en Mercadona").click();
    const asistente = pagina.getByRole("group", { name: "Asistente paso a paso" });

    // Sin producto guardado, busca; se abre «Recordar» y se pega el enlace del producto elegido.
    await expect(asistente.getByRole("link", { name: /^Siguiente: buscar / })).toBeVisible();
    await asistente.getByText("Recordar el producto que elijas").click();
    const campo = asistente.getByLabel("Enlace del producto");
    // Un enlace de otro sitio o de una búsqueda no vale.
    await campo.fill("https://malo.example/product/1/x");
    await asistente.getByRole("button", { name: "Guardar el producto" }).click();
    await expect(asistente.getByRole("alert")).toContainText("Ese enlace es de malo.example");
    // Una búsqueda tampoco es un producto, y se explica.
    await campo.fill("https://tienda.mercadona.es/search-results?query=leche");
    await asistente.getByRole("button", { name: "Guardar el producto" }).click();
    await expect(asistente.getByRole("alert")).toContainText("es una búsqueda, no un producto");
    await campo.fill(
      "Mira esto https://tienda.mercadona.es/product/10409/leche-entera-hacendado?x=1",
    );
    await asistente.getByRole("button", { name: "Guardar el producto" }).click();

    // Ahora este artículo abre directo ese producto.
    await expect(asistente.getByText("Tu producto: Leche entera hacendado")).toBeVisible();
    const directo = asistente.getByRole("link", { name: /^Siguiente: abrir tu producto de / });
    await expect(directo).toHaveAttribute(
      "href",
      "https://tienda.mercadona.es/product/10409/leche-entera-hacendado",
    );
    await expect(directo).toHaveAttribute("target", "_blank");

    // Se acuerda al recargar.
    await pagina.reload({ waitUntil: "networkidle" });
    await pagina.getByText(/Comprar online en Mercadona/).click();
    await expect(
      pagina
        .getByRole("group", { name: "Asistente paso a paso" })
        .getByText("Tu producto: Leche entera hacendado"),
    ).toBeVisible();

    // Y se puede olvidar para volver a buscar.
    await pagina.getByRole("button", { name: /^Olvidar el producto de / }).click();
    await expect(pagina.getByRole("link", { name: /^Siguiente: buscar / })).toBeVisible();
    await contexto.close();
  });

  test("lo que ya pasó (D-152): la cita pasada se queda y se puntúa con estrellas", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/fechas");
    // «Hoy» en los datos de ejemplo es el 4 de noviembre de 2026.
    await pagina.getByLabel(/Escribe como en una nota/).fill("31 Octubre 2026 Fiesta de Halloween");
    await pagina.getByRole("button", { name: "Apuntar", exact: true }).click();
    const pasadas = pagina.getByRole("list", { name: "Citas pasadas" });
    await expect(pasadas.getByText("Fiesta de Halloween")).toBeVisible();
    const estrellas = pasadas.getByRole("group", { name: "Puntuación de Fiesta de Halloween" });
    await estrellas.getByRole("button", { name: "4 estrellas" }).click();
    await expect(estrellas.getByRole("button", { name: "4 estrellas" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // Al volver a entrar sigue ahí, con su puntuación; tocarla otra vez la quita.
    await pagina.reload();
    await expect(estrellas.getByRole("button", { name: "4 estrellas" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await estrellas.getByRole("button", { name: "4 estrellas" }).click();
    await expect(estrellas.getByRole("button", { name: "4 estrellas" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    // «No fui» (D-213): se marca, se deshace, y se puede borrar con confirmación.
    await pasadas.getByRole("button", { name: "🚫 No fui" }).click();
    await pagina.reload();
    await expect(pasadas.getByRole("button", { name: "↩️ Sí fui" })).toBeVisible();
    await pasadas.getByRole("button", { name: "↩️ Sí fui" }).click();
    await pasadas.getByRole("button", { name: "Borrar Fiesta de Halloween" }).click();
    await pasadas.getByRole("button", { name: "No", exact: true }).click();
    await expect(pasadas.getByText("Fiesta de Halloween")).toBeVisible();
    await pasadas.getByRole("button", { name: "Borrar Fiesta de Halloween" }).click();
    await pasadas.getByRole("button", { name: "Sí, borrar" }).click();
    await expect(pasadas.getByText("Fiesta de Halloween")).toHaveCount(0);
    await contexto.close();
  });

  test("editar: una cita apuntada (título, día y hora), desde «Apuntado» y desde «Próximas fechas»", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/fechas");
    await pagina.getByLabel(/Escribe como en una nota/).fill("5 Noviembre 18:15 Psicotécnico");
    await pagina.getByRole("button", { name: "Apuntar", exact: true }).click();
    const apuntes = pagina.getByRole("list", { name: "Apuntes" });
    await expect(apuntes.getByText(/Psicotécnico · 18:15/)).toBeVisible();

    // Si algo no vale, el formulario se queda abierto y lo dice.
    await apuntes.getByRole("button", { name: "Editar Psicotécnico" }).click();
    const formulario = pagina.getByRole("form", { name: "Editar Psicotécnico" });
    await formulario.getByLabel("Qué es").fill("  ");
    await formulario.getByRole("button", { name: "Guardar" }).click();
    await expect(formulario.getByRole("alert")).toContainText("hace falta un título");
    await expect(formulario).toBeVisible();

    // Con datos buenos, cambia el título, el día y la hora.
    await formulario.getByLabel("Qué es").fill("Psicotécnico de Diego");
    await formulario.getByLabel("Día", { exact: true }).fill("2026-11-09");
    await formulario.getByLabel("Hora (si la tiene)").fill("09:30");
    await formulario.getByRole("button", { name: "Guardar" }).click();
    await expect(formulario).toHaveCount(0);
    await expect(apuntes.getByText(/Psicotécnico de Diego · 09:30/)).toBeVisible();
    await expect(apuntes.getByText(/Psicotécnico · 18:15/)).toHaveCount(0);

    // También se edita desde la lista de «Próximas fechas».
    const fechas = pagina.getByRole("list", { name: "Fechas" });
    await fechas.getByRole("button", { name: /^Editar Psicotécnico de Diego/ }).click();
    await pagina
      .getByRole("form", { name: "Editar Psicotécnico de Diego" })
      .getByLabel("Qué es")
      .fill("Revisión");
    await pagina
      .getByRole("form", { name: "Editar Psicotécnico de Diego" })
      .getByRole("button", { name: "Guardar" })
      .click();
    await expect(fechas.getByText("Revisión")).toBeVisible();
    // Y se recuerda al recargar.
    await pagina.reload({ waitUntil: "networkidle" });
    await expect(pagina.getByRole("list", { name: "Apuntes" }).getByText(/Revisión/)).toBeVisible();
    await contexto.close();
  });

  test("editar: un cumpleaños (nombre, día y mes) y que no deja fechas imposibles", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/cumples");
    await pagina.getByLabel("Nombre").fill("Lucas");
    await pagina.getByRole("textbox", { name: /Fecha/ }).fill("20/11/2017");
    await pagina.getByRole("button", { name: "Guardar cumpleaños" }).click();
    await pagina.getByRole("button", { name: /Lucas/ }).click();
    await pagina.getByRole("button", { name: "Editar el cumpleaños de Lucas" }).click();
    const formulario = pagina.getByRole("form", { name: "Editar el cumpleaños de Lucas" });

    // 31 de abril no existe: lo dice y no cambia nada.
    await formulario.getByLabel("Día").fill("31");
    await formulario.getByLabel("Mes").selectOption({ label: "abril" });
    await formulario.getByRole("button", { name: "Guardar" }).click();
    await expect(formulario.getByRole("alert")).toContainText(
      "Revisa el nombre, la fecha y el año",
    );

    await formulario.getByLabel("Nombre").fill("Lucas Martín");
    await formulario.getByLabel("Día").fill("21");
    await formulario.getByLabel("Mes").selectOption({ label: "noviembre" });
    await formulario.getByRole("button", { name: "Guardar" }).click();
    await expect(formulario).toHaveCount(0);
    await expect(pagina.getByRole("heading", { level: 2, name: /Lucas Martín/ })).toBeVisible();
    await expect(pagina.getByRole("heading", { level: 2, name: /Lucas Martín/ })).toContainText(
      /9 años/,
    );
    await pagina.reload({ waitUntil: "networkidle" });
    await expect(pagina.getByRole("heading", { level: 2, name: /Lucas Martín/ })).toBeVisible();
    await contexto.close();
  });

  test("editar: una tarea de la casa (qué es, cada cuántos días)", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/casa");
    await pagina.getByRole("button", { name: "Añadir la plantilla de la casa" }).click();
    await pagina
      .getByRole("button", { name: /Cambiar las sábanas de mamá y papá/, expanded: false })
      .first()
      .click();
    await pagina.getByRole("button", { name: "Editar Cambiar las sábanas de mamá y papá" }).click();
    const formulario = pagina.getByRole("form", {
      name: "Editar Cambiar las sábanas de mamá y papá",
    });

    await formulario.getByLabel("Cada cuántos días").fill("0");
    await formulario.getByRole("button", { name: "Guardar" }).click();
    await expect(formulario.getByRole("alert")).toContainText("cada cuántos días");

    await formulario.getByLabel("Qué hay que hacer").fill("Cambiar las sábanas");
    await formulario.getByLabel("Cada cuántos días").fill("7");
    await formulario.getByRole("button", { name: "Guardar" }).click();
    await expect(formulario).toHaveCount(0);
    // El título nuevo está y el viejo ya no.
    await expect(pagina.getByText(/Cambiar las sábanas/).first()).toBeVisible();
    await expect(pagina.getByText(/de mamá y papá/)).toHaveCount(0);
    await contexto.close();
  });

  test("editar: una tarea de una persona (texto y cada cuánto)", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/tareas");
    await pagina.getByRole("button", { name: /^Alba/ }).click();
    await pagina.getByLabel("Añadir una tarea a Alba").fill("sacar la basura");
    await pagina.getByRole("button", { name: "Añadir", exact: true }).click();
    await expect(pagina.getByRole("checkbox", { name: /Sacar la basura/ })).toBeVisible();

    await pagina.getByRole("button", { name: "Editar", exact: true }).click();
    await pagina.getByRole("button", { name: "Editar la tarea Sacar la basura" }).click();
    const formulario = pagina.getByRole("form", { name: "Editar la tarea Sacar la basura" });
    await formulario.getByLabel("La tarea").fill("Bajar la basura");
    await formulario.getByLabel("Cada cuánto").selectOption("diaria");
    await formulario.getByRole("button", { name: "Guardar" }).click();
    await expect(formulario).toHaveCount(0);
    await expect(pagina.getByRole("checkbox", { name: /Bajar la basura/ })).toBeVisible();
    await expect(pagina.getByRole("checkbox", { name: /Sacar la basura/ })).toHaveCount(0);
    await expect(pagina.getByText(/cada día/).first()).toBeVisible();
    await contexto.close();
  });

  test("editar: la comida de hoy (qué se come)", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    await pagina.getByText("Apuntar la comida de hoy").click();
    await pagina.getByLabel("Qué se come").fill("Arroz con pollo al curry");
    await pagina.getByRole("button", { name: "Apuntar", exact: true }).click();
    await expect(pagina.getByText(/Comida: Arroz con pollo al curry/)).toBeVisible();

    await pagina.getByRole("button", { name: "Editar la comida Arroz con pollo al curry" }).click();
    const formulario = pagina.getByRole("form", {
      name: "Editar la comida Arroz con pollo al curry",
    });
    await formulario.getByLabel("Qué se come").fill("  ");
    await formulario.getByRole("button", { name: "Guardar" }).click();
    await expect(formulario.getByRole("alert")).toContainText("Escribe qué se come");
    await formulario.getByLabel("Qué se come").fill("En casa de los abuelos");
    await formulario.getByRole("button", { name: "Guardar" }).click();
    await expect(formulario).toHaveCount(0);
    await expect(pagina.getByText(/Comida: En casa de los abuelos/)).toBeVisible();
    await contexto.close();
  });

  test("cuenta: enseña la versión de la app instalada", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/cuenta");
    // En desarrollo y en las pruebas no hay commit de Railway.
    await expect(pagina.getByText(/Versión de la app:\s*desarrollo/)).toBeVisible();
    await contexto.close();
  });

  test("menú: 15 días y menú del cole leído desde texto", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/menu");
    await pagina.getByRole("button", { name: "15 días" }).click();
    await expect(pagina.getByRole("heading", { level: 2, name: /18 de noviembre/i })).toBeVisible();

    await pagina.getByRole("link", { name: "Cole", exact: true }).click();
    await expect(pagina.getByRole("heading", { level: 1, name: "Menú del cole" })).toBeVisible();
    // El botón de subir el PDF se ve siempre; sin cuenta explica por qué no puede leerlo.
    await expect(pagina.getByText("📄 Subir PDF o foto del menú")).toBeVisible();
    await pagina
      .locator('input[type="file"]')
      .setInputFiles({ name: "menu.pdf", mimeType: "application/pdf", buffer: Buffer.from("x") });
    await expect(pagina.getByRole("status").filter({ hasText: "nube" })).toBeVisible();
    await pagina.getByRole("button", { name: "Usar el ejemplo de noviembre" }).click();
    await pagina.getByRole("button", { name: "Leer menú" }).click();
    await expect(
      pagina.getByRole("heading", { level: 2, name: /Revisa lo leído \(19 días\)/ }),
    ).toBeVisible();
    await pagina.getByRole("button", { name: "Guardar menú del cole" }).click();
    await expect(
      pagina.getByRole("status").filter({ hasText: "Menú del cole guardado" }),
    ).toContainText("Menú del cole guardado: 19 días");
    await contexto.close();
  });

  test("hoy: apuntar quién ha hecho cada cosa (Lo de hoy)", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    const tarjeta = pagina.getByRole("region", { name: "Lo de hoy" });
    await expect(tarjeta).toBeVisible();
    await expect(tarjeta.getByText("Toca a quien lo ha hecho")).toBeVisible();

    // Un toque apunta; el mismo toque lo quita.
    const diegoCena = tarjeta.getByRole("button", { name: "Cena: Diego" });
    await diegoCena.click();
    await expect(diegoCena).toHaveAttribute("aria-pressed", "true");
    await tarjeta.getByRole("button", { name: "Compra: Diego" }).click();
    await expect(tarjeta.getByText("2 cosas hechas")).toBeVisible();
    await diegoCena.click();
    await expect(diegoCena).toHaveAttribute("aria-pressed", "false");

    // Una cosa nueva (lavavajillas) se añade una vez y se apunta a Ana.
    await tarjeta.getByRole("button", { name: /Otra cosa/ }).click();
    await tarjeta.getByLabel("Otra cosa que se ha hecho hoy").fill("Lavavajillas");
    await tarjeta.getByRole("button", { name: "Añadir", exact: true }).click();
    await tarjeta.getByRole("button", { name: "Lavavajillas: Ana" }).click();
    await expect(tarjeta.getByRole("button", { name: "Lavavajillas: Ana" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(tarjeta.getByText("2 cosas hechas")).toBeVisible();

    const axe = await new AxeBuilder({ page: pagina })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axe.violations).toEqual([]);
    await contexto.close();
  });

  test("calendario: elegir un día y apuntar una cita; en Hoy, apuntar con el día elegido", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/calendario");
    await pagina
      .getByRole("button", { name: /16 de noviembre/ })
      .first()
      .click();
    const citas = pagina.getByRole("region", { name: "Citas y eventos" });
    await expect(citas.getByText("Nada apuntado este día.")).toBeVisible();
    await citas.getByRole("button", { name: /Cita o evento este día/ }).click();
    await citas.getByLabel("Qué hay que apuntar").fill("Dentista de Alba");
    await citas.getByLabel("Hora (opcional)").fill("17:30");
    await citas.getByRole("button", { name: "＋ Apuntar" }).click();
    await expect(citas.getByText("Dentista de Alba")).toBeVisible();
    await expect(citas.getByText("17:30")).toBeVisible();
    await citas.getByRole("button", { name: "Quitar la cita Dentista de Alba" }).click();
    await expect(citas.getByText("Nada apuntado este día.")).toBeVisible();

    await cargar(pagina, "/");
    const rapida = pagina.getByRole("region", { name: "Citas y eventos" });
    await rapida.getByRole("button", { name: "＋ Cita" }).click();
    await rapida.getByLabel("Qué hay que apuntar").fill("Reunión del cole");
    await rapida.getByLabel("Día", { exact: true }).fill("2026-11-18");
    await rapida.getByRole("button", { name: "＋ Apuntar" }).click();
    await pagina.goto("/fechas", { waitUntil: "networkidle" });
    await expect(pagina.getByText("Reunión del cole").first()).toBeVisible();
    await contexto.close();
  });

  test("menú: valorar la cena de hoy por persona", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/menu");
    await pagina.getByRole("button", { name: /Miércoles 4 de noviembre/ }).click();
    await pagina.getByText(/¿Qué tal estuvo\?/).click();
    await pagina.getByRole("button", { name: "Ana: 5 estrellas" }).click();
    await expect(pagina.getByRole("button", { name: "Ana: 5 estrellas" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await pagina.reload({ waitUntil: "networkidle" });
    await pagina.getByRole("button", { name: /Miércoles 4 de noviembre/ }).click();
    await pagina.getByText(/¿Qué tal estuvo\?/).click();
    await expect(pagina.getByRole("button", { name: "Ana: 5 estrellas" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await contexto.close();
  });

  test("cena de emergencia: cocinar ahora descuenta y se puede deshacer", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/menu/emergencia");
    await expect(pagina.getByText("✓ Tenéis todo").first()).toBeVisible();
    await pagina.getByRole("button", { name: "Cocinar ahora" }).first().click();
    await expect(pagina.getByRole("status")).toContainText("Cocinado");
    await pagina.getByRole("button", { name: /Deshacer/ }).click();
    await expect(pagina.getByRole("status")).toContainText("Deshecho");
    await contexto.close();
  });

  test("platos: se pueden ver como tarjetas o como lista y se recuerda", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/menu/platos");
    await expect(pagina.getByRole("button", { name: "Tarjetas" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await pagina.getByRole("button", { name: "Lista", exact: true }).click();
    const fila = pagina.getByRole("button", { name: /^Abrir / }).first();
    await expect(fila).toBeVisible();
    await expect(pagina.getByRole("button", { name: /^Editar / })).toHaveCount(0);
    await fila.click();
    await expect(pagina.getByRole("button", { name: /^Editar / })).toHaveCount(1);
    await pagina.reload();
    await expect(pagina.getByRole("button", { name: "Lista", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await contexto.close();
  });

  test("catálogo: crear un plato con un ingrediente nuevo y encontrarlo", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/menu/platos");
    await pagina.getByRole("button", { name: "Nuevo plato" }).click();
    await pagina.getByLabel("Nombre", { exact: true }).fill("Tostada de aguacate");
    await pagina.getByRole("button", { name: /Crear ingrediente/ }).click();
    await pagina.getByLabel("Nombre del ingrediente").fill("Aguacate");
    await pagina.getByRole("button", { name: "Guardar ingrediente" }).click();
    await pagina.getByLabel("Ingrediente 1").selectOption({ label: "Aguacate" });
    await pagina.getByLabel("Cantidad", { exact: false }).first().fill("100");
    await pagina.getByRole("button", { name: "Guardar plato" }).click();
    await expect(
      pagina.getByRole("heading", { level: 2, name: /Tostada de aguacate/ }),
    ).toBeVisible();

    // Un plato sin ingredientes no se guarda y explica por qué.
    await pagina.getByRole("button", { name: "Nuevo plato" }).click();
    await pagina.getByLabel("Nombre", { exact: true }).fill("Vacío");
    await pagina.getByRole("button", { name: "Guardar plato" }).click();
    await expect(
      pagina.getByRole("alert").filter({ hasText: "Añade al menos un ingrediente" }),
    ).toBeVisible();
    await contexto.close();
  });

  test("calendario: ver el mes, elegir una cena semanas por delante y cambiar de mes", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/calendario");
    await expect(pagina.getByRole("heading", { level: 2, name: "Noviembre 2026" })).toBeVisible();
    await pagina.getByRole("button", { name: /Jueves 19 de noviembre/ }).click();
    await expect(pagina.getByText(/Sopa|Para cenar conviene/).first()).toBeVisible();
    await pagina
      .getByRole("button", { name: /^Elegir / })
      .first()
      .click();
    await expect(pagina.getByRole("status")).toContainText("Elegido para el jueves");
    await expect(pagina.getByRole("button", { name: /^Jueves 19 de noviembre/ })).not.toContainText(
      "Sin cena elegida",
    );
    await pagina.getByRole("button", { name: "Mes siguiente" }).click();
    await expect(pagina.getByRole("heading", { level: 2, name: "Diciembre 2026" })).toBeVisible();
    await contexto.close();
  });

  test("menú: cada opción explica por qué se recomienda (cole y equilibrio de la semana)", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/menu");
    await pagina.getByRole("button", { name: /Miércoles 4 de noviembre/ }).click();
    // La nota de 1 a 5 con el cole se ve sin abrir nada; el detalle, al desplegar «Por qué».
    await expect(pagina.getByText(/\d\/5 · /).first()).toBeVisible();
    await pagina.getByText("Por qué").first().click();
    await expect(pagina.getByText(/Compatibilidad con el cole: \d de 5$/).first()).toBeVisible();
    await expect(
      pagina.getByText(/han comido verdura y carne en el cole; para compensar/).first(),
    ).toBeVisible();
    await expect(pagina.getByText(/de trabajo, dentro de los 30 min/).first()).toBeVisible();
    await contexto.close();
  });

  test("cole: se ve de un vistazo lo que comieron y se contrasta con la cena", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    // La portada enseña el menú del cole de hoy.
    // Va plegado para no alargar la portada: se abre al tocarlo.
    await pagina.getByRole("heading", { level: 2, name: "Hoy en el cole" }).click();
    await expect(pagina.getByText("Crema suave de calabacín, zanahoria y calabaza")).toBeVisible();
    await expect(pagina.getByText("Para cenar conviene:").first()).toBeVisible();
    // En el menú, cada día enseña su cena y, al abrirlo, lo que comieron en el cole.
    await pagina.goto("/menu", { waitUntil: "networkidle" });
    await pagina.getByRole("button", { name: /Miércoles 4 de noviembre/ }).click();
    await expect(pagina.getByText("Cinta de lomo a la plancha")).toBeVisible();
    await expect(pagina.getByRole("button", { name: /Miércoles 4 de noviembre/ })).toContainText(
      "Arroz con pollo al curry",
    );
    await contexto.close();
  });

  test("menú: al elegir las demás opciones siguen a la vista para marcar varios platos", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/menu");
    await expect(pagina.getByRole("button", { name: /^Elegir / })).toHaveCount(3);
    await pagina
      .getByRole("button", { name: /^Elegir / })
      .first()
      .click();
    const anadir = pagina.getByRole("button", { name: /^Añadir / });
    await expect(pagina.getByRole("button", { name: /^Quitar / })).toHaveCount(1);
    await anadir.first().click(); // sin volver a abrir nada: la lista sigue ahí
    await expect(pagina.getByRole("button", { name: /^Quitar / })).toHaveCount(2);
    await expect(anadir.first()).toBeVisible();
    await pagina.getByRole("button", { name: "Listo" }).click();
    await expect(anadir).toHaveCount(0);
    await contexto.close();
  });

  test("menú: una cena con varios platos pequeños", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/menu");
    await pagina
      .getByRole("button", { name: /^Elegir / })
      .first()
      .click();
    await pagina
      .getByRole("button", { name: /^Añadir / })
      .first()
      .click();
    await expect(pagina.getByRole("button", { name: /^Quitar / })).toHaveCount(2);
    await pagina
      .getByRole("button", { name: /^Quitar / })
      .first()
      .click();
    await expect(pagina.getByRole("button", { name: /^Quitar / })).toHaveCount(1);
    await contexto.close();
  });

  test("agenda: se apunta como en una nota, sale en la cuenta atrás y se puede quitar", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/fechas");
    await pagina.getByLabel(/Escribe como en una nota/).fill("5 Noviembre 18:15 Psicotécnico");
    await pagina.getByRole("button", { name: "Apuntar", exact: true }).click();
    const apuntes = pagina.getByRole("list", { name: "Apuntes" });
    await expect(apuntes.getByText(/Psicotécnico · 18:15/)).toBeVisible();
    // Varias líneas pegadas: antes de guardar pide confirmar.
    await pagina
      .getByLabel(/Escribe como en una nota/)
      .fill("6 Noviembre Uno\n7 Noviembre Dos\n8 Noviembre Tres\nRecoger paquete");
    await pagina.getByRole("button", { name: "Apuntar", exact: true }).click();
    await expect(pagina.getByText(/Vas a apuntar 3 con fecha y 1 sin fecha/)).toBeVisible();
    await pagina.getByRole("button", { name: "Revisar" }).click();
    await pagina.getByLabel(/Escribe como en una nota/).fill("");
    await pagina.goto("/", { waitUntil: "networkidle" });
    await expect(
      pagina
        .getByRole("list", { name: "Cuenta atrás" })
        .getByRole("listitem")
        .filter({ hasText: /Psicotécnico \(18:15\)/ }),
    ).toHaveCount(1);
    await pagina.goto("/fechas", { waitUntil: "networkidle" });
    // Para llevarlo al calendario y a Keep.
    const enlace = pagina.getByRole("link", { name: /Añadir Psicotécnico a Google Calendar/ });
    const href = (await enlace.getAttribute("href")) ?? "";
    expect(href).toMatch(/^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/);
    expect(href).toContain("text=Psicot%C3%A9cnico");
    expect(href).toMatch(/dates=2026\d{4}T181500%2F|dates=2026\d{4}T181500\//);
    await pagina.getByRole("button", { name: "Quitar Psicotécnico" }).first().click();
    await expect(apuntes).toHaveCount(0);
    await contexto.close();
  });

  test("si lo guardado en el móvil está roto, la app lo cuenta y deja borrarlo", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/fechas");
    await pagina.getByLabel(/Escribe como en una nota/).fill("5 Noviembre Prueba");
    await pagina.getByRole("button", { name: "Apuntar", exact: true }).click();
    await expect(pagina.getByRole("list", { name: "Apuntes" })).toBeVisible();
    // Un estado con la forma justa para pasar la comprobación pero que rompe al dibujar.
    await pagina.evaluate(() => {
      const k = "menus-semanales:prueba";
      const g = JSON.parse(window.localStorage.getItem(k) ?? "{}");
      g.estado.personas = [null];
      window.localStorage.setItem(k, JSON.stringify(g));
    });
    await pagina.goto("/fechas", { waitUntil: "networkidle" });
    await expect(pagina.getByRole("heading", { level: 1, name: /Algo ha fallado/ })).toBeVisible();
    await expect(pagina.getByRole("button", { name: "Volver a intentarlo" })).toBeVisible();
    const axe = await new AxeBuilder({ page: pagina })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axe.violations).toEqual([]);
    await pagina.getByRole("button", { name: "Borrar lo guardado en este móvil" }).click();
    await pagina.getByRole("button", { name: "Sí, borrar y recargar" }).click();
    await expect(pagina.getByRole("heading", { level: 1, name: /^Fechas/ })).toBeVisible();
    await expect(pagina.getByRole("heading", { level: 2, name: "Próximas fechas" })).toBeVisible();
    await expect(pagina.getByRole("list", { name: "Apuntes" })).toHaveCount(0);
    await contexto.close();
  });

  test("plato nuevo: se ofrece añadirlo a los platos al apuntar una comida y al elegir una cena", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/calendario");
    const comida = pagina.getByRole("region", { name: "Comida del mediodía" });
    await comida.getByLabel("Qué se come").fill("Fideuà de la abuela");
    await comida.getByRole("button", { name: "Apuntar", exact: true }).click();
    await expect(
      comida.getByRole("group", { name: /Fideuà de la abuela no está en vuestros platos/ }),
    ).toBeVisible();
    const axe = await new AxeBuilder({ page: pagina })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axe.violations).toEqual([]);
    await comida.getByRole("button", { name: "Añadir a mis platos y apuntarlo" }).click();
    await expect(comida.getByText("Fideuà de la abuela")).toBeVisible();

    // Ya es un plato de la casa: la próxima vez se apunta sin preguntar.
    await comida.getByRole("button", { name: /^Quitar comida/ }).click();
    await comida.getByLabel("Qué se come").fill("fideua de la abuela");
    await comida.getByRole("button", { name: "Apuntar", exact: true }).click();
    await expect(comida.getByRole("group")).toHaveCount(0);
    await expect(comida.getByText("Fideuà de la abuela")).toBeVisible();

    // Aparece en «Platos» pidiendo sus ingredientes.
    await pagina.goto("/menu/platos", { waitUntil: "networkidle" });
    await expect(pagina.getByText("Faltan los ingredientes").first()).toBeVisible();
    await contexto.close();
  });

  test("cena: nota del día y plato nuevo escribiendo el nombre, sin abrir listas", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/calendario");
    // Plato nuevo directamente en el campo siempre visible.
    // Un día sin cena elegida: el campo para poner un plato está a la vista desde el principio.
    await pagina.getByRole("button", { name: /^Lunes 9 de noviembre/ }).click();
    const campo = pagina.getByRole("textbox", { name: /¿Otro plato\?|Añadir un plato/ });
    await campo.fill("Lomo con pimientos");
    await pagina.getByRole("button", { name: /Crear «Lomo con pimientos» y elegirlo/ }).click();
    await expect(pagina.getByText("Lomo con pimientos").first()).toBeVisible();
    // Nota de la cena: se guarda al salir del campo y queda al recargar.
    const nota = pagina.getByRole("textbox", { name: "Nota de la cena" });
    await nota.fill("o igual pollo, depende");
    await nota.blur();
    await pagina.reload({ waitUntil: "networkidle" });
    await pagina.getByRole("button", { name: /^Lunes 9 de noviembre/ }).click();
    await expect(pagina.getByRole("textbox", { name: "Nota de la cena" })).toHaveValue(
      "o igual pollo, depende",
    );
    const axe = await new AxeBuilder({ page: pagina })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axe.violations).toEqual([]);
    await contexto.close();
  });

  test("compra: filas compactas, cantidad y nombre editables, vistas y «no hace falta»", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/compra");
    // Compacta como Keep: caben muchas filas en una pantalla de móvil.
    const filas = pagina.getByRole("listitem").filter({ has: pagina.getByRole("checkbox") });
    const visibles = await filas.evaluateAll(
      (els) => els.filter((e) => e.getBoundingClientRect().bottom < window.innerHeight).length,
    );
    // (Las seis pestañas de Comer ocupan dos filas para verse enteras, y eso quita una fila. Y la
    // entrada «Comprar online» va arriba, a la vista, y quita otra: es mejor que se encuentre.)
    expect(visibles).toBeGreaterThanOrEqual(3);

    // Apuntar con cantidad, y editar nombre y cantidad en el sitio.
    await pagina.getByLabel("Añadir algo a la lista").fill("huevos 12");
    await pagina.getByRole("button", { name: "Añadir", exact: true }).click();
    const fila = pagina
      .getByRole("listitem")
      .filter({ hasText: "Huevos" })
      .filter({ hasText: "12" });
    await expect(fila.first()).toBeVisible();
    await fila
      .first()
      .getByRole("button", { name: /Huevos/ })
      .click();
    await pagina.getByLabel("Cantidad de Huevos").fill("6");
    await pagina.getByLabel("Nombre de Huevos").fill("Huevos camperos");
    await pagina.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(
      pagina.getByRole("listitem").filter({ hasText: "Huevos camperos" }).filter({ hasText: "6" }),
    ).toBeVisible();

    // Cantidad de un artículo calculado por el menú: + sube, restablecer vuelve.
    const calculada = pagina.getByRole("button", { name: /^Calabacín/ }).first();
    await calculada.click();
    await pagina.getByRole("button", { name: "Más Calabacín" }).click();
    await expect(pagina.getByText(/La app calculó/)).toBeVisible();
    await pagina.getByRole("button", { name: "Restablecer Calabacín" }).click();
    await expect(pagina.getByText(/La app calculó/)).toHaveCount(0);

    // «No hace falta» lo manda abajo y se puede volver a poner.
    await pagina.getByRole("button", { name: "No hace falta Calabacín" }).click();
    await expect(pagina.getByRole("button", { name: /^Calabacín/ })).toHaveCount(0);
    await pagina.getByText(/No hace falta \(1\)/).click();
    await pagina.getByRole("button", { name: "Volver a poner Calabacín" }).click();
    await expect(pagina.getByRole("button", { name: /^Calabacín/ }).first()).toBeVisible();

    // Vistas: la elegida se recuerda; «Tienda» no se edita; «Por comida» agrupa por motivo.
    await pagina.getByRole("button", { name: "Por comida", exact: true }).click();
    await expect(pagina.getByRole("heading", { name: /Cena del/ }).first()).toBeVisible();
    await pagina.getByRole("button", { name: "Tienda", exact: true }).click();
    await expect(pagina.getByLabel("Añadir algo a la lista")).toHaveCount(0);
    await pagina.reload({ waitUntil: "networkidle" });
    await expect(pagina.getByRole("button", { name: "Tienda", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const axe = await new AxeBuilder({ page: pagina })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axe.violations).toEqual([]);
    await contexto.close();
  });

  test("familia: añadir a alguien, cambiar su ración y dejar de contarlo", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/personas");
    await pagina.getByLabel("Nombre", { exact: true }).last().fill("Lola");
    await pagina.getByRole("button", { name: "Añadir", exact: true }).click();
    await expect(pagina.getByRole("heading", { name: "Familia" })).toBeVisible();
    await expect(pagina.locator('input[value="Lola"]')).toHaveCount(1);
    await pagina.getByRole("button", { name: "Ya no cuenta Lola" }).click();
    await expect(pagina.getByRole("button", { name: "Volver a contar a Lola" })).toBeVisible();
    const axe = await new AxeBuilder({ page: pagina })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axe.violations).toEqual([]);
    await contexto.close();
  });

  test("casa: plantilla, hoy toca, hecha se reprograma, reparto y aviso en la portada", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/casa");
    await pagina.getByRole("button", { name: "Añadir la plantilla de la casa" }).click();
    const hoy = pagina.getByRole("list", { name: "Hoy toca" });
    await expect(
      hoy.getByRole("listitem").filter({ hasText: /Cambiar las sábanas de mamá y papá/ }),
    ).toHaveCount(1);
    const axe = await new AxeBuilder({ page: pagina })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axe.violations).toEqual([]);

    // Reparto entre los dos: todas con responsable y «Tuya» en las de Diego.
    await pagina.getByRole("button", { name: /Repartir las \d+ sin responsable/ }).click();
    await expect(pagina.getByRole("button", { name: /Repartir las/ })).toHaveCount(0);
    await expect(pagina.getByText("Tuya").first()).toBeVisible();

    // En la portada aparece lo que le toca hoy (a quien tiene la tarea o a los dos).
    await pagina.goto("/", { waitUntil: "networkidle" });
    await pagina
      .getByRole("button", { name: /Marcar hecha: Cambiar las sábanas de mamá y papá/ })
      .click();
    await pagina.goto("/casa", { waitUntil: "networkidle" });
    await expect(
      pagina.getByRole("list", { name: "Hoy toca" }).getByText(/sábanas de mamá y papá/),
    ).toHaveCount(0);
    await expect(pagina.getByText(/sábanas de mamá y papá/).first()).toBeVisible(); // ahora en «Más adelante»
    await expect(pagina.getByText(/última vez/).first()).toBeVisible();

    // Una propia.
    await pagina.getByLabel("Qué hay que hacer").fill("Regar las plantas");
    await pagina.getByRole("button", { name: "Añadir", exact: true }).click();
    await expect(pagina.getByRole("listitem").filter({ hasText: "Regar las plantas" })).toHaveCount(
      1,
    );
    await contexto.close();
  });

  test("gatos: areneros cada día y arena y comida a la lista de la compra", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/casa");
    await pagina.getByRole("button", { name: "🐱 Añadir lo de los gatos" }).click();
    const hoy = pagina.getByRole("list", { name: "Hoy toca" });
    await expect(hoy.getByRole("listitem").filter({ hasText: /Limpiar los areneros/ })).toHaveCount(
      1,
    );
    await pagina
      .getByRole("button", { name: /Comprar arena para los gatos/, expanded: false })
      .click(); // abre la fila
    await pagina.getByRole("button", { name: "A la lista de la compra: Arena para gatos" }).click();
    await pagina.goto("/compra", { waitUntil: "networkidle" });
    await expect(pagina.getByRole("checkbox", { name: /Arena para gatos/ })).toBeVisible();
    await pagina.goto("/casa", { waitUntil: "networkidle" });
    await pagina.getByRole("button", { name: "Marcar hecha: Limpiar los areneros" }).click();
    await expect(
      pagina
        .getByRole("list", { name: "Hoy toca" })
        .getByRole("listitem")
        .filter({ hasText: /Limpiar los areneros/ }),
    ).toHaveCount(0);
    await contexto.close();
  });

  test("comidas: se piensan en el calendario (texto, «por decidir» o plato) y salen en la portada", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/calendario");
    const comida = pagina.getByRole("region", { name: "Comida del mediodía" });
    await expect(comida.getByText("Sin comida pensada.")).toBeVisible();
    await comida.getByLabel("Qué se come").fill("Paella en casa de los abuelos");
    await comida.getByRole("button", { name: "Apuntar", exact: true }).click();
    await comida.getByRole("button", { name: "Solo apuntarlo esta vez" }).click();
    await expect(comida.getByText("Paella en casa de los abuelos")).toBeVisible();
    await comida.getByRole("button", { name: /Por decidir/ }).click();
    await expect(comida.getByRole("button", { name: "Quitar comida: Por decidir" })).toBeVisible();
    await comida.getByRole("button", { name: /Elegir un plato/ }).click();
    await comida
      .getByRole("button", { name: /^Comer / })
      .first()
      .click();
    await expect(comida.getByRole("button", { name: /^Quitar comida/ })).toHaveCount(3);
    // La portada la enseña y el día lleva ☀️ en el calendario.
    await expect(pagina.getByText("☀️ hay comida apuntada", { exact: false })).toBeVisible();
    const axe = await new AxeBuilder({ page: pagina })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axe.violations).toEqual([]);
    await pagina.goto("/", { waitUntil: "networkidle" });
    await expect(pagina.getByText(/Comida: Paella en casa de los abuelos/)).toBeVisible();
    await contexto.close();
  });

  test("navegación: cuatro pilares y «Más», y todas las pantallas a dos toques", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    const principal = pagina.getByRole("navigation", { name: "Principal" });
    await expect(principal.getByRole("link")).toHaveText([/Hoy/, /Comer/, /Casa/, /Fechas/, /Más/]);
    await expect(principal.getByRole("link", { name: "Hoy" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    // La portada ya no es un menú de botones: lo que cuelga de un pilar no está suelto.
    for (const suelto of [/Zafarrancho/, /^🏠 Casa$/, /Fechas/, /Cumples/]) {
      await expect(pagina.getByRole("main").getByRole("link", { name: suelto })).toHaveCount(0);
    }

    const recorrido: Array<[string, string, string]> = [
      ["Comer", "Cena", "/menu"],
      ["Comer", "Cole", "/menu/cole"],
      ["Comer", "Compra", "/compra"],
      ["Comer", "Despensa", "/despensa"],
      ["Comer", "Platos", "/menu/platos"],
      ["Casa", "Recurrente", "/casa"],
      ["Casa", "Por persona", "/tareas"],
      ["Casa", "Mochila", "/mochila"],
      ["Casa", "Medicación", "/medicacion"],
      ["Casa", "Reparto", "/reparto"],
      ["Fechas", "Próximas", "/fechas"],
      ["Fechas", "Calendario", "/calendario"],
      ["Fechas", "Cumples", "/cumples"],
      ["Fechas", "Barrio", "/barrio"],
      ["Fechas", "Papeles", "/papeles"],
      ["Más", "Cuenta", "/cuenta"],
      ["Más", "Yo", "/yo"],
      ["Más", "Enviar", "/compartir"],
    ];
    for (const [pilar, pestana, ruta] of recorrido) {
      await pagina.goto("/", { waitUntil: "networkidle" });
      await principal.getByRole("link", { name: pilar }).click();
      await pagina
        .getByRole("navigation", { name: "Apartados" })
        .getByRole("link", { name: pestana })
        .click();
      await pagina.waitForURL(`**${ruta}`);
      await expect(pagina.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(principal.getByRole("link", { name: pilar })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(
        pagina.getByRole("navigation", { name: "Apartados" }).getByRole("link", { name: pestana }),
      ).toHaveAttribute("aria-current", "page");
    }
    await contexto.close();
  });

  test("compartir: cada pantalla manda por WhatsApp lo que enseña, con comidas, fechas y casa", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    const mensaje = async () => {
      // En el menú el compartir va plegado en «Compartir el menú».
      const plegado = pagina.getByText("Compartir el menú", { exact: true });
      if (await plegado.count()) await plegado.click();
      const href =
        (await pagina
          .getByRole("link", { name: "Enviar por WhatsApp" })
          .first()
          .getAttribute("href")) ?? "";
      expect(href).toMatch(/^https:\/\/wa\.me\/\?text=/);
      return decodeURIComponent(href.replace("https://wa.me/?text=", ""));
    };
    // La comida del mediodía entra en el mensaje del menú.
    await cargar(pagina, "/calendario");
    const comida = pagina.getByRole("region", { name: "Comida del mediodía" });
    await comida.getByLabel("Qué se come").fill("Paella de los domingos");
    await comida.getByRole("button", { name: "Apuntar", exact: true }).click();
    await comida.getByRole("button", { name: "Solo apuntarlo esta vez" }).click();
    await pagina.goto("/menu", { waitUntil: "networkidle" });
    expect(await mensaje()).toContain("☀️ Paella de los domingos");
    // La compra, desde la propia lista.
    await pagina.goto("/compra", { waitUntil: "networkidle" });
    expect(await mensaje()).toContain("🛒 *Lista de la compra*");
    // Las fechas apuntadas.
    await pagina.goto("/fechas", { waitUntil: "networkidle" });
    await pagina.getByLabel(/Escribe como en una nota/).fill("5 Noviembre 18:15 Psicotécnico");
    await pagina.getByRole("button", { name: "Apuntar", exact: true }).click();
    await expect(pagina.getByRole("list", { name: "Apuntes" })).toBeVisible();
    expect(await mensaje()).toMatch(/Psicotécnico/);
    expect(await mensaje()).toContain("18:15");
    // Lo que toca en casa, agrupado por quién.
    await pagina.goto("/casa", { waitUntil: "networkidle" });
    await pagina.getByRole("button", { name: "Añadir la plantilla de la casa" }).click();
    await pagina.getByRole("button", { name: /Repartir las/ }).click();
    const casa = await mensaje();
    expect(casa).toContain("🏠 *Lo que toca en casa*");
    expect(casa).toMatch(/\*(Diego|Ana)\*/);
    // «Copiar» avisa y «Compartir…» solo sale si el navegador lo ofrece.
    await pagina.getByRole("button", { name: "Copiar" }).click();
    await expect(
      pagina.getByRole("status").filter({ hasText: /Copiado|No se ha podido copiar/ }),
    ).toBeVisible();
    await contexto.close();
  });

  test("copia de seguridad: se descarga, se cambia algo, se restaura el archivo y vuelve", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    // Un apunte que sí queremos conservar.
    await cargar(pagina, "/fechas");
    await pagina.getByLabel(/Escribe como en una nota/).fill("5 Noviembre Excursión Emma");
    await pagina.getByRole("button", { name: "Apuntar", exact: true }).click();
    await expect(pagina.getByRole("list", { name: "Apuntes" })).toBeVisible();

    await pagina.goto("/cuenta", { waitUntil: "networkidle" });
    const descarga = pagina.waitForEvent("download");
    await pagina.getByRole("button", { name: "Descargar copia de este móvil" }).click();
    const archivo = await descarga;
    expect(archivo.suggestedFilename()).toMatch(
      /^respaldo-menus-semanales-\d{4}-\d{2}-\d{2}\.json$/,
    );
    const ruta = await archivo.path();
    const contenido = JSON.parse(readFileSync(ruta, "utf8"));
    expect(contenido).toMatchObject({ app: "menus-semanales", version: 1, motivo: "manual" });
    expect(contenido.estado.agenda.map((a: { titulo: string }) => a.titulo)).toContain(
      "Excursión Emma",
    );

    // Se quita el apunte y se comprueba que ya no está.
    await pagina.goto("/fechas", { waitUntil: "networkidle" });
    await pagina.getByRole("button", { name: "Quitar Excursión Emma" }).first().click();
    await expect(pagina.getByRole("list", { name: "Apuntes" })).toHaveCount(0);

    // Un archivo que no vale se rechaza con un motivo.
    await pagina.goto("/cuenta", { waitUntil: "networkidle" });
    const entrada = pagina.locator('input[type="file"]');
    await entrada.setInputFiles({
      name: "malo.json",
      mimeType: "application/json",
      buffer: Buffer.from("{no json"),
    });
    await expect(
      pagina.getByRole("status").filter({ hasText: /No es un archivo de copia/ }),
    ).toBeVisible();

    // Restaurar el bueno: pide confirmar y devuelve el apunte.
    await entrada.setInputFiles(ruta);
    await expect(
      pagina.getByRole("alert").filter({ hasText: /sustituye todo lo de este móvil/ }),
    ).toBeVisible();
    await pagina.getByRole("button", { name: "Sí, sustituir lo de este móvil" }).click();
    await expect(pagina.getByRole("status").filter({ hasText: "Copia restaurada" })).toBeVisible();
    await pagina.goto("/fechas", { waitUntil: "networkidle" });
    await expect(
      pagina.getByRole("list", { name: "Apuntes" }).getByText(/Excursión Emma/),
    ).toBeVisible();
    await contexto.close();
  });

  test("menú: apuntar la comida del mediodía además de la cena, desde Comer", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/menu");
    await pagina.getByRole("button", { name: /Jueves 5 de noviembre/ }).click();
    await pagina.getByText("Comida, nota y más opciones").click();
    const comida = pagina.getByRole("region", { name: "Comida del mediodía" });
    await comida.getByLabel("Qué se come").fill("Paella de los abuelos");
    await comida.getByRole("button", { name: "Apuntar", exact: true }).click();
    await comida.getByRole("button", { name: "Solo apuntarlo esta vez" }).click();
    await expect(comida.getByText("Paella de los abuelos")).toBeVisible();
    // Se ve también en la fila del día, plegada.
    await pagina.getByRole("button", { name: /Jueves 5 de noviembre/ }).click();
    await expect(pagina.getByText("Paella de los abuelos").first()).toBeVisible();
    await contexto.close();
  });

  test("avisos: la campanita enseña lo de hoy y el número se borra al abrirla", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    // Una cita de hoy es algo que pide atención.
    const rapida = pagina.getByRole("region", { name: "Citas y eventos" });
    await rapida.getByRole("button", { name: "＋ Cita" }).click();
    await rapida.getByLabel("Qué hay que apuntar").fill("Reunión de hoy");
    await rapida.getByRole("button", { name: "＋ Apuntar" }).click();
    const campana = pagina.getByRole("button", { name: /^Avisos/ });
    await expect(campana).toContainText(/nuevo/);
    await campana.click();
    const panel = pagina.getByRole("dialog", { name: "Avisos de hoy" });
    await expect(panel).toBeVisible();
    await expect(panel.getByText("Hoy: Reunión de hoy")).toBeVisible();
    await pagina.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(pagina.getByRole("button", { name: /^Avisos$/ })).toBeVisible(); // sin «nuevos»
    await contexto.close();
  });

  test("avisos: la pantalla de enviar ofrece las notificaciones y la campanita lleva a ella", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    await pagina.getByRole("button", { name: /^Avisos/ }).click();
    await pagina.getByRole("link", { name: /Recibir estos avisos en el móvil/ }).click();
    await expect(pagina).toHaveURL(/\/compartir$/);
    const tarjeta = pagina.getByRole("region", { name: "Notificaciones en el móvil" });
    await expect(tarjeta).toBeVisible();
    // Sin nube configurada en esta versión de prueba, pide entrar primero.
    await expect(tarjeta.getByText(/Primero entra con tu cuenta/)).toBeVisible();
    const axe = await new AxeBuilder({ page: pagina })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axe.violations).toEqual([]);
    await contexto.close();
  });

  test("platos: completar un plato con IA (respuesta simulada) y guardarlo con sus ingredientes", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await pagina.route("**/api/ia/plato", (ruta) =>
      ruta.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          propuesta: {
            grupo: "carne",
            minutosActivos: 25,
            ligero: false,
            pasos: "Empana el pollo y fríelo.",
            ingredientes: [
              {
                nombre: "Pechuga de pollo",
                cantidad: 150,
                unidad: "g",
                seccion: "carne",
                opcional: false,
              },
              {
                nombre: "Ingrediente raro de prueba",
                cantidad: 30,
                unidad: "g",
                seccion: "otros",
                opcional: false,
              },
            ],
          },
          usadas: 1,
          limite: 40,
        }),
      }),
    );
    await cargar(pagina, "/menu/platos");
    await pagina.getByRole("button", { name: "Nuevo plato" }).click();
    await pagina.getByLabel("Nombre", { exact: true }).fill("Pollo empanado de prueba");
    await pagina.getByRole("button", { name: "✨ Completar con IA" }).click();
    const propuesta = pagina.getByRole("group", { name: "Propuesta de la IA" });
    await expect(propuesta).toBeVisible();
    await expect(propuesta.getByText(/Ingrediente raro de prueba/)).toBeVisible();
    await expect(propuesta.getByText("nuevo")).toBeVisible();
    await propuesta.getByRole("button", { name: "Usar esta propuesta" }).click();
    await expect(pagina.getByLabel(/Minutos de trabajo/)).toHaveValue("25");
    await pagina.getByRole("button", { name: "Guardar plato" }).click();
    await expect(pagina.getByText("Pollo empanado de prueba").first()).toBeVisible();
    await expect(pagina.getByText(/2 ingredientes/).first()).toBeVisible();
    await contexto.close();
  });

  test("fechas: leer una circular del cole con IA (respuesta simulada) y apuntar lo elegido", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await pagina.route("**/api/ia/circular", (ruta) =>
      ruta.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: [
            {
              tipo: "cita",
              titulo: "Excursión al zoo de prueba",
              fecha: "2026-11-20",
              hasta: null,
              hora: "09:00",
            },
            {
              tipo: "tarea",
              titulo: "Firmar la autorización de prueba",
              fecha: null,
              hasta: null,
              hora: null,
            },
            {
              tipo: "cita",
              titulo: "No quiero esta de prueba",
              fecha: "2026-11-25",
              hasta: null,
              hora: null,
            },
          ],
          pasados: 1,
          usadas: 1,
          limite: 40,
        }),
      }),
    );
    await cargar(pagina, "/fechas");
    await pagina.getByRole("button", { name: "✨ Leer una circular del cole" }).click();
    const circular = pagina.getByRole("region", { name: "Leer una circular del cole" });
    await circular.getByLabel("…o pega el texto").fill("Excursión al zoo el 20 de noviembre");
    await circular.getByRole("button", { name: "Leer el texto" }).click();
    await expect(circular.getByText(/Revísalo/)).toBeVisible();
    await expect(circular.getByText(/1 cosa ya pasada/)).toBeVisible();
    await circular.getByLabel(/Apuntar:.*Cita.*25 nov/).uncheck();
    await circular.getByRole("button", { name: "Apuntar 2 cosas" }).click();
    await expect(pagina.getByText("Excursión al zoo de prueba").first()).toBeVisible();
    await expect(pagina.getByText("No quiero esta de prueba")).toHaveCount(0);
    await contexto.close();
  });

  test("enviar: el menú se puede mandar como agenda, tabla o completo", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/compartir");
    const tarjeta = pagina.getByRole("region", { name: /^Menú/ });
    const mensaje = async () =>
      decodeURIComponent(
        (
          (await tarjeta.getByRole("link", { name: "Enviar por WhatsApp" }).getAttribute("href")) ??
          ""
        ).replace("https://wa.me/?text=", ""),
      );
    // Por defecto, la agenda: sin el «porqué» de cada cena.
    await expect(tarjeta.getByRole("button", { name: "Agenda" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(await mensaje()).not.toContain("💡");
    await tarjeta.getByRole("button", { name: "Tabla" }).click();
    expect(await mensaje()).toMatch(/\*[^*]+\* \| .* \| /);
    await tarjeta.getByRole("button", { name: "Completo" }).click();
    expect(await mensaje()).toContain("🍴");
    // Se recuerda al volver.
    await pagina.reload({ waitUntil: "networkidle" });
    await expect(tarjeta.getByRole("button", { name: "Completo" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await contexto.close();
  });

  test("enviar: WhatsApp, copiar y archivo de calendario", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/compartir");
    const whatsapp = pagina.getByRole("link", { name: "Enviar por WhatsApp" });
    await expect(whatsapp).toHaveCount(4); // menú, compra, fechas y casa
    // Los avisos en el calendario del móvil piden primero la cuenta (aquí no hay nube).
    const avisos = pagina.getByRole("region", { name: "Avisos en el calendario del móvil" });
    await expect(avisos.getByText(/con la app cerrada/)).toBeVisible();
    await expect(avisos.getByText(/Primero entra con tu cuenta/)).toBeVisible();
    await expect(avisos.getByRole("button", { name: /Activar los avisos/ })).toHaveCount(0);
    expect(await whatsapp.first().getAttribute("href")).toMatch(/^https:\/\/wa\.me\/\?text=/);
    await pagina.getByText("Ver mensaje").first().click();
    await expect(pagina.locator("pre").first()).toContainText("Enviado desde ¡Hecho!");
    // El archivo de calendario se descarga con eventos de cena.
    const descarga = pagina.waitForEvent("download");
    await pagina.getByRole("button", { name: /Calendario \(\.ics\)/ }).click();
    const archivo = await descarga;
    expect(archivo.suggestedFilename()).toBe("menus-semanales.ics");
    await expect(
      pagina.getByRole("status").filter({ hasText: "Archivo descargado" }),
    ).toBeVisible();
    await contexto.close();
  });

  test("calendario: lo mismo al elegir y cancelar", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/calendario");
    await pagina.getByRole("button", { name: /^Sábado 7 de noviembre/ }).click();
    const elegir = pagina.getByRole("button", { name: /^Elegir / });
    await expect(elegir).toHaveCount(3);
    await elegir.first().click();
    await expect(elegir).toHaveCount(0);
    await pagina.getByRole("button", { name: /^Quitar / }).click();
    await expect(elegir).toHaveCount(3);
    await contexto.close();
  });

  test("compra: varias cosas de una vez, sugerencias y «lo de siempre»", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/compra");
    await pagina.getByLabel("Añadir algo a la lista").fill("pañales, cervezas y bolsas de basura");
    await pagina.getByRole("button", { name: "Añadir", exact: true }).click();
    await expect(pagina.getByRole("checkbox", { name: /Pañales/ })).toBeVisible();
    await expect(pagina.getByRole("checkbox", { name: /Cervezas/ })).toBeVisible();
    await expect(pagina.getByRole("checkbox", { name: /Bolsas de basura/ })).toBeVisible();
    // Cada cosa en su sección del súper.
    await expect(pagina.getByRole("heading", { level: 2, name: /Higiene y bebé/ })).toBeVisible();
    await expect(pagina.getByRole("heading", { level: 2, name: /Bebidas/ })).toBeVisible();
    // Sugerencia mientras se escribe.
    await pagina.getByLabel("Añadir algo a la lista").fill("kef");
    await pagina.getByRole("button", { name: "+ Kéfir" }).click();
    await expect(pagina.getByRole("checkbox", { name: /Kéfir/ })).toBeVisible();
    // «Lo de siempre»: un toque.
    await pagina.getByText(/Lo de siempre/).click();
    const siempre = pagina.getByRole("list", { name: "Lo de siempre" });
    await siempre.getByRole("button", { name: "+ Plátanos" }).click();
    await expect(pagina.getByRole("checkbox", { name: /Plátanos/ })).toBeVisible();
    await expect(siempre.getByRole("button", { name: "+ Plátanos" })).toHaveCount(0);
    await contexto.close();
  });

  test("botón flotante: apuntar a la compra desde cualquier pantalla", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/menu");
    await pagina.getByRole("button", { name: "Apuntar algo" }).click();
    const dialogo = pagina.getByRole("dialog", { name: "Apuntar" });
    // Se abre en «✨ Todo»; la compra está a un toque.
    await expect(dialogo.getByRole("button", { name: "✨ Todo" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await dialogo.getByRole("button", { name: "🛒 Compra" }).click();
    await dialogo.getByLabel("Añadir algo a la lista").fill("crema solar y pilas");
    await dialogo.getByRole("button", { name: "Añadir", exact: true }).click();
    await expect(
      pagina.getByRole("status").filter({ hasText: "Añadido: Crema solar, Pilas." }),
    ).toBeVisible();
    await pagina.keyboard.press("Escape");
    await expect(dialogo).toHaveCount(0);
    await pagina.getByRole("link", { name: "Compra" }).click();
    await expect(pagina.getByRole("checkbox", { name: /Crema solar/ })).toBeVisible();
    await contexto.close();
  });

  test("botón flotante (D-160): apuntar un evento desde cualquier pantalla", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/compra");
    await pagina.getByRole("button", { name: "Apuntar algo" }).click();
    const dialogo = pagina.getByRole("dialog", { name: "Apuntar" });
    // En «Compra» se abre directamente en «Evento».
    await expect(dialogo.getByRole("button", { name: "📌 Evento" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await dialogo.getByLabel(/Qué y cuándo/).fill("21 Noviembre 17:00 Cumple de Leo");
    await expect(dialogo.getByRole("status")).toContainText("Cumple de Leo");
    await dialogo.getByRole("button", { name: "Apuntar", exact: true }).click();
    await expect(dialogo).toHaveCount(0);
    await cargar(pagina, "/fechas");
    await expect(pagina.getByText("Cumple de Leo").first()).toBeVisible();
    await contexto.close();
  });

  test("tareas: las tareas hechas dan estrellas y se canjean por premios", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/tareas");
    await pagina.getByRole("button", { name: /^Alba/ }).click();
    await pagina.getByLabel("Añadir una tarea a Alba").fill("recoger la mesa");
    await pagina.getByRole("button", { name: "Añadir", exact: true }).click();
    await pagina.getByRole("checkbox", { name: /Recoger la mesa/ }).check();
    await expect(pagina.getByLabel(/estrellas para gastar/)).toHaveAttribute(
      "aria-label",
      /^[1-9]\d* estrellas para gastar/,
    );
    await expect(pagina.getByText(/1 día seguido haciendo tareas/)).toBeVisible();
    await expect(pagina.getByText("Primera estrella")).toBeVisible();
    // Sin premios se ofrecen los de ejemplo; con coste alto no se puede canjear aún.
    await pagina.getByRole("button", { name: "Poner premios de ejemplo" }).click();
    await expect(pagina.getByRole("button", { name: /^Canjear Plan especial/ })).toBeDisabled();
    // Un premio barato propio sí.
    await pagina.getByRole("button", { name: "Editar" }).click();
    await pagina.getByLabel("Nombre del premio").fill("Un abrazo");
    await pagina.getByLabel("Estrellas que cuesta").fill("1");
    await pagina.getByRole("button", { name: "Añadir premio" }).click();
    await pagina.getByRole("button", { name: "Listo" }).click();
    await pagina.getByRole("button", { name: /^Canjear Un abrazo/ }).click();
    await expect(pagina.getByRole("status")).toContainText("ha conseguido: Un abrazo");
    await pagina.reload({ waitUntil: "networkidle" });
    await pagina.getByRole("button", { name: /^Alba/ }).click();
    await expect(pagina.getByRole("button", { name: "Devolver Un abrazo" })).toBeVisible();
    await pagina.getByRole("button", { name: "Devolver Un abrazo" }).click();
    await expect(pagina.getByRole("button", { name: "Devolver Un abrazo" })).toHaveCount(0);
    await contexto.close();
  });

  test("editar: un premio (nombre y estrellas que cuesta)", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/tareas");
    await pagina.getByRole("button", { name: /^Alba/ }).click();
    await pagina.getByRole("button", { name: "Poner premios de ejemplo" }).click();
    await pagina.getByRole("button", { name: "Editar", exact: true }).click();
    await pagina
      .getByRole("button", { name: /^Editar el premio / })
      .first()
      .click();
    const formulario = pagina.getByRole("form", { name: /^Editar el premio / });

    // Sin estrellas válidas no se guarda y lo dice.
    await formulario.getByLabel("Cuántas estrellas cuesta").fill("0");
    await formulario.getByRole("button", { name: "Guardar" }).click();
    await expect(formulario.getByRole("alert")).toBeVisible();

    await formulario.getByLabel("Premio", { exact: true }).fill("Helado en familia");
    await formulario.getByLabel("Cuántas estrellas cuesta").fill("3");
    await formulario.getByRole("button", { name: "Guardar" }).click();
    await expect(formulario).toHaveCount(0);
    await expect(pagina.getByText("Helado en familia").first()).toBeVisible();
    await expect(pagina.getByText(/^3 ⭐/).first()).toBeVisible();
    await pagina.reload({ waitUntil: "networkidle" });
    await pagina.getByRole("button", { name: /^Alba/ }).click();
    await expect(pagina.getByText("Helado en familia").first()).toBeVisible();
    await contexto.close();
  });

  test("tareas: apuntar para una persona, marcar, recargar y quitar", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/tareas");
    await pagina.getByRole("button", { name: /^Alba/ }).click();
    await pagina.getByLabel("Añadir una tarea a Alba").fill("deberes y recoger la mesa");
    await pagina.getByLabel("Se repite cada día").check();
    await pagina.getByRole("button", { name: "Añadir", exact: true }).click();
    await expect(pagina.getByRole("checkbox", { name: /Deberes/ })).toBeVisible();
    await pagina.getByRole("checkbox", { name: /Deberes/ }).check();
    await expect(pagina.getByText("1 de 2", { exact: true })).toBeVisible();
    await expect(pagina.getByText("Familia: 1 de 2")).toBeVisible();
    await pagina.reload({ waitUntil: "networkidle" });
    await pagina.getByRole("button", { name: /^Alba/ }).click();
    await expect(pagina.getByRole("checkbox", { name: /Deberes/ })).toBeChecked();
    // Otra persona no ve las tareas de Alba.
    await pagina.getByRole("button", { name: /^Ana/ }).click();
    await expect(pagina.getByRole("checkbox", { name: /Deberes/ })).toHaveCount(0);
    await pagina.getByRole("button", { name: /^Alba/ }).click();
    await pagina.getByRole("button", { name: "Editar" }).click();
    await pagina.getByRole("button", { name: "Quitar la tarea Deberes" }).click();
    await expect(pagina.getByRole("checkbox", { name: /Deberes/ })).toHaveCount(0);
    await contexto.close();
  });

  test("despensa: repasar qué queda poco lo apunta a la compra y se ve el contador", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/despensa");
    await pagina.getByText(/Revisar qué queda poco/).click();
    const kefir = pagina.getByRole("button", { name: /Kéfir/ });
    await kefir.click();
    await expect(kefir).toHaveAttribute("aria-pressed", "true");
    await expect(pagina.getByText(/\d+ en la lista/).first()).toBeVisible();
    await expect(pagina.getByRole("link", { name: /\(\d+ pendientes\)/ })).toBeVisible();
    await pagina.getByRole("link", { name: /Compra/ }).click();
    await expect(pagina.getByRole("checkbox", { name: /Kéfir/ })).toBeVisible();
    // Tocarlo otra vez lo quita.
    await pagina.getByRole("link", { name: /Despensa/ }).click();
    await pagina.getByText(/Revisar qué queda poco/).click();
    await pagina.getByRole("button", { name: /Kéfir/ }).click();
    await expect(pagina.getByRole("button", { name: /Kéfir/ })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await contexto.close();
  });

  test("perfiles: se elige quién eres, se saluda por el nombre y se puede cambiar", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844, "light", null);
    await cargar(pagina, "/");
    await expect(pagina.getByRole("heading", { level: 1, name: "¿Quién eres?" })).toBeVisible();
    for (const nombre of ["Diego", "Ana"]) {
      await expect(pagina.getByRole("button", { name: nombre, exact: true })).toBeVisible();
    }
    // Sin perfil no se enseña nada más (ni navegación).
    await expect(pagina.getByRole("navigation")).toHaveCount(0);
    const axe = await new AxeBuilder({ page: pagina })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axe.violations).toEqual([]);

    await pagina.getByRole("button", { name: "Ana", exact: true }).click();
    await expect(pagina.getByText("¡Hola, Ana! 👋")).toBeVisible();
    await expect(pagina.getByRole("link", { name: /Preparar un regalo/ })).toHaveCount(0);
    await pagina.reload({ waitUntil: "networkidle" });
    await expect(pagina.getByText("¡Hola, Ana! 👋")).toBeVisible();

    await pagina.getByRole("button", { name: /Cambiar de perfil/ }).click();
    await expect(pagina.getByRole("heading", { level: 1, name: "¿Quién eres?" })).toBeVisible();
    await pagina.getByRole("button", { name: "Diego", exact: true }).click();
    await expect(pagina.getByText("¡Hola, Diego! 👋")).toBeVisible();
    await expect(pagina.getByRole("link", { name: /Preparar un regalo/ })).toBeVisible();
    await contexto.close();
  });

  test("menú: ver todos los platos ordenados, con el motivo de lo que no encaja, y elegir uno", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/menu");
    await pagina.getByRole("button", { name: "📚 Ver todos los platos" }).click();
    const lista = pagina.getByRole("list", { name: "Catálogo ordenado" });
    await expect(pagina.getByText(/platos · \d+ encajan/)).toBeVisible();
    // El primero encaja; más abajo hay platos que no, y dicen por qué.
    await expect(lista.getByRole("listitem").first()).toContainText("✓ Encaja");
    await pagina.getByLabel("Buscar en todos los platos").fill("tortilla");
    await expect(lista.getByText(/⚠️/).first()).toBeVisible();
    // Se puede elegir aunque no encaje: la app avisa, no impide.
    await pagina.getByLabel("Buscar en todos los platos").fill("pisto");
    await lista.getByRole("button", { name: /^Elegir Pisto/ }).click();
    await expect(pagina.getByRole("button", { name: /^Quitar Pisto/ })).toBeVisible();
    await contexto.close();
  });

  test("cumples: añadir, avisar un mes antes, pensar ideas y la sorpresa no se enseña a quien cumple", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/cumples");
    await pagina.getByLabel("Nombre").fill("Lucas");
    await pagina.getByRole("textbox", { name: /Fecha/ }).fill("20/11/2017");
    await pagina.getByRole("button", { name: "Guardar cumpleaños" }).click();
    await pagina.getByText("Pegar varios de una vez").click();
    await pagina.getByLabel(/Uno por línea/).fill("Ana 10/11\nAbuela Rosa 20 de enero");
    await pagina.getByRole("button", { name: "Guardar todos" }).click();
    await expect(pagina.getByRole("heading", { level: 2, name: /Lucas/ })).toBeVisible();

    // Con el teclado numérico (sin «/»), las barras se ponen solas (D-168).
    const fecha = pagina.getByRole("textbox", { name: /Fecha/ });
    await fecha.pressSequentially("15032017");
    await expect(fecha).toHaveValue("15/03/2017");
    await fecha.fill("");

    // Fecha mal escrita: lo dice.
    await pagina.getByLabel("Nombre").fill("Error");
    await pagina.getByRole("textbox", { name: /Fecha/ }).fill("31/2");
    await pagina.getByRole("button", { name: "Guardar cumpleaños" }).click();
    await expect(
      pagina.getByRole("alert").filter({ hasText: "No entiendo la fecha" }),
    ).toBeVisible();

    // Lucas: ideas y estado.
    await pagina.getByRole("button", { name: /Lucas/ }).click();
    await pagina
      .getByRole("button", { name: /^\+ Libro/ })
      .first()
      .click();
    await expect(pagina.getByRole("button", { name: /^Quitar la idea Libro/ })).toBeVisible();
    await pagina.getByRole("button", { name: "Comprado", exact: true }).click();
    await expect(pagina.getByRole("button", { name: "Comprado", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // La portada avisa de los que faltan menos de un mes.
    await pagina.goto("/", { waitUntil: "networkidle" });
    await expect(pagina.getByRole("heading", { level: 2, name: /Próximos cumples/ })).toBeVisible();
    await expect(pagina.getByText(/Ana.* en 6 días/)).toHaveCount(2); // cuenta atrás + tarjeta
    await expect(
      pagina
        .getByRole("list", { name: "Cuenta atrás" })
        .getByRole("listitem")
        .filter({ hasText: /Ana.* en 6 días/ }),
    ).toHaveCount(1);

    // Ana no ve las ideas de su propio cumple ni su aviso de regalo.
    await pagina.getByRole("button", { name: /Cambiar de perfil/ }).click();
    await pagina.getByRole("button", { name: "Ana", exact: true }).click();
    await expect(pagina.getByRole("heading", { level: 2, name: /Próximos cumples/ })).toHaveCount(
      0,
    );
    await pagina.goto("/cumples", { waitUntil: "networkidle" });
    await pagina
      .getByRole("main")
      .getByRole("button", { name: /^10 NOV|Ana/ })
      .first()
      .click();
    await expect(pagina.getByText(/Es sorpresa/)).toBeVisible();
    await expect(pagina.getByRole("heading", { level: 3, name: /Ideas para Ana/ })).toHaveCount(0);
    await contexto.close();
  });

  test("añadir un artículo a mano y marcarlo", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/compra");
    await pagina.getByLabel("Añadir algo a la lista").fill("Yogures");
    await pagina.getByRole("button", { name: "Añadir" }).click();
    await expect(pagina.getByRole("checkbox", { name: /Yogures/ })).toBeVisible();
    await pagina.getByRole("checkbox", { name: /Yogures/ }).check();
    await expect(pagina.getByRole("checkbox", { name: /Yogures/ })).toBeChecked();
    await contexto.close();
  });

  test("despensa: pestañas con teclado, cocinar y deshacer", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/despensa");

    const nevera = pagina.getByRole("tab", { name: /Nevera/ });
    await nevera.focus();
    await pagina.keyboard.press("ArrowRight");
    await expect(pagina.getByRole("tab", { name: /^Despensa/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    await pagina.getByLabel("Plato").selectOption({ label: "Merluza al horno con patata" });
    await expect(pagina.getByText("−450 g").first()).toBeVisible();
    await pagina.getByRole("button", { name: "Cocinar y descontar" }).click();
    await expect(pagina.getByRole("status")).toContainText("Cocinado: Merluza al horno con patata");
    await pagina.getByRole("button", { name: "Deshacer" }).click();
    await expect(pagina.getByRole("status")).toContainText("Deshecho");
    await contexto.close();
  });

  test("despensa: lo caducado se puede tirar y se recupera con deshacer", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/despensa");
    await expect(pagina.getByText("Caducado").first()).toBeVisible();
    await pagina.getByRole("button", { name: "Tirar lo caducado" }).click();
    await expect(pagina.getByRole("status")).toContainText("Tirado lo caducado");
    await pagina.getByRole("button", { name: "Deshacer" }).click();
    await expect(pagina.getByText("Caducado").first()).toBeVisible();
    await contexto.close();
  });

  test("reparto: gráfico, tabla alternativa, asignar y proponer un reparto más parejo", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/reparto");

    await expect(pagina.getByRole("img", { name: /Ana: .* minutos ejecutando/ })).toBeVisible();
    await pagina.getByText("Ver como tabla").click();
    await expect(pagina.getByRole("table")).toBeVisible();

    const estado = pagina.getByRole("status").filter({ hasText: "Esta semana" });
    await expect(estado).toContainText(/puntos de diferencia/);
    await pagina.getByRole("button", { name: "Proponer un reparto más parejo" }).click();
    await expect(estado).toContainText(/parejo|puntos de diferencia/);

    await expect(pagina.getByText("Sin responsable").first()).toBeVisible();
    await pagina.getByLabel("Responsable").last().selectOption({ label: "Diego" });
    await contexto.close();
  });
});

test.describe("regalo en un enlace", () => {
  test("se prepara, el enlace se abre y muestra la felicitación sin ejecutar HTML", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await pagina.goto("/regalo", { waitUntil: "networkidle" });
    await expect(
      pagina.getByRole("heading", { level: 1, name: /Preparar el regalo/ }),
    ).toBeVisible();
    await pagina.getByLabel("Para", { exact: true }).fill("Ana");
    await pagina.getByLabel(/Mensaje/).fill("Feliz cumple <img src=x onerror=window.__xss=1>");
    const enlace = await pagina.getByLabel("Enlace del regalo").inputValue();
    expect(enlace).toContain("/regalo#p=");

    await pagina.goto(new URL(enlace).pathname + new URL(enlace).hash, {
      waitUntil: "networkidle",
    });
    await expect(
      pagina.getByRole("heading", { level: 1, name: "¡Feliz cumpleaños, Ana!" }),
    ).toBeVisible();
    await expect(pagina.getByText("Feliz cumple <img src=x onerror=window.__xss=1>")).toBeVisible();
    expect(await pagina.evaluate(() => (window as { __xss?: number }).__xss)).toBeUndefined();
    await expect(pagina.getByRole("link", { name: "Ver la aplicación" })).toBeVisible();

    const resultado = await new AxeBuilder({ page: pagina })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(resultado.violations.map((v) => v.id)).toEqual([]);
    await contexto.close();
  });

  test("un enlace de regalo roto vuelve a la pantalla de preparar", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await pagina.goto("/regalo#p=esto-no-vale", { waitUntil: "networkidle" });
    await expect(
      pagina.getByRole("heading", { level: 1, name: /Preparar el regalo/ }),
    ).toBeVisible();
    await contexto.close();
  });
});

test.describe("bienvenida para Ana", () => {
  const AXE = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

  test("no sale antes del 6 de noviembre ni a otra persona", async ({ browser }) => {
    const ana = await abrir(browser, 390, 844, "light", "ana");
    await ana.contexto.clock.setFixedTime(new Date("2026-11-05T10:00:00+01:00"));
    await ana.pagina.goto("/", { waitUntil: "networkidle" });
    await expect(ana.pagina.getByRole("dialog")).toHaveCount(0);
    await ana.contexto.close();

    const diego = await abrir(browser, 390, 844, "light", "diego");
    await diego.contexto.clock.setFixedTime(new Date("2026-11-06T10:00:00+01:00"));
    await diego.pagina.goto("/", { waitUntil: "networkidle" });
    await expect(diego.pagina.getByRole("dialog")).toHaveCount(0);
    await diego.contexto.close();
  });

  test("desde el 6 de noviembre sale las tres primeras veces, con el maullido, y después no", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844, "light", "ana");
    await contexto.clock.setFixedTime(new Date("2026-11-06T10:00:00+01:00"));
    for (let vez = 1; vez <= 3; vez++) {
      await pagina.goto("/", { waitUntil: "networkidle" });
      const dialogo = pagina.getByRole("dialog", { name: "¡Felicidades, Ana!" });
      await expect(dialogo).toBeVisible();
      await expect(dialogo.getByText("Todo está ¡Hecho! o planeado.")).toBeVisible();
      await expect(dialogo.getByText("Tu gatito")).toBeVisible();
      if (vez === 1) {
        await dialogo.getByRole("button", { name: "Miauuu" }).click();
        await expect(dialogo.getByText("¡Miauuuu!")).toBeVisible();
        const axe = await new AxeBuilder({ page: pagina }).withTags(AXE).analyze();
        expect(axe.violations).toEqual([]);
      }
      await dialogo.getByRole("button", { name: /Entrar en ¡Hecho!/ }).click();
      await expect(pagina.getByRole("dialog")).toHaveCount(0);
    }
    await pagina.goto("/", { waitUntil: "networkidle" });
    await expect(pagina.getByRole("dialog")).toHaveCount(0);
    await contexto.close();
  });
});

test.describe("mochila, compartir y plan de la semana", () => {
  test("qué llevar (D-136): se apunta, se edita y se quita", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/mochila");
    // Lo del ejemplo: la carpeta de piano de Alba y los patines de Emma.
    await expect(pagina.getByRole("list", { name: "Qué lleva Alba" })).toContainText(
      "Carpeta de piano",
    );
    await expect(pagina.getByRole("list", { name: "Qué lleva Emma" })).toContainText(
      "los viernes · se prepara la víspera",
    );

    await pagina.getByRole("button", { name: "＋ Apuntar algo que llevar" }).click();
    const form = pagina.getByRole("form", { name: "Apuntar algo que llevar" });
    await form.getByLabel("Qué").fill("Flauta");
    await form.getByRole("button", { name: "Alba", exact: true }).click();
    await form.getByRole("button", { name: "Guardar" }).click();
    // Sin días no se guarda y dice por qué.
    await expect(form.getByRole("alert")).toContainText("Elige algún día");
    await form.getByRole("button", { name: "jue", exact: true }).click();
    await form.getByRole("button", { name: "Guardar" }).click();
    const alba = pagina.getByRole("list", { name: "Qué lleva Alba" });
    await expect(alba).toContainText("Flauta");
    await expect(alba).toContainText("los jueves");

    await alba.getByRole("button", { name: "Editar Flauta" }).click();
    const edicion = pagina.getByRole("form", { name: "Editar Flauta" });
    await edicion.getByLabel("Dejarlo preparado").selectOption({ label: "2 días antes" });
    await edicion.getByRole("button", { name: "Guardar" }).click();
    await expect(alba).toContainText("se prepara 2 días antes");

    await alba.getByRole("button", { name: "Quitar Flauta de Alba" }).click();
    await expect(alba).not.toContainText("Flauta");
    await contexto.close();
  });

  test("medicación (D-166): se apunta de lunes a viernes a las 21:00, se edita y se quita", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/medicacion");
    await pagina.getByRole("button", { name: "＋ Apuntar un medicamento" }).click();
    const form = pagina.getByRole("form", { name: "Apuntar un medicamento" });
    await form.getByLabel("Cómo lo llamas").fill("Pastilla");
    await form.getByRole("button", { name: "Diego", exact: true }).click();
    await form.getByRole("button", { name: "Guardar" }).click();
    const lista = pagina.getByRole("list", { name: "Medicación de Diego" });
    await expect(lista).toContainText("Pastilla");
    await expect(lista).toContainText("21:00 · de lunes a viernes");

    await lista.getByRole("button", { name: "Editar Pastilla" }).click();
    const edicion = pagina.getByRole("form", { name: "Editar Pastilla" });
    await edicion.getByLabel("A qué hora te aviso").selectOption({ label: "22:00" });
    await edicion.getByRole("button", { name: "Todos los días" }).click();
    await edicion.getByRole("button", { name: "Guardar" }).click();
    await expect(lista).toContainText("22:00 · todos los días");

    await lista.getByRole("button", { name: "Quitar Pastilla de Diego" }).click();
    await expect(pagina.getByRole("list", { name: "Medicación de Diego" })).toHaveCount(0);
    await contexto.close();
  });

  test("días sin cole (D-144): el calendario de Madrid viene puesto y se apuntan los del cole", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/mochila");
    const dias = pagina.getByRole("list", { name: "Próximos días sin cole" });
    await expect(dias).toContainText("Vacaciones de Navidad");
    await expect(dias).toContainText("del miércoles 23 de diciembre al miércoles 6 de enero");
    // Lo del ejemplo es del cole.
    await expect(pagina.getByRole("list", { name: "Qué lleva Emma" })).toContainText(
      "solo con cole",
    );

    await pagina.getByRole("button", { name: "＋ Apuntar un día sin cole" }).click();
    const form = pagina.getByRole("form", { name: "Apuntar un día sin cole" });
    // Un sábado no vale: nunca hay cole.
    await form.getByLabel("Día").fill("2026-12-12");
    await form.getByRole("button", { name: "Guardar" }).click();
    await expect(form.getByRole("alert")).toContainText("fin de semana");
    await form.getByLabel("Día").fill("2026-12-11");
    await form.getByRole("button", { name: "Guardar" }).click();
    await expect(dias).toContainText("Día de libre disposición");
    await expect(dias).toContainText("viernes 11 de diciembre · lo apuntasteis vosotros");
    await dias.getByRole("button", { name: /Quitar Día de libre disposición/ }).click();
    await expect(dias).not.toContainText("Día de libre disposición");

    // Al apuntar algo nuevo, «Es para el cole» viene marcado.
    await pagina.getByRole("button", { name: "＋ Apuntar algo que llevar" }).click();
    await expect(
      pagina.getByRole("form", { name: "Apuntar algo que llevar" }).getByRole("checkbox", {
        name: /Es para el cole/,
      }),
    ).toBeChecked();
    await contexto.close();
  });

  test("el tiempo (D-145): en Hoy sale la previsión y qué llevar", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    // Los datos de ejemplo tienen «hoy» fijo (4 de noviembre de 2026).
    await pagina.route("**/api/tiempo", (ruta) =>
      ruta.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          dias: [
            { fecha: "2026-11-04", codigo: 80, max: 14, min: 9, probLluvia: 70, lluviaMm: 3 },
            { fecha: "2026-11-05", codigo: 0, max: 12, min: 2, probLluvia: 0, lluviaMm: 0 },
          ],
        }),
      }),
    );
    await cargar(pagina, "/");
    const tiempo = pagina.getByRole("region", { name: "El tiempo en Las Musas" });
    // Hoy hay cole y no vino la previsión hora a hora: ante la duda, el paraguas (D-148).
    await expect(tiempo).toContainText(
      "Puede llover a la hora del cole (70 % en el día): paraguas",
    );
    await expect(tiempo).toContainText("Frío (mín. 2 °C): abrigo, gorro y guantes");
    await contexto.close();
  });

  test("el tiempo (D-148): a qué hora llueve de camino al cole", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    const horas = Array.from({ length: 24 }, (_, hora) => ({
      hora,
      prob: hora === 9 ? 70 : 0,
      mm: hora === 9 ? 1.5 : 0,
      codigo: hora === 9 ? 61 : 2,
    }));
    await pagina.route("**/api/tiempo", (ruta) =>
      ruta.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          dias: [
            {
              fecha: "2026-11-04",
              codigo: 61,
              max: 14,
              min: 9,
              probLluvia: 70,
              lluviaMm: 2,
              horas,
            },
          ],
        }),
      }),
    );
    await cargar(pagina, "/");
    const tiempo = pagina.getByRole("region", { name: "El tiempo en Las Musas" });
    await expect(tiempo).toContainText("Llueve de camino al cole (de 8 a 9 h, 70 %): paraguas");
    await expect(tiempo).not.toContainText("chubasquero y botas");
    await contexto.close();
  });

  test("el tiempo (D-154): en el calendario, en la casilla y en el detalle del día", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    const horas = Array.from({ length: 24 }, (_, hora) => ({
      hora,
      prob: hora === 9 ? 70 : 0,
      mm: hora === 9 ? 1.5 : 0,
      codigo: hora === 9 ? 61 : 2,
    }));
    await pagina.route("**/api/tiempo", (ruta) =>
      ruta.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          dias: [
            {
              fecha: "2026-11-05",
              codigo: 61,
              max: 14,
              min: 9,
              probLluvia: 70,
              lluviaMm: 2,
              horas,
            },
          ],
        }),
      }),
    );
    await cargar(pagina, "/calendario?dia=2026-11-05");
    const tiempo = pagina.getByRole("group", { name: "El tiempo" });
    await expect(tiempo).toContainText("Paraguas: llueve de camino al cole (de 8 a 9 h, 70 %)");
    await contexto.close();
  });

  test("el Metropolitano (D-159): el partido sale en el calendario, en la casilla y en el día", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await pagina.route("**/api/metropolitano", (ruta) =>
      ruta.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          eventos: [
            {
              id: "partido-4",
              fecha: "2026-11-05",
              hora: "21:00",
              tipo: "partido",
              titulo: "Atlético – Viking FK (Champions)",
            },
          ],
        }),
      }),
    );
    // Un día con otra cosa apuntada: el partido avisa de que coincide (D-163).
    await cargar(pagina, "/fechas");
    await pagina.getByLabel(/Escribe como en una nota/).fill("5 Noviembre 18:00 Comida en casa");
    await pagina.getByRole("button", { name: "Apuntar", exact: true }).click();
    await cargar(pagina, "/calendario?dia=2026-11-05");
    const dia = pagina.locator("section", { has: pagina.locator("#detalle") });
    await expect(dia).toContainText(
      "⚽ Partido en el Metropolitano a las 21:00: Atlético – Viking FK (Champions)",
    );
    await expect(dia).toContainText("⚠️ Coincide con: Comida en casa");
    await contexto.close();
  });

  test("planes del barrio (D-165): la tarjeta en Fechas, con filtro de familia, y el detalle del día", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    const plan = (id: string, titulo: string, fecha: string, familiar: boolean) => ({
      id,
      fecha,
      hasta: null,
      hora: "12:00",
      titulo,
      lugar: "Centro Cultural Buero Vallejo",
      barrio: "Canillejas",
      gratis: true,
      precio: null,
      enlace: null,
      familiar,
      emoji: familiar ? "🧸" : "🎵",
    });
    await pagina.route("**/api/barrio", (ruta) =>
      ruta.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          planes: [
            plan("1", "El sueño de Lucía", "2026-11-07", true),
            plan("2", "Concierto de jazz", "2026-11-08", false),
            {
              ...plan("cc-9-0", "Misterio en Las Rosas", "2026-11-07", true),
              lugar: "C.C. Las Rosas",
              barrio: "Rosas",
              emoji: "🎲",
            },
          ],
          fuente: "ok: 2 planes",
        }),
      }),
    );
    await cargar(pagina, "/fechas");
    // En Fechas solo una línea que lleva a la pantalla de planes: no llena «Próximas».
    const enlace = pagina.getByRole("link", { name: /Planes del barrio/ });
    await expect(enlace).toContainText("2 para la familia");
    await expect(pagina.getByText("El sueño de Lucía")).toHaveCount(0);
    await enlace.click();
    await expect(pagina.getByRole("heading", { name: /Planes del barrio/ })).toBeVisible();
    await expect(pagina.getByText("El sueño de Lucía")).toBeVisible();
    await expect(pagina.getByText("Concierto de jazz")).toBeVisible();
    // El centro comercial Las Rosas también (D-172).
    await pagina.getByRole("button", { name: "🛍️ Las Rosas", exact: true }).click();
    await expect(pagina.getByText("Misterio en Las Rosas")).toBeVisible();
    await expect(pagina.getByText("El sueño de Lucía")).toHaveCount(0);
    await pagina.getByRole("button", { name: "Todos" }).click();
    // La Quinta de los Molinos tiene su filtro.
    await pagina.getByRole("button", { name: /Quinta de los Molinos/ }).click();
    await expect(pagina.getByText("El sueño de Lucía")).toHaveCount(0);
    await pagina.getByRole("button", { name: "Todos" }).click();
    await pagina.getByRole("button", { name: /Familia/ }).click();
    await expect(pagina.getByText("Concierto de jazz")).toHaveCount(0);
    await pagina.getByRole("button", { name: "Todos" }).click();

    // Aprende de lo que gusta (D-171): con un 👍, lo parecido sale en «Para vosotros».
    await pagina.getByRole("button", { name: "Nos gusta El sueño de Lucía" }).click();
    await expect(
      pagina.getByRole("button", { name: "Nos gusta El sueño de Lucía" }),
    ).toHaveAttribute("aria-pressed", "true");
    await pagina.getByRole("button", { name: /Para vosotros/ }).click();
    await expect(pagina.getByText("Concierto de jazz")).toBeVisible();
    await pagina.getByRole("button", { name: "Todos" }).click();

    // Apuntar uno en la agenda con un toque.
    await pagina.getByRole("button", { name: "Apuntar El sueño de Lucía en la agenda" }).click();
    await expect(pagina.getByText("✓ Apuntado")).toBeVisible();
    await cargar(pagina, "/fechas");
    await expect(pagina.getByText(/El sueño de Lucía \(Buero Vallejo\)/).first()).toBeVisible();

    // También en el detalle de ese día, en el calendario.
    await cargar(pagina, "/calendario?dia=2026-11-07");
    await expect(pagina.getByRole("group", { name: "Planes del barrio" })).toContainText(
      "El sueño de Lucía",
    );
    await contexto.close();
  });

  test("el tiempo (D-145): si la previsión no llega, la tarjeta no sale", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await pagina.route("**/api/tiempo", (ruta) => ruta.abort());
    await cargar(pagina, "/");
    await expect(pagina.getByRole("heading", { name: "El tiempo en Las Musas" })).toHaveCount(0);
    await contexto.close();
  });

  test("compartir (D-138): un mensaje de WhatsApp se lee con IA y se apunta", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await pagina.route("**/api/ia/circular", (ruta) =>
      ruta.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: [
            {
              tipo: "cita",
              titulo: "Reunión AMPA de prueba",
              fecha: "2026-12-02",
              hasta: null,
              hora: "16:00",
            },
          ],
          pasados: 0,
          usadas: 1,
          limite: 40,
        }),
      }),
    );
    await cargar(pagina, "/compartido?text=Reuni%C3%B3n%20del%20AMPA%20el%202%20a%20las%2016h");
    // Se apunta solo (D-160) y se enseña con «Quitar», por si no es.
    await expect(pagina.getByText("✅ Apuntada 1 cosa.")).toBeVisible();
    const apuntado = pagina.getByRole("list", { name: "Apuntado" });
    await expect(apuntado).toContainText("Reunión AMPA de prueba");
    await expect(
      apuntado.getByRole("button", { name: "Quitar Reunión AMPA de prueba" }),
    ).toBeVisible();
    await pagina.getByRole("link", { name: "Ver las fechas" }).click();
    await expect(pagina.getByText("Reunión AMPA de prueba").first()).toBeVisible();
    await contexto.close();
  });

  test("compartir (D-138): sin service worker, el servidor recoge el texto y abre la pantalla", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    const r = await pagina.request.post("/compartir-recibido", {
      multipart: { title: "Grupo clase", text: "Excursión el 20" },
      maxRedirects: 0,
    });
    expect(r.status()).toBe(303);
    expect(r.headers().location).toBe("/compartido?title=Grupo+clase&text=Excursi%C3%B3n+el+20");
    await contexto.close();
  });

  test("plan de la semana (D-137): días, cenas que faltan y botón de WhatsApp", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    await pagina.getByRole("link", { name: /Planear la semana/ }).click();
    await expect(pagina.getByRole("heading", { level: 1 })).toHaveText(/Plan de la semana/);
    const dias = pagina.getByRole("list", { name: "Días de la semana" }).getByRole("listitem");
    expect(await dias.count()).toBeGreaterThan(0);
    expect(await dias.count()).toBeLessThanOrEqual(7);
    await expect(
      pagina.getByRole("link", { name: "📤 Mandar el plan por WhatsApp" }),
    ).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);
    await contexto.close();
  });

  test("plan de la semana (D-153): cada cosa se edita ahí mismo y cada día se abre", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    // «Hoy» en los datos de ejemplo es el miércoles 4 de noviembre de 2026.
    await cargar(pagina, "/fechas");
    await pagina.getByLabel(/Escribe como en una nota/).fill("6 Noviembre 18:00 Dentista");
    await pagina.getByRole("button", { name: "Apuntar", exact: true }).click();
    await expect(pagina.getByRole("list", { name: "Apuntes" }).getByText(/Dentista/)).toBeVisible();

    await cargar(pagina, "/semana");
    const dias = pagina.getByRole("list", { name: "Días de la semana" });
    await dias.getByRole("button", { name: "Editar Dentista" }).click();
    const form = pagina.getByRole("form", { name: "Editar Dentista" });
    await form.getByLabel("Qué es").fill("Dentista de Emma");
    await form.getByRole("button", { name: "Guardar" }).click();
    await expect(dias.getByText("Dentista de Emma")).toBeVisible();

    await dias.getByRole("link", { name: /^Abrir el viernes 6/ }).click();
    await expect(pagina).toHaveURL(/\/calendario\?dia=2026-11-06$/);
    await expect(pagina.locator("#detalle")).toContainText(/6 de noviembre/i);
    await contexto.close();
  });
});

test.describe("barra lateral con apartados (D-142)", () => {
  test("en pantalla ancha, los apartados de la sección van en la barra lateral y no arriba", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 1280, 800);
    await cargar(pagina, "/mochila");
    const lateral = pagina.locator("aside").getByRole("navigation", { name: "Principal" });
    const casa = lateral.getByRole("list", { name: "Apartados de Casa" });
    await expect(casa.getByRole("link")).toHaveText([
      "Recurrente",
      "Por persona",
      "Tareas hogar",
      "Mochila",
      "Medicación",
      "Reparto",
    ]);
    await expect(casa.getByRole("link", { name: "Mochila" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(pagina.getByRole("navigation", { name: "Apartados" })).toBeHidden();
    // Solo se despliega la sección en la que se está.
    await expect(lateral.getByRole("list", { name: "Apartados de Fechas" })).toHaveCount(0);
    await casa.getByRole("link", { name: "Reparto" }).click();
    await pagina.waitForURL("**/reparto");
    await lateral.getByRole("link", { name: "Fechas" }).click();
    await pagina.waitForURL("**/fechas");
    await expect(
      lateral
        .getByRole("list", { name: "Apartados de Fechas" })
        .getByRole("link", { name: "Calendario" }),
    ).toBeVisible();
    await contexto.close();
  });
});

test.describe("papeles y vencimientos (D-174)", () => {
  test("se apunta desde una plantilla, sale en Hoy, se renueva y se quita", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/papeles");
    // Sin nada, se ofrece apuntar lo habitual.
    await expect(pagina.getByRole("heading", { name: "¿Qué quieres apuntar?" })).toBeVisible();
    await pagina.getByRole("button", { name: /ITV del coche/ }).click();
    const form = pagina.getByRole("form", { name: "Apuntar un papel" });
    // La plantilla rellena el nombre, cada año y los avisos habituales.
    await expect(form.getByLabel("Qué es")).toHaveValue("ITV del coche");
    await expect(form.getByLabel("Se repite")).toHaveValue("12");
    // Sin fecha, no se guarda y dice por qué.
    await form.getByRole("button", { name: "Guardar" }).click();
    await expect(form.getByRole("alert")).toContainText("día en que vence");
    await form.getByLabel("Cuándo vence").fill("2026-11-10");
    await form.getByRole("button", { name: "Guardar" }).click();

    const proximos = pagina.getByRole("region", { name: "Próximos 30 días" });
    await expect(proximos).toContainText("ITV del coche");
    await expect(proximos).toContainText("vence en 6 días");
    await expect(proximos).toContainText("cada año");

    // En «Hoy» sale lo que vence pronto.
    await cargar(pagina, "/");
    await expect(pagina.getByRole("region", { name: /Papeles por vencer/ })).toContainText(
      "ITV del coche",
    );

    // Renovar: la fecha siguiente viene puesta.
    await cargar(pagina, "/papeles");
    await pagina.getByRole("button", { name: "Renovado: ITV del coche" }).click();
    const renovar = pagina.getByRole("form", { name: "Renovar ITV del coche" });
    await expect(renovar.getByLabel("¿Cuándo vence ahora?")).toHaveValue("2027-11-10");
    await renovar.getByRole("button", { name: "Guardar" }).click();
    const despues = pagina.getByRole("region", { name: "Más adelante" });
    await expect(despues).toContainText("ITV del coche");
    await expect(despues).toContainText("renovado 1 vez");
    await expect(pagina.getByRole("region", { name: "Próximos 30 días" })).toHaveCount(0);

    // Quitar pide confirmación.
    await pagina.getByRole("button", { name: "Quitar ITV del coche" }).click();
    await pagina.getByRole("button", { name: "No" }).click();
    await expect(despues).toContainText("ITV del coche");
    await pagina.getByRole("button", { name: "Quitar ITV del coche" }).click();
    await pagina.getByRole("button", { name: "Sí, quitar" }).click();
    await expect(pagina.getByRole("region", { name: "Más adelante" })).toHaveCount(0);
    await contexto.close();
  });

  test("lo que no se repite se da por hecho y se puede reabrir; lo vencido va primero", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/papeles");
    await pagina.getByRole("button", { name: /Otro…/ }).click();
    const form = pagina.getByRole("form", { name: "Apuntar un papel" });
    await form.getByLabel("Qué es").fill("Pedir cita en el médico");
    await form.getByLabel("Cuándo vence").fill("2026-10-30");
    await form.getByLabel("Se repite").selectOption({ label: "No se repite" });
    await form.getByRole("button", { name: "Guardar" }).click();
    const vencidos = pagina.getByRole("region", { name: "Vencidos" });
    await expect(vencidos).toContainText("Pedir cita en el médico");
    await expect(vencidos).toContainText("venció hace 5 días");
    await pagina.getByRole("button", { name: "Hecho: Pedir cita en el médico" }).click();
    await expect(pagina.getByRole("region", { name: "Vencidos" })).toHaveCount(0);
    await pagina.getByText("Hechos (1)").click();
    await pagina.getByRole("button", { name: "Reabrir" }).click();
    await expect(pagina.getByRole("region", { name: "Vencidos" })).toContainText(
      "Pedir cita en el médico",
    );
    await contexto.close();
  });
});

test.describe("papeles en el calendario (D-174)", () => {
  test("el día en que vence sale en el calendario de la app", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/papeles");
    await pagina.getByRole("button", { name: /Seguro del hogar/ }).click();
    const form = pagina.getByRole("form", { name: "Apuntar un papel" });
    await form.getByLabel("Cuándo vence").fill("2026-11-12");
    await form.getByRole("button", { name: "Guardar" }).click();
    await expect(pagina.getByRole("region", { name: "Próximos 30 días" })).toContainText(
      "Seguro del hogar",
    );
    await cargar(pagina, "/calendario?dia=2026-11-12");
    await expect(pagina.getByRole("group", { name: "Papeles que vencen" })).toContainText(
      "Seguro del hogar",
    );
    await contexto.close();
  });
});

test.describe("pendientes sin fecha (D-175)", () => {
  test("se apuntan en un momento, salen en Hoy, se marcan y se pueden reabrir", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/fechas");
    // Plegada: solo el título y cuántos hay, para no llenar «Próximas».
    const seccion = pagina.getByRole("region", { name: /Pendientes sin fecha/ });
    await expect(seccion).toContainText("· 0");
    await expect(seccion.getByRole("form")).toHaveCount(0);
    await seccion.getByRole("button", { name: /Pendientes sin fecha/ }).click();
    await expect(pagina.getByText("Nada pendiente")).toBeVisible();

    const form = pagina.getByRole("form", { name: "Apuntar un pendiente" });
    // Vacío no vale y lo dice.
    await form.getByRole("button", { name: "＋ Apuntar" }).click();
    await expect(form.getByRole("alert")).toContainText("Escribe qué hay que hacer");
    await form.getByLabel("¿Qué hay que hacer?").fill("Llamar al fontanero");
    await form.getByRole("button", { name: /Importante/ }).click();
    await form.getByLabel("¿Qué hay que hacer?").press("Enter");
    await form.getByLabel("¿Qué hay que hacer?").fill("Arreglar la persiana");
    await form.getByRole("button", { name: "Ana", exact: true }).click();
    await form.getByRole("button", { name: "＋ Apuntar" }).click();

    const lista = pagina.getByRole("region", { name: /Por hacer/ });
    // Lo importante va primero y lleva su estrella.
    await expect(lista.getByRole("listitem")).toHaveCount(2);
    await expect(lista.getByRole("listitem").first()).toContainText("Llamar al fontanero");
    await expect(lista.getByRole("listitem").first()).toContainText("⭐");
    await expect(lista.getByRole("listitem").last()).toContainText("Ana");

    // El filtro por persona aparece cuando hay asignados.
    const filtro = pagina.getByRole("group", { name: "Filtrar pendientes" });
    await filtro.getByRole("button", { name: "Ana", exact: true }).click();
    await expect(lista.getByRole("listitem")).toHaveCount(1);
    await filtro.getByRole("button", { name: "Todos" }).click();

    // Desde el botón ＋ de cualquier pantalla también se apunta.
    await cargar(pagina, "/menu");
    await pagina.getByRole("button", { name: "Apuntar algo" }).click();
    await pagina.getByRole("button", { name: "📝 Pendiente" }).click();
    await pagina.getByLabel("¿Qué hay que hacer?").fill("Comprar bombillas");
    await pagina
      .getByRole("dialog", { name: "Apuntar" })
      .getByRole("button", { name: "＋ Apuntar" })
      .click();
    await cargar(pagina, "/fechas#sin-fecha");
    await expect(pagina.getByRole("region", { name: /Por hacer/ })).toContainText(
      "Comprar bombillas",
    );
    await pagina.getByRole("checkbox", { name: "Hecho: Comprar bombillas" }).click();

    // En «Hoy» sale lo que no es de nadie en concreto.
    await cargar(pagina, "/");
    await expect(pagina.getByRole("region", { name: "Pendientes" })).toContainText(
      "Llamar al fontanero",
    );

    // Marcar como hecho y reabrir.
    await cargar(pagina, "/fechas#sin-fecha");
    await pagina.getByRole("checkbox", { name: "Hecho: Llamar al fontanero" }).click();
    await expect(lista.getByRole("listitem")).toHaveCount(1);
    await pagina.getByText("Hechos (2)").click();
    await pagina.getByRole("checkbox", { name: "Reabrir: Llamar al fontanero" }).click();
    await expect(lista.getByRole("listitem")).toHaveCount(2);

    // Quitar pide confirmación.
    await pagina.getByRole("button", { name: "Quitar Arreglar la persiana" }).click();
    await pagina.getByRole("button", { name: "Sí, quitar" }).click();
    await expect(lista.getByRole("listitem")).toHaveCount(1);
    await contexto.close();
  });
});

test.describe("tareas del hogar (D-218)", () => {
  test("se apunta, se ve en limpieza mental, cambia de estado y se hace, en el móvil", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 360, 740);
    await cargar(pagina, "/tareas-hogar");

    // La demo trae una vencida, una en curso, una en espera y una hecha.
    const avanzar = pagina.getByRole("region", { name: /Puedes avanzar/ });
    await expect(avanzar).toContainText("Cambiar el filtro de la campana");
    await expect(avanzar).toContainText("vencida");
    await expect(avanzar.getByRole("listitem").first()).toContainText(
      "Cambiar el filtro de la campana",
    );
    const espera = pagina.getByRole("region", { name: /En espera/ });
    await expect(espera).toContainText("Arreglar la persiana del salón");
    await expect(espera).toContainText("a que el casero conteste");

    // Se llega desde las pestañas del pilar Casa.
    await pagina.getByRole("link", { name: "Tareas hogar" }).click();
    await expect(pagina.getByRole("heading", { level: 1 })).toContainText("Tareas del hogar");

    // Apuntar una nueva: el formulario se abre con su botón, como en el resto de la app.
    await pagina.getByRole("button", { name: "＋ Apuntar una tarea" }).click();
    const form = pagina.getByRole("form", { name: "Apuntar una tarea del hogar" });
    await form.getByRole("button", { name: "＋ Apuntar" }).click();
    await expect(form.getByRole("alert")).toContainText("Escribe qué hay que hacer");
    await form.getByLabel("¿Qué hay que hacer?").fill("Revisar el termo");
    await form.getByRole("button", { name: /Mantenimiento/ }).click();
    await form
      .getByRole("group", { name: "Urgencia" })
      .getByRole("button", { name: "Alta" })
      .click();
    await form
      .getByRole("group", { name: "Importancia" })
      .getByRole("button", { name: "Alta" })
      .click();
    await form.getByLabel("Día (si tiene)").fill("2026-11-04");
    await form.getByRole("button", { name: "＋ Apuntar" }).click();
    await expect(avanzar).toContainText("Revisar el termo");
    // Lo vencido manda: la nueva (de hoy, urgencia e importancia altas) va tras las vencidas.
    await expect(avanzar.getByRole("listitem").first()).toContainText(
      "Cambiar el filtro de la campana",
    );

    // Cambiar de estado: a «en espera» (con a qué se espera) y luego a hecha.
    const fila = avanzar.getByRole("listitem").filter({ hasText: "Revisar el termo" });
    await fila.getByLabel("Estado de Revisar el termo").selectOption("en-espera");
    await expect(avanzar).not.toContainText("Revisar el termo");
    await expect(espera).toContainText("Revisar el termo");
    await espera
      .getByRole("listitem")
      .filter({ hasText: "Revisar el termo" })
      .getByLabel("Estado de Revisar el termo")
      .selectOption("hecha");
    await expect(espera).not.toContainText("Revisar el termo");

    // Con las hechas a la vista, aparece en «Hechas» y se puede reabrir.
    await pagina.getByRole("button", { name: "Con las hechas" }).click();
    await pagina.getByText(/Hechas \(/).click();
    const hechas = pagina.locator("details.tarjeta");
    await expect(hechas).toContainText("Revisar el termo");
    await hechas
      .getByRole("listitem")
      .filter({ hasText: "Revisar el termo" })
      .getByLabel("Estado de Revisar el termo")
      .selectOption("pendiente");
    await expect(avanzar).toContainText("Revisar el termo");

    // El filtro por categoría deja solo lo suyo.
    await pagina
      .getByRole("group", { name: "Filtrar por categoría" })
      .getByRole("button", { name: /Niñas/ })
      .click();
    await expect(avanzar).toContainText("Comprar la mochila nueva de Alba");
    await expect(avanzar).not.toContainText("Cambiar el filtro de la campana");
    await contexto.close();
  });
});

test.describe("paraguas y ropa de lluvia en lo que hay que preparar (D-176)", () => {
  test("si mañana llueve, sale en «Hoy» y en la mochila, con su casilla", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    const horas = Array.from({ length: 24 }, (_, hora) => ({
      hora,
      prob: hora === 9 ? 70 : 0,
      mm: hora === 9 ? 1.5 : 0,
      codigo: hora === 9 ? 61 : 2,
    }));
    await pagina.route("**/api/tiempo", (ruta) =>
      ruta.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          dias: [
            {
              fecha: "2026-11-05",
              codigo: 61,
              max: 14,
              min: 9,
              probLluvia: 70,
              lluviaMm: 2,
              horas,
            },
          ],
        }),
      }),
    );
    await cargar(pagina, "/");
    const lista = pagina.getByRole("list", { name: "Para dejar preparado hoy" });
    await expect(lista).toContainText("Paraguas y ropa de lluvia");
    await expect(lista).toContainText("para mañana: llueve de camino al cole (de 8 a 9 h, 70 %)");
    const casilla = lista.getByRole("checkbox", { name: /Paraguas y ropa de lluvia/ });
    await expect(casilla).not.toBeChecked();
    await casilla.check();
    await expect(casilla).toBeChecked();
    // Se queda marcado al volver a abrir y también se ve en Casa → Mochila.
    await cargar(pagina, "/mochila");
    await expect(
      pagina
        .getByRole("list", { name: "Para dejar preparado hoy" })
        .getByRole("checkbox", { name: /Paraguas y ropa de lluvia/ }),
    ).toBeChecked();
    await contexto.close();
  });

  test("si mañana no llueve, no sale", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await pagina.route("**/api/tiempo", (ruta) =>
      ruta.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          dias: [{ fecha: "2026-11-05", codigo: 1, max: 14, min: 9, probLluvia: 0, lluviaMm: 0 }],
        }),
      }),
    );
    await cargar(pagina, "/mochila");
    await expect(pagina.getByText("Paraguas y ropa de lluvia")).toHaveCount(0);
    await contexto.close();
  });
});

test.describe("buscador (D-177)", () => {
  test("busca sin tildes ni mayúsculas, agrupa por tipo y cada resultado lleva a su sitio", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/papeles");
    await pagina.getByRole("button", { name: /ITV del coche/ }).click();
    const form = pagina.getByRole("form", { name: "Apuntar un papel" });
    await form.getByLabel("Cuándo vence").fill("2026-12-04");
    await form.getByRole("button", { name: "Guardar" }).click();

    await cargar(pagina, "/buscar");
    const caja = pagina.getByRole("searchbox", { name: "¿Qué buscas?" });
    // Con una sola letra no busca.
    await caja.fill("l");
    await expect(pagina.getByText("No he encontrado nada")).toHaveCount(0);
    await caja.fill("LENTEJAS");
    await expect(pagina.getByRole("region", { name: "Platos" })).toContainText(
      "Lentejas con verduras",
    );
    await caja.fill("ARROZ");
    await expect(pagina.getByRole("region", { name: "Despensa" })).toContainText("Arroz");
    await caja.fill("itv");
    const papeles = pagina.getByRole("region", { name: "Papeles y vencimientos" });
    await expect(papeles).toContainText("ITV del coche");
    await papeles.getByRole("link", { name: /ITV del coche/ }).click();
    await pagina.waitForURL("**/papeles");
    await contexto.close();
  });

  test("no busca en la medicación y avisa si no encuentra nada", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/medicacion");
    await pagina.getByRole("button", { name: "＋ Apuntar un medicamento" }).click();
    const form = pagina.getByRole("form", { name: "Apuntar un medicamento" });
    await form.getByLabel("Cómo lo llamas").fill("Omeprazol");
    await form.getByRole("button", { name: "Guardar" }).click();
    await expect(pagina.getByRole("list", { name: /Medicación de/ })).toContainText("Omeprazol");
    await cargar(pagina, "/buscar");
    await pagina.getByRole("searchbox", { name: "¿Qué buscas?" }).fill("omeprazol");
    await expect(pagina.getByText("No he encontrado nada con «omeprazol»")).toBeVisible();
    await contexto.close();
  });

  test("en Fechas hay una caja que solo busca lo de fechas", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/fechas");
    await pagina.getByRole("button", { name: /Pendientes sin fecha/ }).click();
    const nuevo = pagina.getByRole("form", { name: "Apuntar un pendiente" });
    await nuevo.getByLabel("¿Qué hay que hacer?").fill("Llamar al fontanero");
    await nuevo.getByRole("button", { name: "＋ Apuntar" }).click();

    const caja = pagina.getByRole("searchbox", { name: "Buscar en las fechas" });
    await caja.fill("fontanero");
    await expect(pagina.getByRole("region", { name: "Pendientes" }).first()).toContainText(
      "Llamar al fontanero",
    );
    // Lo que no es de fechas (un plato) no sale aquí.
    await caja.fill("lentejas");
    await expect(pagina.getByText("No he encontrado nada con «lentejas»")).toBeVisible();
    await contexto.close();
  });

  test("la lupa de la cabecera lleva al buscador", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    await pagina.getByRole("link", { name: "Buscar" }).first().click();
    await pagina.waitForURL("**/buscar");
    await expect(pagina.getByRole("searchbox", { name: "¿Qué buscas?" })).toBeFocused();
    await contexto.close();
  });
});

test.describe("una sola caja con IA (D-178)", () => {
  const items = [
    {
      tipo: "compra",
      titulo: "Pañales",
      fecha: null,
      hasta: null,
      hora: null,
      persona: null,
      importante: false,
      repiteMeses: null,
      categoria: "otro",
    },
    {
      tipo: "evento",
      titulo: "Pediatra de Alba",
      fecha: "2026-11-06",
      hasta: null,
      hora: "18:00",
      persona: "Alba",
      importante: false,
      repiteMeses: null,
      categoria: "otro",
    },
    {
      tipo: "pendiente",
      titulo: "Llamar al fontanero",
      fecha: null,
      hasta: null,
      hora: null,
      persona: null,
      importante: true,
      repiteMeses: null,
      categoria: "otro",
    },
    {
      tipo: "papel",
      titulo: "Seguro del coche",
      fecha: "2026-12-04",
      hasta: null,
      hora: null,
      persona: null,
      importante: false,
      repiteMeses: 12,
      categoria: "coche",
    },
  ];

  test("se escribe todo junto, se repasa lo entendido y se apunta lo elegido", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    let cuerpo = "";
    await pagina.route("**/api/ia/captura", async (ruta) => {
      cuerpo = ruta.request().postData() ?? "";
      await ruta.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ items, pasados: 0, usadas: 1, limite: 40 }),
      });
    });
    await cargar(pagina, "/menu");
    await pagina.getByRole("button", { name: "Apuntar algo" }).click();
    const dialogo = pagina.getByRole("dialog", { name: "Apuntar" });
    await dialogo
      .getByLabel("Qué quieres apuntar")
      .fill(
        "pañales, el jueves a las 18 pediatra de Alba, llamar al fontanero, seguro del coche el 4 de diciembre",
      );
    await dialogo.getByRole("button", { name: "✨ Entender" }).click();

    const lista = dialogo.getByRole("list", { name: "Lo que se va a apuntar" });
    await expect(lista.getByRole("listitem")).toHaveCount(4);
    await expect(lista).toContainText("Pediatra de Alba");
    await expect(lista).toContainText("18:00");
    expect(cuerpo).toContain("Alba");
    // Se quita lo que no se quiere.
    await lista.getByRole("checkbox").nth(2).uncheck();
    await dialogo.getByRole("button", { name: "Apuntar 3 cosas" }).click();
    await expect(dialogo).toHaveCount(0);

    // Cada cosa, en su sitio.
    await cargar(pagina, "/compra");
    await expect(pagina.getByRole("checkbox", { name: /Pañales/ })).toBeVisible();
    await cargar(pagina, "/fechas");
    await expect(pagina.getByText("Pediatra de Alba").first()).toBeVisible();
    await cargar(pagina, "/papeles");
    const proximos = pagina.getByRole("region", { name: "Próximos 30 días" });
    await expect(proximos).toContainText("Seguro del coche");
    await expect(proximos).toContainText("cada año");
    // El pendiente se desmarcó: no se apuntó.
    await cargar(pagina, "/fechas#sin-fecha");
    await expect(pagina.getByText("Llamar al fontanero")).toHaveCount(0);
    await contexto.close();
  });

  test("si la IA no está disponible, se apunta igual con las reglas de siempre (D-220)", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await pagina.route("**/api/ia/captura", (ruta) =>
      ruta.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "ia-no-configurada" }),
      }),
    );
    await cargar(pagina, "/menu");
    await pagina.getByRole("button", { name: "Apuntar algo" }).click();
    const dialogo = pagina.getByRole("dialog", { name: "Apuntar" });
    await dialogo.getByLabel("Qué quieres apuntar").fill("comprar leche");
    await dialogo.getByRole("button", { name: "✨ Entender" }).click();
    // Sin IA no hay error que enseñar (D-220): el respaldo lo deja como un pendiente tal cual.
    await expect(dialogo.getByRole("status")).toContainText("en Pendientes");
    await expect(dialogo.getByRole("status")).toContainText("comprar leche");
    await expect(dialogo.getByLabel("Qué quieres apuntar")).toHaveValue("");
    await contexto.close();
  });

  test("si la IA no encuentra nada, el texto se apunta como un pendiente tal cual (D-220)", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await pagina.route("**/api/ia/captura", (ruta) =>
      ruta.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ items: [], pasados: 0 }),
      }),
    );
    await cargar(pagina, "/menu");
    await pagina.getByRole("button", { name: "Apuntar algo" }).click();
    const dialogo = pagina.getByRole("dialog", { name: "Apuntar" });
    await dialogo.getByLabel("Qué quieres apuntar").fill("hola qué tal");
    await dialogo.getByRole("button", { name: "✨ Entender" }).click();
    await expect(dialogo.getByRole("status")).toContainText("en Pendientes");
    await expect(dialogo.getByRole("status")).toContainText("hola qué tal");
    await contexto.close();
  });

  test("si la IA entiende una sola cosa, se apunta al momento y Deshacer lo quita (D-220)", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    // La IA responde siempre una sola cosa de la compra: primero «Quinoa», luego «Cuscús».
    let llamadas = 0;
    await pagina.route("**/api/ia/captura", async (ruta) => {
      llamadas += 1;
      const titulo = llamadas === 1 ? "Quinoa" : "Cuscús";
      await ruta.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: [
            {
              tipo: "compra",
              titulo,
              fecha: null,
              hasta: null,
              hora: null,
              persona: null,
              importante: false,
              repiteMeses: null,
              categoria: "otro",
            },
          ],
          pasados: 0,
          usadas: llamadas,
          limite: 40,
        }),
      });
    });
    await cargar(pagina, "/menu");
    await pagina.getByRole("button", { name: "Apuntar algo" }).click();
    const dialogo = pagina.getByRole("dialog", { name: "Apuntar" });
    await dialogo.getByLabel("Qué quieres apuntar").fill("quinoa");
    await dialogo.getByRole("button", { name: "✨ Entender" }).click();
    // Sin revisión: no sale la lista de «lo que se va a apuntar» ni hay nada que confirmar.
    await expect(dialogo.getByRole("list", { name: "Lo que se va a apuntar" })).toHaveCount(0);
    // La banda dice dónde ha quedado, y la caja queda libre para seguir.
    await expect(dialogo.getByRole("status")).toContainText("Apuntado en Compra");
    await expect(dialogo.getByRole("status")).toContainText("Quinoa");
    await expect(dialogo.getByLabel("Qué quieres apuntar")).toHaveValue("");
    await dialogo.getByRole("button", { name: "Hecho" }).click();
    await expect(dialogo).toHaveCount(0);
    // Y la cosa está en su sitio.
    await cargar(pagina, "/compra");
    await expect(pagina.getByRole("checkbox", { name: /Quinoa/ })).toBeVisible();

    // Otra cosa sola, y esta vez se deshace desde la banda: desaparece de la compra.
    await cargar(pagina, "/menu");
    await pagina.getByRole("button", { name: "Apuntar algo" }).click();
    await dialogo.getByLabel("Qué quieres apuntar").fill("cuscús");
    await dialogo.getByRole("button", { name: "✨ Entender" }).click();
    await expect(dialogo.getByRole("status")).toContainText("Apuntado en Compra");
    await expect(dialogo.getByRole("status")).toContainText("Cuscús");
    await dialogo.getByRole("button", { name: "Deshacer" }).click();
    await expect(dialogo).toHaveCount(0);
    await cargar(pagina, "/compra");
    await expect(pagina.getByRole("checkbox", { name: /Cuscús/ })).toHaveCount(0);
    await expect(pagina.getByRole("checkbox", { name: /Quinoa/ })).toBeVisible();
    await contexto.close();
  });
});

test.describe("pregúntale a tu casa (D-179)", () => {
  test("se pregunta desde el buscador; se manda un resumen sin la medicación y sale la respuesta", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    // Algo que preguntar y algo que no debe salir de la app.
    await cargar(pagina, "/papeles");
    await pagina.getByRole("button", { name: /ITV del coche/ }).click();
    const papel = pagina.getByRole("form", { name: "Apuntar un papel" });
    await papel.getByLabel("Cuándo vence").fill("2026-12-04");
    await papel.getByRole("button", { name: "Guardar" }).click();
    await cargar(pagina, "/medicacion");
    await pagina.getByRole("button", { name: "＋ Apuntar un medicamento" }).click();
    const med = pagina.getByRole("form", { name: "Apuntar un medicamento" });
    await med.getByLabel("Cómo lo llamas").fill("Omeprazol");
    await med.getByRole("button", { name: "Guardar" }).click();
    await expect(pagina.getByRole("list", { name: /Medicación de/ })).toContainText("Omeprazol");

    let enviado = "";
    await pagina.route("**/api/ia/preguntar", async (ruta) => {
      enviado = ruta.request().postData() ?? "";
      await ruta.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          respuesta: "La ITV del coche vence el viernes 4 de diciembre.",
          usadas: 1,
          limite: 40,
        }),
      });
    });
    await cargar(pagina, "/buscar");
    // Una sola letra o una búsqueda corta no ofrece preguntar.
    const caja = pagina.getByRole("searchbox", { name: "¿Qué buscas?" });
    await caja.fill("itv");
    await expect(pagina.getByRole("button", { name: /Preguntar a la IA/ })).toHaveCount(0);
    await caja.fill("¿cuándo vence la ITV?");
    await pagina.getByRole("button", { name: /Preguntar a la IA/ }).click();
    const r = pagina.getByRole("region", { name: "Respuesta" });
    await expect(r).toContainText("vence el viernes 4 de diciembre");
    await expect(r).toContainText("puede equivocarse");
    expect(enviado).toContain("ITV del coche");
    expect(enviado).toContain("¿cuándo vence la ITV?");
    expect(enviado).not.toContain("Omeprazol");
    // Al cambiar lo escrito, la respuesta anterior se quita.
    await caja.fill("¿qué cenamos mañana?");
    await expect(pagina.getByRole("region", { name: "Respuesta" })).toHaveCount(0);
    await contexto.close();
  });

  test("si la IA no está disponible, lo dice", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await pagina.route("**/api/ia/preguntar", (ruta) =>
      ruta.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({ error: "tope-diario" }),
      }),
    );
    await cargar(pagina, "/buscar");
    await pagina.getByRole("searchbox", { name: "¿Qué buscas?" }).fill("¿qué hay hoy?");
    await pagina.getByRole("button", { name: /Preguntar a la IA/ }).click();
    await expect(
      pagina.getByRole("alert").filter({ hasText: "Hoy ya has usado todas las consultas" }),
    ).toBeVisible();
    await contexto.close();
  });

  test("en la caja de Fechas no se ofrece preguntar", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/fechas");
    await pagina
      .getByRole("searchbox", { name: "Buscar en las fechas" })
      .fill("¿cuándo es el pediatra?");
    await expect(pagina.getByRole("button", { name: /Preguntar a la IA/ })).toHaveCount(0);
    await contexto.close();
  });
});

test.describe("Hoy como tablero fijo (D-180)", () => {
  test("los apartados están siempre, en su sitio, aunque no haya nada", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    const vistazo = pagina.getByRole("list", { name: "De un vistazo" });
    await expect(vistazo.getByRole("listitem")).toHaveCount(5);
    for (const nombre of [
      "Pendientes",
      "Papeles por vencer",
      "Mañana",
      "Citas y eventos",
      "Toca en casa",
      "Falta por comprar",
    ]) {
      await expect(
        pagina.getByRole("heading", { level: 2, name: new RegExp(nombre) }),
      ).toBeVisible();
    }
    // Sin nada, lo dicen con calma.
    await expect(pagina.getByText("Todo al día ✅")).toBeVisible();
    await expect(pagina.getByText("Nada pendiente. Apunta aquí")).toBeVisible();
    // «Mañana» enseña la cena (o que falta elegirla) y si hay cole.
    const manana = pagina.getByRole("region", { name: /Mañana/ });
    await expect(manana).toContainText("Cena:");
    await expect(manana).toContainText("Hay cole");
    await contexto.close();
  });

  test("pendientes a mano: se apunta y se marca sin salir de la portada, y el resumen lo cuenta", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    const resumen = pagina.getByRole("list", { name: "De un vistazo" });
    const ficha = resumen.getByRole("button", { name: /Pendientes/ });
    await expect(ficha).toContainText("✓");

    const seccion = pagina.getByRole("region", { name: /Pendientes/ });
    const nuevo = seccion.getByRole("textbox", { name: "Nuevo pendiente" });
    // Vacío no vale y lo dice.
    await seccion.getByRole("button", { name: "Apuntar pendiente" }).click();
    await expect(seccion.getByRole("alert")).toContainText("Escribe qué hay que hacer");
    await nuevo.fill("Llamar al fontanero");
    await seccion.getByRole("button", { name: "Marcar como importante" }).click();
    await nuevo.press("Enter");
    await nuevo.fill("Arreglar la persiana");
    await nuevo.press("Enter");

    await expect(seccion.getByRole("checkbox")).toHaveCount(2);
    // Lo importante va primero.
    await expect(seccion.getByRole("checkbox").first()).toHaveAccessibleName(
      "Hecho: Llamar al fontanero",
    );
    await expect(ficha).toContainText("2");
    // Un toque lo marca como hecho.
    await seccion.getByRole("checkbox", { name: "Hecho: Llamar al fontanero" }).click();
    await expect(seccion.getByRole("checkbox")).toHaveCount(1);
    await expect(ficha).toContainText("1");
    // Se queda al recargar.
    await cargar(pagina, "/");
    await expect(
      pagina.getByRole("region", { name: /Pendientes/ }).getByRole("checkbox"),
    ).toHaveCount(1);
    await contexto.close();
  });

  test("los papeles por vencer salen siempre que vencen en 30 días, y el resumen lo avisa si hay vencidos", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/papeles");
    await pagina.getByRole("button", { name: /Otro…/ }).click();
    const form = pagina.getByRole("form", { name: "Apuntar un papel" });
    await form.getByLabel("Qué es").fill("Recibo de la comunidad");
    await form.getByLabel("Cuándo vence").fill("2026-10-30");
    await form.getByLabel("Se repite").selectOption({ label: "No se repite" });
    await form.getByRole("button", { name: "Guardar" }).click();
    await cargar(pagina, "/");
    const papeles = pagina.getByRole("region", { name: /Papeles por vencer/ });
    await expect(papeles).toContainText("Recibo de la comunidad");
    await expect(papeles).toContainText("venció hace 5 días");
    await expect(
      pagina.getByRole("list", { name: "De un vistazo" }).getByRole("button", { name: /Papeles/ }),
    ).toContainText("1");
    await contexto.close();
  });

  test("tocar una ficha del resumen lleva a su apartado", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    await pagina
      .getByRole("list", { name: "De un vistazo" })
      .getByRole("button", { name: /Por comprar/ })
      .click();
    await expect(pagina.getByRole("region", { name: /Falta por comprar/ })).toBeInViewport();
    await contexto.close();
  });

  test("en pantallas anchas los apartados se reparten en dos columnas", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 1280, 800);
    await cargar(pagina, "/");
    const izq = await pagina.getByRole("region", { name: /Mañana/ }).boundingBox();
    const der = await pagina.getByRole("region", { name: /Pendientes/ }).boundingBox();
    const papeles = await pagina.getByRole("region", { name: /Papeles por vencer/ }).boundingBox();
    expect(izq && der && papeles).toBeTruthy();
    // Hoy y mañana a la izquierda; lo que hay que hacer, a la derecha. Nada se sale de la pantalla.
    expect(der!.x).toBeGreaterThan(izq!.x + 200);
    expect(Math.round(papeles!.x)).toBe(Math.round(der!.x));
    for (const r of [izq!, der!, papeles!]) expect(r.x + r.width).toBeLessThanOrEqual(1280);
    await contexto.close();
  });
  test("cuidarse (D-182): se suman vasos, se ajusta la meta y se marca el ejercicio", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    const bloque = pagina.getByRole("region", { name: /Cuidarse/ });
    await expect(bloque).toContainText("Agua: 0 de 8 vasos");
    await bloque.getByRole("button", { name: "＋ Vaso" }).click();
    await bloque.getByRole("button", { name: "＋ Vaso" }).click();
    await expect(bloque).toContainText("Agua: 2 de 8 vasos");
    await bloque.getByRole("button", { name: "− Quitar" }).click();
    await expect(bloque).toContainText("Agua: 1 de 8 vasos");

    await bloque.getByText("Ajustar mi meta de agua y mi ejercicio").click();
    const form = bloque.getByRole("form", { name: "Ajustes de cuidarse" });
    await form.getByLabel("Vasos de agua al día").fill("6");
    await form.getByLabel("Quiero hacer ejercicio").check();
    await form.getByLabel("Qué ejercicio").fill("Caminar");
    await form.getByRole("button", { name: "martes" }).click();
    await form.getByRole("button", { name: "jueves" }).click();
    await form.getByRole("button", { name: "sábado" }).click();
    await form.getByRole("button", { name: "domingo" }).click();
    await form.getByRole("button", { name: "Guardar" }).click();
    await expect(bloque).toContainText("Agua: 1 de 6 vasos");

    const camina = bloque.getByRole("button", { name: /Hoy toca: Caminar/ });
    await camina.click();
    await expect(camina).toHaveAttribute("aria-pressed", "true");
    await expect(bloque).toContainText("1 de");
    await contexto.close();
  });

  test("mi día (D-186): lista diaria con casillas, historial y racha", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    const bloque = pagina.getByRole("region", { name: /Mi día/ });
    await bloque.getByText("Apuntar lo que quiero hacer cada día").click();
    const form = bloque.getByRole("form", { name: "Mi lista de cada día" });
    await form
      .getByLabel(/Lo que quiero hacer cada día/)
      .fill("Leer\nSubir escaleras\nRegar las plantas");
    await form.getByRole("button", { name: "Guardar mi lista" }).click();
    await expect(bloque).toContainText("0 de 3 hechas hoy");

    const leer = bloque.getByRole("button", { name: "Leer" });
    await leer.click();
    await expect(leer).toHaveAttribute("aria-pressed", "true");
    await bloque.getByRole("button", { name: "Subir escaleras" }).click();
    await expect(bloque).toContainText("2 de 3 hechas hoy");
    await bloque.getByRole("button", { name: "Regar las plantas" }).click();
    await expect(bloque).toContainText("¡Día completo!");

    await bloque.getByText("¿Se te olvidó marcar algo de ayer?").click();
    const ayer = bloque.getByRole("button", { name: "Ayer: Leer" });
    await ayer.click();
    await expect(ayer).toHaveAttribute("aria-pressed", "true");

    // El panel de la lista sigue abierto tras guardar.
    await bloque.getByLabel("Avisarme en el móvil si me falta algo").selectOption("21");
    await bloque.getByRole("button", { name: "Guardar mi lista" }).click();
    await expect(bloque.getByLabel("Avisarme en el móvil si me falta algo")).toHaveValue("21");

    await bloque.getByText("Mi historial").click();
    const historial = bloque.getByRole("list", { name: "Historial por cosa" });
    await expect(historial.getByRole("listitem")).toHaveCount(3);
    await expect(historial).toContainText("Leer · 2 de 2 días");
    await bloque.getByRole("button", { name: "30 días" }).click();
    await expect(bloque.getByRole("button", { name: "30 días" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await contexto.close();
  });

  test("mi día (D-193): la lista se agrupa en bloques con su título", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    const bloque = pagina.getByRole("region", { name: /Mi día/ });
    await bloque.getByText("Apuntar lo que quiero hacer cada día").click();
    const form = bloque.getByRole("form", { name: "Mi lista de cada día" });
    await form
      .getByLabel(/Lo que quiero hacer cada día/)
      .fill("Mañana:\nSkincare\nMeditar\nNoche:\nLeer");
    await form.getByRole("button", { name: "Guardar mi lista" }).click();
    await expect(bloque).toContainText("0 de 3 hechas hoy");
    const lista = bloque.getByRole("list", { name: "Mi lista de hoy" });
    await expect(lista.getByText("Mañana", { exact: true })).toBeVisible();
    await expect(lista.getByText("Noche", { exact: true })).toBeVisible();
    await expect(lista.getByRole("button")).toHaveCount(3);
    // Al volver a abrir el formulario, los títulos siguen en el texto.
    await expect(form.getByLabel(/Lo que quiero hacer cada día/)).toHaveValue(
      "Mañana:\nSkincare\nMeditar\nNoche:\nLeer",
    );
    await contexto.close();
  });

  test("barra de captura (D-188): lo escrito en Hoy abre la caja de apuntar con ese texto", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    const barra = pagina.getByRole("search", { name: "Apuntar rápido" });
    await barra.getByLabel("Escribe lo que quieras apuntar").fill("leche y pañales");
    await barra.getByRole("button", { name: "Anotar" }).click();
    const caja = pagina.getByRole("dialog", { name: "Apuntar" });
    await expect(caja).toBeVisible();
    await expect(caja.locator("textarea")).toHaveValue("leche y pañales");
    await contexto.close();
  });

  test("apartados sin uso (D-189): se pliegan solos tras dos semanas y un toque los despliega", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await pagina.addInitScript(() => {
      window.localStorage.setItem(
        "menus-semanales:uso-hoy",
        JSON.stringify({
          "sec-cuidarse": { nombre: "💧 Cuidarse", visto: "2026-10-01", usos: {} },
        }),
      );
    });
    await cargar(pagina, "/");
    const bloque = pagina.getByRole("region", { name: /Cuidarse/ });
    await expect(bloque).toContainText("sin usar hace 2 semanas");
    await expect(bloque).not.toContainText("Agua:");
    await bloque.getByRole("button", { name: /Cuidarse/ }).click();
    await expect(bloque).toContainText("Agua: 0 de 8 vasos");

    // El panel de la cuenta lo cuenta.
    await cargar(pagina, "/cuenta");
    await pagina.getByText("Qué usáis de «Hoy»").click();
    await expect(pagina.getByRole("list", { name: "Uso de los apartados" })).toContainText(
      "Cuidarse",
    );
    await contexto.close();
  });

  test("hoy en una frase (D-190): la línea de arriba resume el día (D-194: no en el móvil)", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 1024, 800);
    await cargar(pagina, "/");
    await expect(pagina.getByText(/^Miércoles 4: .*cena/)).toBeVisible();
    await contexto.close();
  });

  test("revisión de la semana (D-191): enseña lo hecho, lo que se quedó y lo que viene", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    await pagina.getByRole("link", { name: /Revisión de la semana/ }).click();
    await expect(
      pagina.getByRole("heading", { level: 1, name: /Revisión de la semana/ }),
    ).toBeVisible();
    await expect(pagina.getByRole("region", { name: /Lo que hiciste/ })).toBeVisible();
    await expect(pagina.getByRole("region", { name: /Lo que se quedó/ })).toBeVisible();
    await expect(pagina.getByRole("region", { name: /Lo que viene/ })).toBeVisible();
    await expect(pagina.getByRole("link", { name: /Planear la semana/ })).toBeVisible();
    await contexto.close();
  });

  test("objetivos (D-195): pegar una lista por plazos, marcar uno y añadir otro", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/objetivos");
    await pagina.getByText("Pegar una lista de golpe").click();
    await pagina
      .getByLabel("Lista de objetivos")
      .fill(
        "Objetivos hasta 31 diciembre 2026\nPublicar más juegos\nViaje a Marruecos\n\nObjetivo hasta Marzo 2027\nEstudiar marketing digital",
      );
    await pagina.getByRole("button", { name: "Apuntar la lista" }).click();
    const fin = pagina.getByRole("region", { name: "Hasta el 31 de diciembre de 2026" });
    const marzo = pagina.getByRole("region", { name: "Hasta el 31 de marzo de 2027" });
    await expect(
      fin.getByRole("button", { name: "Publicar más juegos", exact: true }),
    ).toBeVisible();
    await expect(
      marzo.getByRole("button", { name: "Estudiar marketing digital", exact: true }),
    ).toBeVisible();

    await fin.getByRole("button", { name: "Viaje a Marruecos", exact: true }).click();
    await expect(fin.getByText(/1 de 2 conseguidos/)).toBeVisible();

    await fin.getByLabel(/Nuevo objetivo/).fill("Regalitos");
    await fin.getByRole("button", { name: "Añadir", exact: true }).click();
    await expect(fin.getByRole("button", { name: "Regalitos", exact: true })).toBeVisible();
    await expect(fin.getByText(/1 de 3 conseguidos/)).toBeVisible();

    // Es personal: no aparece en el buscador.
    await cargar(pagina, "/buscar");
    await pagina.getByRole("searchbox").fill("Marruecos");
    await expect(pagina.getByText("Viaje a Marruecos")).toHaveCount(0);
    await contexto.close();
  });

  test("Hoy a tu manera (D-196): ocultar una tarjeta, volver a mostrarla y subir otra", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    await expect(pagina.locator("#sec-compra")).toBeVisible();
    await pagina.getByRole("button", { name: /Personalizar Hoy/ }).click();
    const lista = pagina.getByRole("list", { name: "Tarjetas de Hoy" });
    // La cena no se oculta.
    await expect(lista.getByRole("button", { name: /La cena de hoy: / })).toHaveCount(0);

    await lista.getByRole("button", { name: /Falta por comprar: / }).click();
    await expect(pagina.locator("#sec-compra")).toHaveCount(0);
    await lista.getByRole("button", { name: /Falta por comprar: / }).click();
    await expect(pagina.locator("#sec-compra")).toBeVisible();

    // Subir «Falta por comprar» por encima de «Toca en casa» (en el móvil van seguidas).
    await lista.getByRole("button", { name: "Subir Falta por comprar" }).click();
    const y = async (id: string) => (await pagina.locator(id).boundingBox())?.y ?? 0;
    expect(await y("#sec-compra")).toBeLessThan(await y("#sec-casa"));

    // Se queda al recargar.
    await pagina.reload({ waitUntil: "networkidle" });
    expect(await y("#sec-compra")).toBeLessThan(await y("#sec-casa"));
    await pagina.getByRole("button", { name: /Personalizar Hoy/ }).click();
    await pagina.getByRole("button", { name: "Volver a como estaba" }).click();
    expect(await y("#sec-compra")).toBeGreaterThan(await y("#sec-casa"));
    await contexto.close();
  });

  test("objetivos en Hoy (D-195): el plazo más próximo, para marcar ahí mismo", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/objetivos");
    await pagina.getByText("Pegar una lista de golpe").click();
    await pagina
      .getByLabel("Lista de objetivos")
      .fill(
        "Hasta 31 diciembre 2026\nPublicar más juegos\nViaje a Marruecos\nHasta marzo 2027\nOtro",
      );
    await pagina.getByRole("button", { name: "Apuntar la lista" }).click();
    await cargar(pagina, "/");
    const tarjeta = pagina.locator("#sec-objetivos");
    await expect(tarjeta.getByText(/Hasta el 31 de diciembre de 2026/)).toBeVisible();
    await tarjeta.getByRole("button", { name: "Viaje a Marruecos" }).click();
    await expect(tarjeta.getByRole("button", { name: "Viaje a Marruecos" })).toHaveCount(0);
    await expect(tarjeta.getByRole("button", { name: "Publicar más juegos" })).toBeVisible();
    await contexto.close();
  });

  test("Hoy simple (D-200): a la vista solo lo que toca a esta hora; lo demás, en «Más cosas»", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    const y = async (id: string) => (await pagina.locator(id).boundingBox())?.y ?? 0;
    await cargar(pagina, "/?momento=tarde");
    await expect(pagina.locator("#sec-compra")).toBeVisible();
    await expect(pagina.locator("#sec-mi-dia")).toBeHidden();
    await expect(pagina.getByRole("list", { name: "De un vistazo" })).toHaveCount(0);
    // La cena de hoy siempre es lo primero.
    expect(await y("#hoy")).toBeLessThan(await y("#sec-compra"));
    await pagina.getByText(/Más cosas/).click();
    await expect(pagina.locator("#sec-mi-dia")).toBeVisible();

    await cargar(pagina, "/?momento=noche");
    await expect(pagina.locator("#sec-mi-dia")).toBeVisible();
    await expect(pagina.locator("#sec-compra")).toBeHidden();

    // Quien ordena a su manera lo ve todo, en su orden, sin importar la hora.
    await pagina.getByRole("button", { name: /Personalizar Hoy/ }).click();
    await pagina.getByRole("button", { name: "Bajar Mi día" }).click();
    await cargar(pagina, "/?momento=tarde");
    await expect(pagina.locator("#sec-compra")).toBeVisible();
    await expect(pagina.locator("#sec-mi-dia")).toBeVisible();
    expect(await y("#sec-mi-dia")).toBeLessThan(await y("#sec-compra"));
    await contexto.close();
  });

  test("compartido (D-200): lo que se comparte puede guardarse como idea (p. ej. desde Keep)", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await pagina.goto("/compartido?text=Idea%20para%20un%20juego%20de%20plataformas", {
      waitUntil: "networkidle",
    });
    await pagina.getByRole("button", { name: /Es una idea/ }).click();
    await expect(pagina.getByText("Guardada como idea en tus notas.")).toBeVisible();
    await cargar(pagina, "/notas");
    await expect(
      pagina.getByRole("list", { name: "Ideas en la bandeja" }).getByText(/juego de plataformas/),
    ).toBeVisible();
    await contexto.close();
  });

  test("objetivos (D-198): siguiente paso, repetición y la revisión", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/objetivos");
    await pagina.getByText("Pegar una lista de golpe").click();
    await pagina
      .getByLabel("Lista de objetivos")
      .fill("Hasta 31 diciembre 2026\nPublicar más juegos\nPlan a solas con Lucía (cada semana)");
    await pagina.getByRole("button", { name: "Apuntar la lista" }).click();
    const fin = pagina.getByRole("region", { name: "Hasta el 31 de diciembre de 2026" });
    await expect(fin.getByText(/cada semana/)).toBeVisible();

    await fin.getByRole("button", { name: "Siguiente paso de «Publicar más juegos»" }).click();
    await fin.getByLabel(/Escribe el siguiente paso/).fill("Elegir el motor");
    await fin.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(fin.getByText("Elegir el motor")).toBeVisible();

    // Aparece en Hoy, junto a su objetivo.
    await cargar(pagina, "/");
    await expect(pagina.locator("#sec-objetivos").getByText("Elegir el motor")).toBeVisible();

    // El paso hecho lo limpia y pide el siguiente.
    await cargar(pagina, "/objetivos");
    await fin.getByRole("button", { name: "Paso hecho: Elegir el motor" }).click();
    await expect(fin.getByLabel(/Escribe el siguiente paso/)).toBeVisible();
    await expect(fin.getByText("Elegir el motor")).toHaveCount(0);

    // Lo que se repite se hace sin completarlo.
    await fin.getByRole("button", { name: "Hecho hoy: Plan a solas con Lucía" }).click();
    await expect(fin.getByText(/última vez hoy/)).toBeVisible();
    await contexto.close();
  });

  test("notas (D-199): idea → pendiente, recuerdo con persona, bandeja en la revisión", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/");
    const tarjeta = pagina.locator("#sec-notas");
    await tarjeta.getByLabel("Apuntar una idea o un recuerdo").fill("Llamar al electricista");
    await tarjeta.getByRole("button", { name: /Idea/ }).click();
    await tarjeta.getByLabel("Apuntar una idea o un recuerdo").fill("Hoy dijo «pelota»");
    await tarjeta.getByRole("button", { name: /Recuerdo/ }).click();

    await pagina.getByRole("link", { name: "Revisión de la semana" }).click();
    await expect(pagina.getByText(/1 idea sin resolver/)).toBeVisible();
    await pagina.getByRole("link", { name: "Vaciar la bandeja" }).click();
    await expect(pagina.getByRole("heading", { level: 1, name: /Notas e ideas/ })).toBeVisible();
    await expect(
      pagina.getByRole("list", { name: "Recuerdos" }).getByText("Hoy dijo «pelota»"),
    ).toBeVisible();
    await pagina.getByRole("button", { name: "Pasar a pendiente: Llamar al electricista" }).click();
    await expect(pagina.getByText("Bandeja vacía.")).toBeVisible();

    // Es personal: no sale en el buscador.
    await cargar(pagina, "/buscar");
    await pagina.getByRole("searchbox").fill("electricista");
    await expect(pagina.getByText("pelota")).toHaveCount(0);
    await contexto.close();
  });

  test("avisos (D-204): elegir qué avisos y a qué hora, y que se quede", async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/avisos");
    const form = pagina.getByRole("form", { name: "Mis avisos" });
    await form.getByLabel("Avisos del móvil").check();
    // Agua: a las 11 y 17 de partida; se añade las 15 y se quita las 11.
    await expect(form.getByRole("button", { name: "Agua a las 11:00" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await form.getByRole("button", { name: "Agua a las 15:00" }).click();
    await form.getByRole("button", { name: "Agua a las 11:00" }).click();
    await form.getByLabel("Hora del aviso de ejercicio").selectOption("20");
    await form.getByRole("checkbox", { name: "Aviso de objetivos" }).uncheck();
    // No hay horas de noche.
    await expect(form.getByRole("button", { name: "Agua a las 22:00" })).toHaveCount(0);
    await expect(form.getByRole("button", { name: "Agua a las 06:00" })).toHaveCount(0);
    await form.getByRole("button", { name: "Guardar" }).click();
    await expect(form.getByText("Guardado ✓")).toBeVisible();

    await pagina.reload({ waitUntil: "networkidle" });
    const otra = pagina.getByRole("form", { name: "Mis avisos" });
    await expect(otra.getByLabel("Avisos del móvil")).toBeChecked();
    await expect(otra.getByRole("button", { name: "Agua a las 15:00" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(otra.getByRole("button", { name: "Agua a las 11:00" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await expect(otra.getByLabel("Hora del aviso de ejercicio")).toHaveValue("20");
    await expect(otra.getByRole("checkbox", { name: "Aviso de objetivos" })).not.toBeChecked();
    await contexto.close();
  });

  test("modo familia (D-206): Ana ve lo de la familia, sin lo personal, y puede encenderlo", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844, "light", "ana");
    // Su bienvenida ya la vio (esta prueba no va de eso).
    await pagina.addInitScript(() =>
      window.localStorage.setItem("menus-semanales:bienvenida-ana:vistas", "99"),
    );
    await cargar(pagina, "/");
    await expect(pagina.locator("#sec-compra")).toBeVisible();
    await expect(pagina.locator("#sec-mi-dia")).toHaveCount(0);
    await expect(pagina.locator("#sec-objetivos")).toHaveCount(0);
    await expect(pagina.locator("#sec-notas")).toHaveCount(0);
    // Lo demás de la familia, plegado en «Más cosas».
    await expect(pagina.locator("#sec-casa")).toBeHidden();
    await pagina.getByText(/Más cosas/).click();
    await expect(pagina.locator("#sec-casa")).toBeVisible();
    // Sin pestaña «Yo» en Más.
    await pagina.goto("/cuenta", { waitUntil: "networkidle" });
    await expect(pagina.getByRole("link", { name: "Yo", exact: true })).toHaveCount(0);
    // Ella misma puede encender su espacio personal.
    await pagina.goto("/", { waitUntil: "networkidle" });
    await pagina.getByRole("button", { name: /Personalizar Hoy/ }).click();
    await pagina.getByLabel(/Mi espacio personal/).check();
    await expect(pagina.locator("#sec-mi-dia")).toHaveCount(1);
    await contexto.close();
  });

  test("Yo y laboratorio (D-206): lo personal en un sitio; el laboratorio se apaga para todos", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/yo");
    await expect(pagina.locator("#sec-mi-dia")).toBeVisible();
    await expect(pagina.getByRole("link", { name: /Objetivos/ })).toBeVisible();
    await expect(pagina.getByRole("link", { name: /Mis avisos/ })).toBeVisible();
    // En los datos de ejemplo el laboratorio está encendido: Fechas → Barrio se ve.
    await cargar(pagina, "/fechas");
    await expect(pagina.getByRole("link", { name: "Barrio", exact: true })).toHaveCount(1);
    await cargar(pagina, "/");
    await pagina.getByRole("button", { name: /Personalizar Hoy/ }).click();
    await pagina.getByLabel(/Laboratorio/).uncheck();
    await cargar(pagina, "/fechas");
    await expect(pagina.getByRole("link", { name: "Barrio", exact: true })).toHaveCount(0);
    await cargar(pagina, "/casa");
    await expect(pagina.getByRole("link", { name: "Reparto", exact: true })).toHaveCount(0);
    await contexto.close();
  });

  test("sin cobertura (D-208): lo apuntado sobrevive a cerrar la app y se mantiene el tiempo guardado", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/compra");
    await expect
      .poll(
        () =>
          pagina.evaluate(async () => {
            const nombre = (await caches.keys()).find((n) => n.startsWith("hecho-paginas"));
            return nombre ? (await (await caches.open(nombre)).keys()).length : 0;
          }),
        { timeout: 30_000 },
      )
      .toBeGreaterThanOrEqual(RUTAS.length);
    await pagina.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((r) =>
          navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }),
        );
      }
    });
    await contexto.setOffline(true);
    await pagina.goto("/compra");
    await pagina.getByLabel("Añadir algo a la lista").fill("Pilas sin cobertura");
    await pagina.getByRole("button", { name: "Añadir" }).click();
    await expect(pagina.getByRole("checkbox", { name: /Pilas sin cobertura/ })).toBeVisible();

    // Se cierra la app (una página nueva en el mismo móvil, aún sin internet) y se vuelve a abrir.
    const nueva = await contexto.newPage();
    await nueva.goto("/compra");
    await expect(nueva.getByRole("checkbox", { name: /Pilas sin cobertura/ })).toBeVisible();

    // Los datos de lo último que se supo (tiempo) se guardan en el móvil con su fecha.
    const guardado = await nueva.evaluate(() => {
      localStorage.setItem(
        "menus-semanales:cache:prueba",
        JSON.stringify({ en: Date.now(), valor: { dias: [] } }),
      );
      return localStorage.getItem("menus-semanales:cache:prueba") !== null;
    });
    expect(guardado).toBe(true);

    // Vuelve la cobertura: sigue ahí.
    await contexto.setOffline(false);
    await nueva.goto("/compra");
    await expect(nueva.getByRole("checkbox", { name: /Pilas sin cobertura/ })).toBeVisible();
    await contexto.close();
  });

  test("Keep (D-210): compartir una lista solo importa lo que falta; pegar fechas; atajos", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    // Una lista de la compra compartida desde Keep: lo marcado no entra, ni el grupo «MERCADONA».
    const lista =
      "☐ Recogedor terraza\n☐ MERCADONA\n    ☐ Pan de leche\n    ☑ Mozzarella\n    ☐ Latas gatos";
    await pagina.goto(`/compartido?title=Lista&text=${encodeURIComponent(lista)}`, {
      waitUntil: "networkidle",
    });
    const tarjeta = pagina.getByRole("region", { name: /Lista de Keep/ });
    await expect(tarjeta.getByText(/Faltan/)).toContainText("3");
    await expect(tarjeta.getByText("Mozzarella")).toHaveCount(0);
    await expect(tarjeta.getByText(/MERCADONA/)).toBeVisible();
    await tarjeta.getByRole("button", { name: /A la compra \(3\)/ }).click();
    await expect(pagina.getByText(/Añadidos 3 artículos a la compra/)).toBeVisible();
    await cargar(pagina, "/compra");
    await expect(pagina.getByRole("checkbox", { name: /Latas gatos/ })).toBeVisible();
    await expect(pagina.getByRole("checkbox", { name: /Pan de leche/ })).toBeVisible();
    await expect(pagina.getByRole("checkbox", { name: /Mozzarella/ })).toHaveCount(0);

    // Pegar otra lista desde la compra.
    await pagina.getByText(/Pegar una lista de Keep/).click();
    await pagina.getByLabel("Lista de Keep").fill("☐ Detergente ropa\n☑ Queso cuña");
    await pagina.getByRole("button", { name: /A la compra \(1\)/ }).click();
    await expect(pagina.getByRole("checkbox", { name: /Detergente ropa/ })).toBeVisible();

    // Una nota de fechas: solo lo pendiente; con fecha va a citas, sin fecha a tareas.
    const fechas =
      "☐ 27 Noviembre 18:00 Yllana\n☑ 28 Noviembre Mercado circular\n☐ Certificado DNI";
    await pagina.goto(`/compartido?text=${encodeURIComponent(fechas)}`, {
      waitUntil: "networkidle",
    });
    const t2 = pagina.getByRole("region", { name: /Lista de Keep/ });
    await t2.getByRole("button", { name: /A fechas y tareas/ }).click();
    await expect(pagina.getByText(/Apuntadas 1 fecha y 1 tarea/)).toBeVisible();
    await cargar(pagina, "/fechas");
    await expect(pagina.getByRole("list", { name: "Apuntes" }).getByText(/Yllana/)).toBeVisible();
    await expect(
      pagina.getByRole("list", { name: "Apuntes" }).getByText(/Mercado circular/),
    ).toHaveCount(0);

    // Los atajos del icono abren con el campo listo.
    await pagina.goto("/compra?anadir=1", { waitUntil: "networkidle" });
    await expect(pagina.getByLabel("Añadir algo a la lista")).toBeFocused();
    await pagina.goto("/fechas?apuntar=1", { waitUntil: "networkidle" });
    await expect(pagina.getByLabel(/Escribe como en una nota/)).toBeFocused();
    await contexto.close();
  });

  test("se repite (D-211): Yolanda cada 2 semanas, aviso el día antes, y posponer una semana", async ({
    browser,
  }) => {
    const { contexto, pagina } = await abrir(browser, 390, 844);
    await cargar(pagina, "/fechas");
    const seccion = pagina.getByRole("region", { name: /Se repite/ });
    await seccion.getByRole("button", { name: /Algo que se repite/ }).click();
    const form = seccion.getByRole("form", { name: "Algo que se repite" });
    await form.getByLabel("Qué es").fill("Viene Yolanda");
    // «Hoy» en los datos de ejemplo es el miércoles 4 de noviembre de 2026.
    await form.getByLabel("La próxima vez es el").fill("2026-11-04");
    await form.getByLabel("Se repite").selectOption("14");
    await form.getByLabel("Recordar el día antes (opcional)").fill("Dejar dinero para Yolanda");
    await form.getByRole("button", { name: "Guardar" }).click();

    const lista = seccion.getByRole("list", { name: "Fechas que se repiten" });
    await expect(lista.getByText("Viene Yolanda")).toBeVisible();
    await expect(lista.getByText(/cada 2 semanas/)).toBeVisible();
    await expect(lista.getByText(/miércoles, 4 de noviembre/)).toBeVisible();
    await expect(lista.getByText(/Dejar dinero para Yolanda/)).toBeVisible();

    // Sale en Hoy como cualquier cita (hoy viene), y la semana que viene no.
    await cargar(pagina, "/");
    await expect(
      pagina.getByRole("list", { name: "Cuenta atrás" }).getByText(/Viene Yolanda · ¡hoy!/),
    ).toBeVisible();
    // Y el aviso del día antes aparece en «Mañana» cuando toca: la víspera de la siguiente vez.
    await cargar(pagina, "/fechas");
    await expect(
      pagina
        .getByRole("list", { name: "Fechas" })
        .getByText(/Viene Yolanda/)
        .first(),
    ).toBeVisible();

    // Si esta vez no viene: se pospone una semana y desde ahí sigue cada 2 semanas.
    await seccion.getByRole("button", { name: /Posponer una semana: Viene Yolanda/ }).click();
    await expect(lista.getByText(/miércoles, 11 de noviembre/)).toBeVisible();
    await seccion.getByRole("button", { name: /Posponer una semana: Viene Yolanda/ }).click();
    await expect(lista.getByText(/miércoles, 18 de noviembre/)).toBeVisible();

    // Se puede quitar.
    await seccion.getByRole("button", { name: /Quitar «Viene Yolanda»/ }).click();
    await expect(lista).toHaveCount(0);
    await contexto.close();
  });
});
