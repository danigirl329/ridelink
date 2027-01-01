import { readFileSync } from "node:fs";
import { it, expect, vi, afterEach } from "vitest";
import { distance, height, preparePreview, type Reply } from "./preview";
import { selectFile } from "./selection";
import { defaultLimits } from "@ridelink/gpx-core";

const fixture = (name: string) =>
  readFileSync(
    new URL(`../../../../fixtures/gpx/${name}.gpx`, import.meta.url),
  );
function preview(name: string) {
  const result = preparePreview(fixture(name));
  if (!result.preview) throw Error(result.error);
  return result.preview;
}
it("keeps every nonempty segment separate across tracks", () => {
  const p = preview("disconnected");
  expect(p.counts).toMatchObject({ tracks: 2, segments: 4 });
  expect(p.geometry?.lines.map((l) => l.points.length)).toEqual([2, 2, 1]);
  expect(p.elevation).toBeNull();
  expect(p.warnings).toEqual([["INSUFFICIENT_GEOMETRY", 2]]);
});
it("prepares all point types, even with no basemap", () => {
  const p = preview("mixed");
  expect(p.geometry?.lines.map((l) => l.kind)).toEqual(["track", "route"]);
  expect(p.geometry?.markers).toHaveLength(1);
  expect(p.elevation).toMatchObject({ minM: -2.5, maxM: 100 });
  expect(preview("route").geometry?.lines[0]?.kind).toBe("route");
  expect(preview("waypoint").geometry).toMatchObject({
    markers: [{ x: 0, y: -0 }],
    lines: [],
  });
  expect(preview("minimal11").geometry).toBeNull();
  expect(preview("duplicate").geometry?.lines[0]?.points).toHaveLength(3);
});
it("keeps unrelated routes separate", () => {
  const bytes = new TextEncoder().encode(
    fixture("route")
      .toString()
      .replace("</gpx>", '<rte><rtept lat="20" lon="20"/></rte></gpx>'),
  );
  expect(
    preparePreview(bytes).preview?.geometry?.lines.map((l) => l.points.length),
  ).toEqual([2, 1]);
});
it("fits the short arc at the antimeridian", () => {
  const g = preview("dateline").geometry;
  expect(g).toMatchObject({ left: 179, right: 181 });
});
it("converts from source units without accumulating rounding", () => {
  expect(distance(1609.344, true)).toBe("1.00 mi");
  expect(distance(1609.344, false)).toBe("1.61 km");
  expect(height(30.48, true)).toBe("100 ft");
  expect(height(-10, false)).toBe("-10 m");
});
it.each(["invalid", "malformed", "doctype", "deep"])(
  "reports %s without preview",
  (name) => {
    const reply = preparePreview(fixture(name));
    expect(reply.error).toBeTruthy();
    expect(reply.preview).toBeUndefined();
  },
);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it("runs the worker handler with a File and forwards only display data", async () => {
  const postMessage = vi.fn();
  const scope = {
    postMessage,
    onmessage: undefined as undefined | ((e: { data: File }) => Promise<void>),
  };
  vi.stubGlobal("self", scope);
  await import("./preview.worker");
  const file = new File([Uint8Array.from(fixture("mixed"))], "local.gpx");
  await scope.onmessage?.({ data: file });
  expect(postMessage).toHaveBeenCalledWith(
    expect.objectContaining({ preview: preview("mixed") }),
  );
  expect(JSON.stringify(postMessage.mock.calls)).not.toContain("Example");
  vi.spyOn(file, "arrayBuffer").mockRejectedValueOnce(
    new Error("private details"),
  );
  await scope.onmessage?.({ data: file });
  expect(postMessage).toHaveBeenLastCalledWith({
    error: expect.stringMatching(/Unable to read/),
  });
});
const file = new File(["test"], "valid.gpx");
function stubWorker() {
  return {
    terminate: vi.fn(),
    postMessage: vi.fn(),
    onmessage: undefined,
    onerror: undefined,
  } as unknown as Worker;
}
it("rejects oversized files before creating a worker or reading", () => {
  const big = new File([new Uint8Array(defaultLimits.bytes + 1)], "large.gpx");
  const read = vi.spyOn(big, "arrayBuffer");
  const start = vi.fn(stubWorker),
    finish = vi.fn();
  selectFile(big, finish, start);
  expect(finish).toHaveBeenCalledWith({
    error: expect.stringMatching(/too large/),
  });
  expect(start).not.toHaveBeenCalled();
  expect(read).not.toHaveBeenCalled();
});
it("ignores a late result after replacement or cancellation", () => {
  const old = stubWorker(),
    next = stubWorker(),
    finish = vi.fn();
  const cancel = selectFile(file, finish, () => old);
  cancel?.();
  selectFile(file, finish, () => next);
  const send = (worker: Worker, data: Reply) =>
    worker.onmessage?.(new MessageEvent("message", { data }));
  send(next, preparePreview(fixture("mixed")));
  send(old, { error: "stale" });
  expect(finish).toHaveBeenCalledTimes(1);
  expect(finish).toHaveBeenCalledWith(
    expect.objectContaining({ preview: preview("mixed") }),
  );
  expect(old.terminate).toHaveBeenCalled();
  expect(next.terminate).toHaveBeenCalled();
});
it("terminates a stalled worker and surfaces one error", () => {
  vi.useFakeTimers();
  const worker = stubWorker(),
    finish = vi.fn();
  selectFile(file, finish, () => worker);
  vi.advanceTimersByTime(15000);
  expect(worker.terminate).toHaveBeenCalled();
  expect(finish).toHaveBeenCalledWith({
    error: expect.stringMatching(/timed out/),
  });
});
it("handles disabled workers without falling back to UI-thread parsing", () => {
  const finish = vi.fn();
  selectFile(file, finish, () => {
    throw Error("disabled");
  });
  expect(finish).toHaveBeenCalledWith({
    error: expect.stringMatching(/unavailable/),
  });
});

