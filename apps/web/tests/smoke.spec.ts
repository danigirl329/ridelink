import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const fixture = (name: string) => resolve("fixtures/gpx/" + name + ".gpx");
const choose = (page: Page, name: string) =>
  page.locator('input[type="file"]').setInputFiles(fixture(name));
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const drawing = (page: Page) =>
  page.locator("canvas").evaluate((el) => {
    if (!(el instanceof HTMLCanvasElement)) throw Error("Expected canvas");
    return el.toDataURL();
  });
test("preview and replace a local selection", async ({ page, request }) => {
  const response = await request.get("/api/v1/health");
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({ status: "ok" });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /One route/ })).toBeVisible();
  expect(await fits(page)).toBe(true);
  await page.getByRole("link", { name: "Preview a GPX file" }).click();
  const input = page.getByLabel("Choose file");
  const status = page.locator("#result");
  await expect(status).toContainText("No file selected");
  await input.setInputFiles({
    name: "ride.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("test"),
  });
  await expect(status).toContainText("ending in .gpx");
  await input.setInputFiles({
    name: "ride.GPX",
    mimeType: "application/octet-stream",
    buffer: readFileSync(fixture("mixed")),
  });
  await expect(status).toContainText("Preview ready");
  await expect(page.getByRole("heading", { name: "ride.GPX" })).toBeVisible();
  await expect(page.getByText("222.39 km")).toBeVisible();
  await page.getByRole("button", { name: "mi", exact: true }).click();
  await expect(page.getByText("138.19 mi")).toBeVisible();
  expect(await fits(page)).toBe(true);
  await choose(page, "invalid");
  await expect(status).toContainText("Invalid position");
  await expect(page.locator("canvas")).toHaveCount(0);
  await choose(page, "malformed");
  await expect(status).toContainText("Invalid GPX");
  await input.setInputFiles({
    name: "big.gpx",
    mimeType: "application/gpx+xml",
    buffer: Buffer.alloc(4194305),
  });
  await expect(status).toContainText("File too large");
  await page.getByRole("button", { name: "Clear selection" }).click();
  await expect(status).toContainText("No file selected");
  await expect(input).toBeFocused();
});
test("renders only real segments and supports map controls", async ({
  page,
}) => {
  await page.goto("/upload");
  await choose(page, "disconnected");
  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  await expect(page.getByText("Unavailable", { exact: true })).toBeVisible();
  await expect(page.getByText("× 2")).toBeVisible();
  await expect
    .poll(() =>
      canvas.evaluate((el) => {
        if (!(el instanceof HTMLCanvasElement)) throw Error("Expected canvas");
        const context = el.getContext("2d");
        if (!context) throw Error("Missing canvas context");
        const { width: w, height: h } = el;
        const ink = (x: number, width: number) =>
          context
            .getImageData(x, 0, width, h)
            .data.some((v, i) => i % 4 === 3 && v > 0);
        return [
          ink(0, w * 0.26),
          ink(w * 0.33, w * 0.23),
          ink(w * 0.6, w * 0.4),
        ];
      }),
    )
    .toEqual([true, false, true]);
  const initial = await drawing(page);
  await canvas.press("ArrowLeft");
  await expect.poll(() => drawing(page)).not.toBe(initial);
  await page.getByRole("button", { name: "Fit", exact: true }).click();
  await expect.poll(() => drawing(page)).toBe(initial);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(() => drawing(page)).not.toBe(initial);
});
test("supports drag and drop, route-only, waypoint-only and empty data", async ({
  page,
}) => {
  await page.goto("/upload");
  const dataTransfer = await page.evaluateHandle(
    (content) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([content], "route.gpx"));
      return transfer;
    },
    readFileSync(fixture("route"), "utf8"),
  );
  await page.locator(".box").dispatchEvent("drop", { dataTransfer });
  await expect(page.locator(".key")).toContainText("Route estimate");
  await expect(page.locator(".key")).not.toContainText("Track");
  await choose(page, "waypoint");
  await expect(page.locator(".key")).toContainText("Waypoint");
  await expect(page.locator(".key")).not.toContainText("Start");
  await choose(page, "minimal11");
  await expect(page.getByText(/No points to display/)).toBeVisible();
  await choose(page, "extensions");
  await expect(page.getByText(/Unsupported content/)).toBeVisible();
});
test("needs no basemap, uploads or persistent browser state", async ({
  page,
  context,
}) => {
  await page.goto("/upload");
  const unexpected: string[] = [];
  const origin = new URL(page.url()).origin;
  context.on("request", (request) => {
    const url = new URL(request.url());
    if (
      request.method() !== "GET" ||
      url.origin !== origin ||
      url.href.includes("private-synthetic") ||
      request.postData() !== null
    )
      unexpected.push(request.resourceType());
  });
  await context.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort(),
  );
  await page.locator("input").setInputFiles({
    name: "private-synthetic.gpx",
    mimeType: "application/gpx+xml",
    buffer: readFileSync(fixture("mixed")),
  });
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.locator("#result")).toContainText("Preview ready");
  expect(
    await page.evaluate(async () => [
      localStorage.length,
      sessionStorage.length,
      (await indexedDB.databases()).length,
      (await caches.keys()).length,
    ]),
  ).toEqual([0, 0, 0, 0]);
  expect(unexpected).toEqual([]);
  await page.reload();
  await expect(page.locator("#result")).toContainText("No file selected");
  await expect(page.locator("canvas")).toHaveCount(0);
});
test("cancel stops processing and replacement ignores a delayed worker", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const Native = window.Worker;
    let instances = 0;
    window.Worker = class extends Native {
      override postMessage(file: File) {
        if (++instances <= 2) return;
        super.postMessage(file);
      }
    };
  });
  await page.goto("/upload");
  await choose(page, "mixed");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator("#result")).toContainText("No file selected");
  await choose(page, "track");
  await expect(
    page.getByText("Reading and checking", { exact: false }),
  ).toBeVisible();
  await choose(page, "waypoint");
  await expect(page.locator(".key")).toContainText("Waypoint");
});
test("distinguishes REVER track and detailed route", async ({ page }) => {
  await page.goto("/upload");
  await choose(page, "rever-static");
  await expect(page.getByText("143.92 km")).toBeVisible();
  await choose(page, "rever-turn");
  await expect(page.locator(".key")).toContainText("Embedded path");
  await expect(page.locator(".key")).not.toContainText("Route estimate");
  await expect(page.getByText("143.92 km")).toBeVisible();
  await expect(page.getByText("13.22 km")).toBeVisible();
  await page.getByRole("button", { name: "mi", exact: true }).click();
  await expect(page.getByText("89.43 mi")).toBeVisible();
  await expect(await fits(page)).toBe(true);
});
