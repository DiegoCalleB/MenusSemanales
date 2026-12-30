import { expect, test } from "@playwright/test";

/**
 * La demo pública (D-219): el escaparate de una app privada. Se entra sin cuenta, enseña el
 * producto con datos ficticios y solo puede incrustarse desde el portfolio; la app real sigue
 * cerrada a iframes y sin filtrar ni un nombre de la familia.
 */

test.describe("demo pública", () => {
  test("se entra sin cuenta y enseña las secciones con la familia inventada", async ({ page }) => {
    await page.goto("/demo");
    await expect(page.getByText("Modo demo · datos ficticios, solo lectura")).toBeVisible();
    await expect(page.getByRole("heading", { name: "La semana, resuelta" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Fechas a la vista" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Tareas del hogar" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "La compra" })).toBeVisible();
    await expect(page.getByText("la familia inventada de la demo")).toBeVisible();
    // Ni un nombre de la familia real en lo que se ve.
    const nombres = await page.evaluate(
      () => /\b(Diego|Ana|Alba|Emma)\b/.exec(document.body.innerText)?.[0] ?? null,
    );
    expect(nombres).toBeNull();
  });

  test("no hay ningún control que escriba: ni formularios ni botones de acción", async ({
    page,
  }) => {
    await page.goto("/demo");
    await expect(page.locator("form")).toHaveCount(0);
    await expect(page.locator("button")).toHaveCount(0);
    await expect(page.locator("input, textarea, select")).toHaveCount(0);
  });

  test("solo el portfolio puede incrustarla y la app real sigue cerrada", async ({ request }) => {
    const demo = await request.get("/demo");
    expect(demo.status()).toBe(200);
    const cspDemo = demo.headers()["content-security-policy"] ?? "";
    expect(cspDemo).toContain("frame-ancestors 'self' https://diegodelacalle.vercel.app");
    expect(cspDemo).not.toContain("frame-ancestors 'none'");
    expect(demo.headers()["x-frame-options"]).toBeUndefined();
    // La raíz (la app de verdad) no se ha abierto ni un milímetro.
    const raiz = await request.get("/");
    expect(raiz.headers()["x-frame-options"]).toBe("DENY");
    expect(raiz.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  });

  test("en un móvil de 360 px se recorre entera sin scroll horizontal", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto("/demo");
    await expect(page.getByText("Modo demo · datos ficticios, solo lectura")).toBeVisible();
    const desborda = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(desborda).toBe(false);
    await page.getByRole("link", { name: "Tareas del hogar" }).click();
    await expect(page.getByRole("heading", { name: "Tareas del hogar" })).toBeInViewport();
    await page.getByRole("link", { name: "La compra" }).click();
    await expect(page.getByRole("heading", { name: "La compra" })).toBeInViewport();
  });
});
