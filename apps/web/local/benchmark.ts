import { isolate } from "./isolate.ts";
for (const count of [8155, 15000, 19998, 20000, 20001]) {
  const dense = count !== 20001;
  const samples = Array.from(
    { length: count },
    (_, i) =>
      `<trkpt lat="${(i / 100000).toFixed(5)}" lon="0">${dense ? "<ele>200</ele><time>2020-01-01T00:00:00Z</time>" : ""}</trkpt>`,
  );
  const bytes = Buffer.from(
    '<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1" creator="calimoto gpx export (https://calimoto.com)"><trk><trkseg>' +
      samples.join("") +
      "</trkseg></trk></gpx>",
  );
  const times = [];
  let outcome = "";
  for (let i = 0; i < 3; i++) {
    const start = performance.now();
    const result = await isolate(bytes, "Synthetic touring ride");
    times.push(performance.now() - start);
    outcome = result.copy ? "validated" : result.error;
    if (count <= 19998 !== Boolean(result.copy))
      throw Error("Unexpected boundary");
  }
  console.log(
    count,
    bytes.length,
    Math.round(times.sort((a, b) => a - b)[1] ?? 0),
    outcome,
  );
}
