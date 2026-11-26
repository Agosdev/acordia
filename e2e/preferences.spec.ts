import { expect, test } from "@playwright/test";

test("defaults to Spanish and both notations and preserves independent changes", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Idioma", { exact: true })).toHaveValue("es");
  await expect(page.getByLabel("Notación", { exact: true })).toHaveValue("both");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("C (Do) mayor");
  await page.getByLabel("Idioma", { exact: true }).selectOption("en");
  await expect(page.getByLabel("Notation", { exact: true })).toHaveValue("both");
  await page.getByLabel("Notation", { exact: true }).selectOption("american");
  await page.reload();
  await expect(page.getByLabel("Language", { exact: true })).toHaveValue("en");
  await expect(page.getByLabel("Notation", { exact: true })).toHaveValue("american");
  await page.getByRole("button", { name: "PROGRESSIONS", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("E minor");
  await page.getByLabel("Language", { exact: true }).selectOption("es");
  await expect(page.getByLabel("Notación", { exact: true })).toHaveValue("american");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("E menor");
});

test("repairs each missing or invalid preference without touching valid choices or saved progressions", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem("acordia-chord-lang", "en");
    localStorage.removeItem("acordia-notation");
    localStorage.setItem("acordia-saved-progressions", JSON.stringify([
      { id: "my-progression", name: "Ensayo", chords: [{ root: "D", type: "minor", raw: "Dm" }] },
    ]));
    localStorage.setItem("acordia-progression-selected", "my-progression");
  });
  await page.reload();
  await expect(page.getByLabel("Language", { exact: true })).toHaveValue("en");
  await expect(page.getByLabel("Notation", { exact: true })).toHaveValue("both");
  await page.getByRole("button", { name: "PROGRESSIONS", exact: true }).click();
  await expect(page.getByRole("button", { name: "Progression: Ensayo" })).toBeVisible();
  await page.evaluate(() => {
    localStorage.setItem("acordia-chord-lang", "invalid");
    localStorage.setItem("acordia-notation", "latin");
  });
  await page.reload();
  await expect(page.getByLabel("Idioma", { exact: true })).toHaveValue("es");
  await expect(page.getByLabel("Notación", { exact: true })).toHaveValue("latin");
  await page.getByRole("button", { name: "PROGRESIONES", exact: true }).click();
  await expect(page.getByRole("button", { name: "Progresión: Ensayo" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Re menor");
});
