import { devices, test, expect } from "@playwright/test";

test("restores Pop, reorders by position and undoes selection without visible history buttons", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "PROGRESIONES", exact: true }).click();
  const selector = page.getByRole("button", { name: /^Progresión:/ });
  await expect(page.getByRole("button", { name: /Deshacer|Rehacer/ })).toHaveCount(0);
  await selector.click();
  await expect(page.getByRole("listbox").getByRole("option")).toHaveCount(6);
  await page.getByRole("listbox").getByRole("option", { name: /^Pop/ }).click();
  await page.getByRole("button", { name: /^3\. A/ }).click();
  await page.getByLabel("Tónica").selectOption("E");
  const title = page.getByRole("heading", { level: 2 });
  await expect(title).toHaveText("E (Mi) menor");
  await page.keyboard.press("Control+z");
  await expect(title).toHaveText("A (La) menor");
  await page.keyboard.press("Meta+Shift+z");
  await expect(title).toHaveText("E (Mi) menor");
  await page.getByLabel("Posición del acorde").selectOption("0");
  await expect(page.getByRole("button", { name: /^1\. E/ })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Meta+z");
  await expect(page.getByRole("button", { name: /^3\. E/ })).toHaveAttribute("aria-pressed", "true");

  await selector.click();
  await page.getByRole("listbox").getByRole("option", { name: /^Rock/ }).click();
  await expect(selector).toHaveAccessibleName(/Rock/);
  await page.keyboard.press("Control+z");
  await expect(selector).toHaveAccessibleName(/Pop/);
  await expect(title).toHaveText("E (Mi) menor");
  await page.keyboard.press("Control+Shift+z");
  await expect(selector).toHaveAccessibleName(/Rock/);
  await page.keyboard.press("Control+z");
  await page.reload();
  await page.getByRole("button", { name: "PROGRESIONES", exact: true }).click();
  await expect(selector).toHaveAccessibleName(/Pop/);
  await page.getByRole("button", { name: /^3\. E/ }).click();
  await expect(title).toHaveText("E (Mi) menor");
});

test("keeps native text undo and groups successive tempo changes", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "PROGRESIONES", exact: true }).click();
  const name = page.getByLabel("Nombre", { exact: true });
  await name.focus();
  await name.evaluate((input: HTMLInputElement) => input.setSelectionRange(input.value.length, input.value.length));
  await name.pressSequentially(" ensayo");
  await expect(name).toHaveValue("Rock ensayo");
  await name.press("ControlOrMeta+z");
  await expect(name).not.toHaveValue("Rock ensayo");
  for (let remaining = 6; remaining > 0 && await name.inputValue() !== "Rock"; remaining--) {
    await name.press("ControlOrMeta+z");
  }
  await expect(name).toHaveValue("Rock");
  const bpm = page.getByLabel("BPM", { exact: true });
  await bpm.fill("130");
  await bpm.fill("150");
  await bpm.fill("210");
  await page.getByRole("heading", { level: 2 }).click();
  await page.keyboard.press("Control+z");
  await expect(bpm).toHaveValue("100");
  await page.keyboard.press("Control+Shift+z");
  await expect(bpm).toHaveValue("210");
});

test.describe("touch viewport", () => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

  test("keeps edit history inside the touch menu and restores it safely during audio", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "PROGRESIONES", exact: true }).tap();
    await expect(page.getByRole("button", { name: "Deshacer" })).toHaveCount(0);
    await page.locator("summary[aria-label='Historial de edición']").tap();
    const undo = page.getByRole("button", { name: "Deshacer", exact: true });
    const redo = page.getByRole("button", { name: "Rehacer", exact: true });
    await expect(undo).toBeDisabled();
    await expect(redo).toBeDisabled();
    await page.locator("summary[aria-label='Historial de edición']").tap();
    await page.getByLabel("Inversión").selectOption("1");
    await page.getByLabel("BPM", { exact: true }).fill("130");
    await page.getByRole("button", { name: "Reproducir progresión" }).tap();
    await expect(page.locator('[aria-current="step"]')).toHaveCount(1);
    await page.locator("summary[aria-label='Historial de edición']").tap();
    await undo.tap();
    await expect(page.getByLabel("BPM", { exact: true })).toHaveValue("100");
    await expect(page.getByRole("button", { name: "Detener progresión" })).toBeEnabled();
    await undo.tap();
    await expect(page.getByLabel("Inversión")).toHaveValue("0");
    await expect(page.getByRole("button", { name: "Detener progresión" })).toBeDisabled();
    await expect(page.locator('[aria-current="step"]')).toHaveCount(0);
    await redo.tap();
    await expect(page.getByLabel("Inversión")).toHaveValue("1");
  });
});
