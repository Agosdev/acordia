import { devices, test, expect, type Page } from "@playwright/test";

async function selectProgression(page: Page, name: RegExp) {
  await page.getByRole("button", { name: /^Progresión:/ }).click();
  await page.getByRole("listbox").getByRole("option", { name }).click();
}

test("selects chords directly, updates both instruments and keeps one position indicator", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "ACORDES", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "PROGRESIONES", exact: true }).click();
  await page.getByRole("button", { name: /^3\. B/ }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("B (Si) séptima dominante");
  await expect(page.getByTestId("progression-count")).toHaveText("Progresión: Acorde 3 de 4");
  await expect(page.getByText("ACORDE SELECCIONADO", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Acorde 3 de 4", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Anterior|Siguiente|Mover antes|Mover después/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^3\. B/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("img", { name: "Piano" })).toBeVisible();
  await page.getByRole("button", { name: "Guitarra", exact: true }).click();
  await expect(page.getByRole("img", { name: "Guitarra B 7" })).toBeVisible();
  const guide = page.getByRole("button", { name: "Modo guía: Dedos activos" });
  await expect(guide).toHaveAttribute("aria-pressed", "true");
  await guide.click();
  await expect(page.getByRole("img").locator("text").filter({ hasText: /^[1-4]$/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Piano", exact: true }).click();
  await page.getByRole("button", { name: "Modo simple: Dedos ocultos" }).click();
  await page.getByRole("button", { name: "Guitarra", exact: true }).click();
  await expect(page.getByRole("img").locator("text").filter({ hasText: /^[1-4]$/ })).toHaveCount(4);

  const play = page.getByRole("button", { name: "Reproducir acorde", exact: true });
  await expect(play).toHaveText("");
  await expect(play.locator("svg path")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Detener acorde" }).locator("svg rect")).toHaveCount(1);
  await Promise.all([
    page.waitForResponse((response) => response.url().includes("/audio/guitar/") && response.status() === 200),
    play.click(),
  ]);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: /^2\. A/ }).click();
  await page.getByLabel("Notación", { exact: true }).selectOption("latin");
  await page.getByLabel("Idioma", { exact: true }).selectOption("en");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("La minor");
  await expect(page.getByRole("button", { name: "CHORDS", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "PROGRESSIONS", exact: true })).toBeVisible();
  await expect(page.getByTestId("progression-count")).toHaveText("Progression: Chord 2 of 4");
  await expect(page.getByText("SELECTED CHORD", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Play progression", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: /^Progression:/ }).click();
  await expect(page.getByRole("combobox", { name: "Search progressions..." })).toBeFocused();
  await expect(page.getByRole("listbox").getByRole("option", { name: /^Ballad/ })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Notation", { exact: true })).toHaveValue("latin");
  await expect(page.getByLabel("Language", { exact: true })).toHaveValue("en");
});

test("filters inside one accessible picker and protects the built-in options", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "PROGRESIONES", exact: true }).click();
  const trigger = page.getByRole("button", { name: /^Progresión:/ });
  await expect(trigger).toHaveCount(1);
  await expect(page.getByRole("combobox", { name: "Buscar progresión..." })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Eliminar progresión" })).toHaveCount(0);
  await trigger.focus();
  await page.keyboard.press("ArrowDown");
  const search = page.getByRole("combobox", { name: "Buscar progresión..." });
  await expect(search).toBeFocused();
  await expect(page.getByRole("listbox").getByRole("option", { name: /Personalizada|Custom/ })).toHaveCount(0);
  await expect(page.getByRole("listbox").getByRole("option")).toHaveCount(6);
  await expect(page.getByRole("listbox").getByRole("option", { name: /^Rock/ })).toHaveAttribute("aria-selected", "true");
  await search.fill("ANDALÚZA");
  await expect(page.getByRole("listbox").getByRole("option")).toHaveCount(1);
  await expect(search).toHaveAttribute("aria-activedescendant", /andalusian$/);
  await search.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.click();
  await search.fill("sin coincidencias");
  await expect(page.getByRole("status")).toHaveText("No se encontraron progresiones");
  await page.getByRole("button", { name: "Limpiar búsqueda" }).click();
  await expect(page.getByRole("listbox").getByRole("option")).toHaveCount(6);
  await search.fill("CADENCIA");
  await expect(page.getByRole("listbox").getByRole("option")).toHaveCount(2);
  await search.press("ArrowDown");
  await search.press("Enter");
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAccessibleName(/Flamenco/);
  await trigger.click();
  await search.press("Tab");
  await expect(search).toHaveCount(0);
  await selectProgression(page, /^Pop/);
  await page.getByRole("button", { name: /^3\. A/ }).click();
  await page.getByLabel("Tónica").selectOption("E");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("E (Mi) menor");
  await expect(trigger).toHaveAccessibleName(/Pop · copia/);
  await expect(page.getByRole("button", { name: "Eliminar progresión" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "PROGRESIONES", exact: true }).click();
  await page.getByRole("button", { name: /^3\. E/ }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("E (Mi) menor");
  await selectProgression(page, /^Pop C/);
  await page.getByRole("button", { name: /^3\. A/ }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("A (La) menor");
  await expect(page.getByRole("button", { name: "Eliminar progresión" })).toHaveCount(0);
});

test.describe("Android touch viewport in Chrome", () => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

  test("automatically saves, restores and deletes a personal progression", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "PROGRESIONES", exact: true }).tap();
    await page.getByRole("button", { name: "Nueva progresión" }).tap();
    await expect(page.getByTestId("progression-count")).toHaveText("Progresión: Acorde 0 de 0");
    await page.reload();
    await page.getByRole("button", { name: "PROGRESIONES", exact: true }).tap();
    await expect(page.getByTestId("progression-count")).toHaveText("Progresión: Acorde 0 de 0");
    await expect(page.getByRole("button", { name: "Eliminar progresión" })).toBeVisible();
    await page.getByLabel("Nombre", { exact: true }).fill("Ensáyo");
    await page.getByRole("button", { name: "Agregar acorde" }).tap();
    await page.getByLabel("Inversión").selectOption("1");
    await page.getByLabel("Registro").selectOption("-1");
    await page.getByRole("button", { name: "Agregar acorde" }).tap();
    await page.getByLabel("Tónica").selectOption("B");
    await page.getByLabel("Especie").selectOption("7");
    await page.getByLabel("Posición del acorde").selectOption("0");
    await expect(page.getByTestId("progression-count")).toHaveText("Progresión: Acorde 1 de 2");
    await page.reload();
    await page.getByRole("button", { name: "PROGRESIONES", exact: true }).tap();
    await expect(page.getByRole("button", { name: /^1\. B/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^2\. C/ })).toBeVisible();
    await page.getByRole("button", { name: "Eliminar acorde" }).tap();
    await expect(page.getByRole("heading", { level: 2 })).toHaveText("C (Do) mayor / E (Mi)");
    await page.getByLabel("BPM", { exact: true }).fill("120");
    await page.getByLabel("Modo", { exact: true }).selectOption("arpeggio");
    await page.getByLabel("Repetir progresión").check();
    await selectProgression(page, /^Rock/);
    await expect(page.getByLabel("BPM", { exact: true })).toHaveValue("100");
    await selectProgression(page, /^Ensáyo/);
    await page.reload();
    await page.getByRole("button", { name: "PROGRESIONES", exact: true }).tap();
    await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("Ensáyo");
    await expect(page.getByLabel("Inversión")).toHaveValue("1");
    await expect(page.getByLabel("Registro")).toHaveValue("-1");
    await expect(page.getByLabel("Modo", { exact: true })).toHaveValue("arpeggio");
    await expect(page.getByLabel("BPM", { exact: true })).toHaveValue("120");
    await expect(page.getByLabel("Repetir progresión")).toBeChecked();
    await page.getByRole("button", { name: "Reproducir progresión" }).tap();
    await expect(page.getByRole("img").locator('[data-playing-midi="52"]')).toBeVisible();
    const pause = page.getByRole("button", { name: "Pausar", exact: true });
    await expect(pause).toHaveText("");
    await pause.tap();
    await expect(page.locator("[data-playing-midi]")).toHaveCount(0);
    await page.getByRole("button", { name: "Reanudar" }).tap();
    await expect(page.getByRole("img").locator("[data-playing-midi]")).toBeVisible();
    await page.getByRole("button", { name: "Detener progresión" }).tap();
    await expect(page.locator("[data-playing-midi]")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^1\. C/ })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: /^Progresión:/ }).tap();
    await page.getByRole("combobox", { name: "Buscar progresión..." }).fill("ENSAYO");
    await expect(page.getByRole("listbox").getByRole("option", { name: "Ensáyo" })).toHaveCount(1);
    await page.getByRole("listbox").getByRole("option", { name: "Ensáyo" }).tap();
    const remove = page.getByRole("button", { name: "Eliminar progresión" });
    page.once("dialog", (dialog) => dialog.dismiss());
    await remove.tap();
    await expect(remove).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept());
    await remove.tap();
    await expect(remove).toHaveCount(0);
    await page.keyboard.press("Control+z");
    await expect(remove).toBeVisible();
    await page.keyboard.press("Control+y");
    await expect(remove).toHaveCount(0);
    await page.reload();
    await page.getByRole("button", { name: "PROGRESIONES", exact: true }).tap();
    await page.getByRole("button", { name: /^Progresión:/ }).tap();
    await expect(page.getByRole("listbox").getByRole("option", { name: "Ensáyo" })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
  });

  test("plays sequential guitar chords and switches safely to a different progression", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Guitarra", exact: true }).tap();
    await page.getByRole("button", { name: "PROGRESIONES", exact: true }).tap();
    await page.getByLabel("BPM", { exact: true }).fill("240");
    await page.getByRole("button", { name: "Reproducir progresión" }).tap();
    await expect(page.getByRole("button", { name: /^1\. E/ })).toHaveAttribute("aria-current", "step");
    await expect(page.getByRole("button", { name: /^2\. A/ })).toHaveAttribute("aria-current", "step");
    await expect(page.getByRole("img", { name: "Guitarra A menor" })).toBeVisible();
    await page.getByLabel("BPM", { exact: true }).fill("180");
    await selectProgression(page, /^Pop/);
    await expect(page.locator('[aria-current="step"]')).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Detener progresión" })).toBeDisabled();
    await expect(page.getByLabel("BPM", { exact: true })).toHaveValue("180");
    await page.getByLabel("Modo", { exact: true }).selectOption("arpeggio");
    await page.getByRole("button", { name: "Reproducir progresión" }).tap();
    await expect(page.getByRole("img").locator('[data-playing-midi="48"]')).toBeVisible();
    await page.getByRole("button", { name: "Detener progresión" }).tap();
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
});

for (const [label, viewport] of Object.entries({ desktop: { width: 1280, height: 900 }, mobile: { width: 390, height: 844 } })) {
  test(`captures both tabs at ${label} width`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport, ...(label === "mobile" ? { isMobile: true, hasTouch: true, userAgent: devices["Pixel 7"].userAgent } : {}),
    });
    try {
      const page = await context.newPage();
      await page.goto("/");
      await expect(page.getByText("ACORDE SELECCIONADO", { exact: true })).toBeVisible();
      await page.screenshot({ path: `test-results/final/acordes-${label}.png`, fullPage: true });
      await page.getByRole("button", { name: "PROGRESIONES", exact: true }).click();
      await page.getByRole("button", { name: /^3\. B/ }).click();
      await page.getByRole("button", { name: "Guitarra", exact: true }).click();
      await expect(page.getByTestId("progression-count")).toHaveText("Progresión: Acorde 3 de 4");
      await page.screenshot({ path: `test-results/final/progresiones-${label}.png`, fullPage: true });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      const bounds = await page.getByRole("img").boundingBox();
      expect(Math.abs(bounds!.x + bounds!.width / 2 - viewport.width / 2)).toBeLessThan(2);
    } finally {
      await context.close();
    }
  });
}