it("draws separate paths and distinguishes estimates without a tile layer", async () => {
  const { paint } = await import("./map");
  vi.stubGlobal("devicePixelRatio", 1);
  const context = {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    setLineDash: vi.fn(),
    stroke: vi.fn(),
    rect: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
  };
  const canvas = {
    clientWidth: 360,
    clientHeight: 400,
    getContext: () => context,
  } as unknown as HTMLCanvasElement;
  const render = (name: string) => {
    const geometry = preview(name).geometry;
    if (!geometry) throw Error("Missing geometry");
    expect(paint(canvas, geometry, { zoom: 1, x: 0, y: 0 })).toBe(true);
  };
  render("rever-turn");
  expect(context.moveTo).toHaveBeenCalledTimes(1);
  expect(context.lineTo).toHaveBeenCalledTimes(3);
  expect(context.setLineDash).not.toHaveBeenCalledWith([8, 7]);
  expect(context.rect).toHaveBeenCalledTimes(2);
  vi.clearAllMocks();
  render("disconnected");
  expect(context.moveTo).toHaveBeenCalledTimes(3);
  expect(context.lineTo).toHaveBeenCalledTimes(2);
  expect(context.arc).toHaveBeenCalledTimes(6);
  render("mixed");
  expect(context.setLineDash).toHaveBeenCalledWith([8, 7]);
  expect(context.rect).toHaveBeenCalledTimes(1);
  render("waypoint");
  expect(context.rect).toHaveBeenLastCalledWith(172, 192, 16, 16);
});
it("shows embedded lines instead of the anchor chord, independently per group", () => {
  const p = preview("rever-turn");
  expect(p.geometry?.lines.map((l) => [l.kind, l.points.length])).toEqual([
    ["embedded", 4],
  ]);
  expect(p.geometry?.markers).toHaveLength(2);
  expect(p.counts.tracks).toBe(0);
  expect(
    preview("garmin-mixed").geometry?.lines.map((l) => l.points.length),
  ).toEqual([4, 3, 2, 2, 2]);
  expect(
    preview("garmin-unsupported").geometry?.lines.map((l) => l.points.length),
  ).toEqual([1, 3]);
  expect(preview("garmin-empty").warnings).toContainEqual([
    "INCOMPLETE_EMBEDDED",
    1,
  ]);
});
