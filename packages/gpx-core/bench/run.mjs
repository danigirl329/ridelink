// Node 24 runs the erasable TypeScript parser directly. No test runner or network.
import { execFileSync } from "node:child_process";
import { cpus } from "node:os";
import { fileURLToPath } from "node:url";
import { parseGpx, defaultLimits as limits } from "../src/parser.ts";
const root =
  '<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="Bench" xmlns:v="urn:synthetic">';
const wrap = (body) => root + body + "</gpx>";
const track = (body) => wrap("<trk><trkseg>" + body + "</trkseg></trk>");
const basic = '<trkpt lat="0" lon="1"/>';
const extension = "<extensions><v:data>1</v:data></extensions>";
function rich(n) {
  const point = (tag, i) =>
    `<${tag} lat="${(i / 100000).toFixed(5)}" lon="1"><ele>${i % 100}</ele><time>2026-01-01T00:00:00Z</time></${tag}>`;
  const samples = Array.from({ length: n - 1 }, (_, i) => point("trkpt", i));
  samples.splice(Math.floor(n / 2), 0, "</trkseg><trkseg>");
  return wrap(
    point("wpt", 0) +
      "<trk><trkseg>" +
      samples.join("") +
      "</trkseg></trk>" +
      extension,
  );
}
function attributes(n) {
  return Array.from({ length: n }, (_, i) => ` a${i}="1"`).join("");
}
function attributeLoad(n) {
  // Four root attributes. Keep the load opaque to avoid hitting warnings first.
  const count = n - 4;
  return wrap(
    "<extensions><v:data>" +
      ("<x" + attributes(32) + "/>").repeat(Math.floor(count / 32)) +
      "<x" +
      attributes(count % 32) +
      "/></v:data></extensions>",
  );
}
const cases = [];
function add(name, make, expected = "ok") {
  cases.push({ name, make, expected });
}
for (const n of [100, 1000, 5000, 10000, 19998, 20000])
  add("rich " + n, () => rich(n), n === 20000 ? "elements" : "ok");
for (const d of [0, 1]) {
  const pair = (key, make) =>
    add(
      key + " " + (limits[key] + d),
      () => make(limits[key] + d),
      d ? key : "ok",
    );
  pair("points", (n) => track(basic.repeat(n)));
  pair("bytes", (n) =>
    track(basic.repeat(2) + " ".repeat(n - track(basic.repeat(2)).length)),
  );
  pair("depth", (n) => wrap("<x>".repeat(n - 1) + "</x>".repeat(n - 1)));
  pair("elements", (n) =>
    wrap(
      "<extensions><v:data>" + "<x/>".repeat(n - 3) + "</v:data></extensions>",
    ),
  );
  pair("attributes", attributeLoad);
  pair("attributesPerElement", (n) => wrap("<x" + attributes(n) + "/>"));
  pair("namespaceLength", (n) => wrap('<x xmlns:x="' + "x".repeat(n) + '"/>'));
  pair("warnings", (n) =>
    track(('<trkpt lat="0" lon="1">' + extension + "</trkpt>").repeat(n)),
  );
}
add(
  "late warnings",
  () =>
    track(
      basic.repeat(18000) +
        ('<trkpt lat="0" lon="1">' + extension + "</trkpt>").repeat(1001),
    ),
  "warnings",
);
const mib = 1024 * 1024;
const runs = 5;
function measure({ make, expected }) {
  const bytes = Buffer.from(make());
  parseGpx(Buffer.from(rich(100)));
  const times = [],
    heap = [];
  let outcome;
  for (let i = 0; i < runs; i++) {
    global.gc();
    const before = process.memoryUsage().heapUsed;
    const start = performance.now();
    const result = parseGpx(bytes);
    times.push(performance.now() - start);
    heap.push((process.memoryUsage().heapUsed - before) / mib);
    outcome = result.ok
      ? "ok"
      : Object.keys(limits).find(
          (key) =>
            result.error.code === "LIMIT_EXCEEDED" &&
            result.error.message === `Exceeded the ${key} limit.`,
        );
    if (outcome !== expected)
      throw Error(`Expected ${expected}, saw ${outcome}`);
  }
  const median = (values) =>
    values.sort((a, b) => a - b)[Math.floor(runs / 2)].toFixed(2);
  return [
    bytes.length,
    median(times),
    median(heap),
    (process.resourceUsage().maxRSS / 1024).toFixed(1),
    outcome,
  ];
}
if (process.argv[2]) {
  console.log(JSON.stringify(measure(cases[Number(process.argv[2])])));
} else {
  console.log(
    `Node ${process.version}, ${process.platform} ${process.arch}, ${cpus()[0]?.model}. ${runs} samples per case.`,
  );
  console.log(
    "\n| Case | Bytes | Median ms | Median heap Δ MiB | Peak RSS MiB | Result |\n|---|---:|---:|---:|---:|---|",
  );
  for (const [i, { name }] of cases.entries()) {
    const row = execFileSync(
      process.execPath,
      ["--expose-gc", fileURLToPath(import.meta.url), String(i)],
      { encoding: "utf8", timeout: 30000 },
    );
    console.log("| " + [name, ...JSON.parse(row)].join(" | ") + " |");
  }
}