test("keeps editing available when progression storage is blocked or full", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => { throw new DOMException("Blocked", "SecurityError"); };
    Storage.prototype.setItem = () => { throw new DOMException("Full", "QuotaExceededError"); };
  });
  await page.goto("/");
  await page.getByRole("button", { name: "PROGRESIONES", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("E (Mi) menor");
  await page.getByRole("button", { name: "Nueva progresión" }).click();
  await expect(page.getByRole("status")).toHaveText(/No se pudieron guardar/);
  await page.getByRole("button", { name: "Agregar acorde" }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("C (Do) mayor");
});

test("handles a quota error, then saves the latest edit when storage becomes available", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    let failed = false;
    Storage.prototype.setItem = function (key, value) {
      if (!failed && key === "acordia-saved-progressions") {
        failed = true;
        throw new DOMException("Full", "QuotaExceededError");
      }
      setItem.call(this, key, value);
    };
  });
  await page.getByRole("button", { name: "PROGRESIONES", exact: true }).click();
  await page.getByRole("button", { name: "Nueva progresión" }).click();
  await expect(page.getByRole("status")).toHaveText(/No se pudieron guardar/);
  await page.getByLabel("Nombre", { exact: true }).fill("Recuperada");
  await expect(page.getByText(/No se pudieron guardar/)).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "PROGRESIONES", exact: true }).click();
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("Recuperada");
});
