"use client";
import { useState } from "react";
import RouteMap from "./map";
import { distance, height, warningLabels, type Preview } from "./preview";

export default function Details({ preview: p }: { preview: Preview }) {
  const [miles, setMiles] = useState(false);
  const c = p.counts;
  const stats = [
    ["Track distance", c.trackPoints ? distance(p.trackDistanceM, miles) : "—"],
    [
      "Embedded path distance",
      c.embeddedPoints ? distance(p.embeddedDistanceM, miles) : "—",
    ],
    [
      "Straight-line estimate",
      c.routePoints ? distance(p.routeEstimateM, miles) : "—",
    ],
    ["Tracks", c.tracks],
    ["Segments", c.segments],
    ["Routes", c.routes],
    ["Waypoints", c.waypoints],
    ["Track points", c.trackPoints],
    ["Route points", c.routePoints],
    ["Standard points", c.points],
    ["Embedded points", c.embeddedPoints ?? 0],
    [
      "Elevation",
      p.elevation
        ? p.elevation.minM === p.elevation.maxM
          ? height(p.elevation.minM, miles)
          : height(p.elevation.minM, miles) +
            " to " +
            height(p.elevation.maxM, miles)
        : "Unavailable",
    ],
  ] as const;
  return (
    <>
      {p.warnings.some(
        ([code]) =>
          code === "EXTENSION_OMITTED" || code === "INCOMPLETE_EMBEDDED",
      ) && (
        <p className="warnings" role="status">
          This preview may be incomplete. Check the warnings before relying on
          the distances or lines.
        </p>
      )}
      {c.embeddedPoints > 0 && (
        <p className="note">
          Detailed route geometry recognized from Garmin v3 extensions. Each
          embedded path is shown separately. This does not verify turn-by-turn
          directions.
        </p>
      )}
      <div className="summary-grid">
        {p.geometry ? (
          <RouteMap geometry={p.geometry} />
        ) : (
          <div className="empty">
            No points to display. Choose a file with tracks, routes or
            waypoints.
          </div>
        )}
        <aside aria-label="Route information">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>GPX {p.version}</h2>
            <div className="units" role="group" aria-label="Distance units">
              <button aria-pressed={!miles} onClick={() => setMiles(false)}>
                km
              </button>
              <button aria-pressed={miles} onClick={() => setMiles(true)}>
                mi
              </button>
            </div>
          </div>
          <dl>
            {stats.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p className="note">
            Straight-line estimates join standard route points only. They do not
            measure driving distance or predict how a navigation app will route
            you.
          </p>
        </aside>
      </div>
      {p.warnings.length > 0 && (
        <section className="warnings">
          <h2>Preview warnings</h2>
          <ul>
            {p.warnings.map(([code, n]) => (
              <li key={code}>
                {warningLabels[code]} <strong>× {n}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
