import { test, expect } from "@playwright/test";
test("preview a local selection", async ({ page, request }) => {
  const response = await request.get("/api/v1/health");
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({ status: "ok" });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /One route/ })).toBeVisible();
  const fits = () =>
    page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  expect(await fits()).toBe(true);
  await page.getByRole("link", { name: "Try the file picker" }).click();
  const input = page.getByLabel("Choose file");
  const status = page.locator("#result");
  await expect(status).toHaveText("No file selected");
  for (const name of ["ride.txt", "ride.GPX"]) {
    await input.setInputFiles({
      name,
      mimeType: "application/octet-stream",
      buffer: Buffer.from("placeholder"),
    });
    await expect(status).toContainText(
      name.endsWith("txt") ? "ending in .gpx" : "ride.GPX",
    );
  }
  expect(await fits()).toBe(true);
  await page.getByRole("button", { name: "Clear selection" }).click();
  await expect(status).toHaveText("No file selected");
  await expect(input).toBeFocused();
});
