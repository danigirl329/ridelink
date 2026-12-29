import { expect, it } from "vitest";
import { hasGpxExtension } from "./index";
it("recognizes only a final GPX extension", () => {
  expect(hasGpxExtension("ridge.GPX")).toBe(true);
  for (const name of ["", ".gpx", "route.gpx.xml", "ridegpx"])
    expect(hasGpxExtension(name)).toBe(false);
});
