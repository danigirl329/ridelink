import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { localDatabase, downloads } from "@ridelink/database";

const enabled =
  process.env.RIDELINK_LOCAL === "1" &&
  process.env.DATABASE_URL === process.env.RIDELINK_TEST_URL &&
  !!process.env.RIDELINK_TEST_URL?.endsWith("/ridelink_test");
test.skip(
  !enabled,
  "Requires an isolated migrated ridelink_test database and local launcher",
);
test("publishes only after confirmation and delivers to an independent recipient", async ({
  page,
  browser,
  request,
}) => {
  const published: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST") published.push(req.url());
  });
  await page.goto("/upload");
  await page
    .locator("input[type=file]")
    .setInputFiles(resolve("fixtures/gpx/mixed.gpx"));
  await page.getByLabel("Ride name").fill("Ridge Test");
  await page.getByLabel("Description (optional)").fill("Meet at the trail");
  expect(published).toEqual([]);
  await page.getByLabel(/I reviewed/).check();
  await page.getByLabel(/I confirm/).check();
  await page.getByRole("button", { name: "Publish ride" }).press("Enter");
  const field = page.getByLabel("Unlisted sharing link");
  await expect(field).toBeVisible();
  const link = await field.inputValue();
  expect(link).toMatch(/^http:\/\/127\.0\.0\.1:3100\/r\/[0-9a-f]{48}$/);
  expect(published).toHaveLength(1);
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByText(/Link copied|copy it manually/)).toBeVisible();
  const id = link.split("/").pop()!;
  const other = await browser.newContext({ viewport: page.viewportSize() });
  const db = localDatabase(process.env.RIDELINK_TEST_URL!);
  const manage = (...args: string[]) =>
    execFileSync(process.execPath, ["apps/web/local/cli.ts", ...args], {
      stdio: "pipe",
    });
  try {
    const recipient = await other.newPage();
    await recipient.goto(link);
    await expect(
      recipient.getByRole("heading", { name: "Ridge Test" }),
    ).toBeVisible();
    await expect(recipient.locator("canvas")).toBeVisible();
    await expect(recipient.getByText("Meet at the trail")).toBeVisible();
    await expect(recipient.getByText("Download original GPX")).toHaveCount(0);
    expect(
      await recipient.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (await request.get("/api/v1/rides/" + id + "/original")).status(),
    ).toBe(404);
    const arriving = recipient.waitForEvent("download");
    await recipient.getByText("Download sharing GPX").click();
    const downloaded = await arriving;
    expect(downloaded.suggestedFilename()).toBe("Ridge-Test-clean.gpx");
    const xml = readFileSync(await downloaded.path(), "utf8");
    expect(xml).toContain("<name>Ridge Test</name>");
    expect(xml).not.toContain("Example");
    const row = await db.repository.locked((tx) => tx.find("shareId", id));
    await expect
      .poll(
        async () =>
          (await db.db.select().from(downloads)).filter(
            (d) => d.rideId === row?.ride.id,
          ).length,
      )
      .toBe(1);
    manage("replace", id, resolve("fixtures/gpx/track.gpx"));
    await recipient.reload();
    await expect(recipient.getByText("111.20 km")).toBeVisible();
    manage("delete", id, "--confirm");
    await recipient.reload();
    await expect(
      recipient.getByText("Ride unavailable", { exact: true }),
    ).toBeVisible();
  } finally {
    await other.close();
    if (await db.repository.locked((tx) => tx.find("shareId", id)))
      manage("delete", id, "--confirm");
    await db.close();
  }
});
test("original delivery requires explicit opt-in and replacement disables it", async ({
  page,
  request,
}) => {
  await page.goto("/upload");
  const path = resolve("fixtures/gpx/track.gpx");
  await page.locator("input[type=file]").setInputFiles(path);
  await page.getByLabel("Ride name").fill("Track");
  await page.getByLabel(/Also allow/).check();
  await page.getByLabel(/I confirm/).check();
  await page.getByRole("button", { name: "Publish ride" }).click();
  const link = await page.getByLabel("Unlisted sharing link").inputValue();
  const id = link.split("/").pop()!;
  const url = "/api/v1/rides/" + id + "/original";
  try {
    await page.goto(link);
    await expect(page.getByText("Download original GPX")).toBeVisible();
    expect(
      (await (await request.get(url)).body()).equals(readFileSync(path)),
    ).toBe(true);
    execFileSync(process.execPath, [
      "apps/web/local/cli.ts",
      "replace",
      id,
      path,
    ]);
    expect((await request.get(url)).status()).toBe(404);
  } finally {
    execFileSync(process.execPath, [
      "apps/web/local/cli.ts",
      "delete",
      id,
      "--confirm",
    ]);
  }
});
