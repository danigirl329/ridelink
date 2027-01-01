"use client";
import { useEffect, useRef, useState } from "react";
import type { Geometry, XY } from "./preview";

const embeddedColor = "#305886";
type View = { x: number; y: number; zoom: number };
const initial: View = { x: 0, y: 0, zoom: 1 };
function zoom(view: View, factor: number, anchor: XY = { x: 0, y: 0 }) {
  const next = Math.min(4096, Math.max(0.5, view.zoom * factor));
  const ratio = next / view.zoom;
  return {
    x: anchor.x + (view.x - anchor.x) * ratio,
    y: anchor.y + (view.y - anchor.y) * ratio,
    zoom: next,
  };
}

export function paint(canvas: HTMLCanvasElement, g: Geometry, view: View) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = Math.min(devicePixelRatio, 2);
  const width = Math.round(w * dpr),
    height = Math.round(h * dpr);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const spanX = g.right - g.left,
    spanY = g.bottom - g.top;
  // Leave enough room for the overlay controls without cropping endpoints.
  const fit = Math.min(
    spanX ? Math.max(w - 144, 1) / spanX : Infinity,
    spanY ? Math.max(h - 64, 1) / spanY : Infinity,
  );
  const scale = Number.isFinite(fit) ? view.zoom * fit : 1;
  const xy = (p: XY) => ({
    x: w / 2 + view.x + (p.x - (g.left + g.right) / 2) * scale,
    y: h / 2 + view.y + (p.y - (g.top + g.bottom) / 2) * scale,
  });
  const pine = "#173e32",
    clay = "#a4411c";
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const line of g.lines) {
    ctx.beginPath();
    line.points.forEach((p, i) => {
      const { x, y } = xy(p);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle =
      line.kind === "route"
        ? clay
        : line.kind === "embedded"
          ? embeddedColor
          : pine;
    ctx.lineWidth = line.kind === "route" ? 3 : 4;
    ctx.setLineDash(line.kind === "route" ? [8, 7] : []);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.lineWidth = 2;
  const pin = (p: XY, r: number, fill: string, square = false) => {
    const { x, y } = xy(p);
    ctx.beginPath();
    if (square) ctx.rect(x - r, y - r, r * 2, r * 2);
    else ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = "#fffef7";
    ctx.stroke();
  };
  for (const p of g.markers) pin(p, 8, "#936410", true);
  for (const line of g.lines) {
    const first = line.points[0],
      last = line.points.at(-1);
    if (first) pin(first, 7, pine);
    if (last) pin(last, 4, clay);
  }
  return true;
}

export default function RouteMap({ geometry }: { geometry: Geometry }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, XY>());
  const [view, setView] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState(0);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const observer = new ResizeObserver(() =>
      setSize((previous) => previous + 1),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const frame = requestAnimationFrame(() => {
      if (!paint(el, geometry, view)) setFailed(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [geometry, view, size]);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    function wheel(event: WheelEvent) {
      event.preventDefault();
      const anchor = {
        x: event.offsetX - (el?.clientWidth ?? 0) / 2,
        y: event.offsetY - (el?.clientHeight ?? 0) / 2,
      };
      setView((v) => zoom(v, event.deltaY < 0 ? 1.2 : 1 / 1.2, anchor));
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  function release(id: number) {
    pointers.current.delete(id);
  }
  return (
    <div>
      <div className="chart">
        <canvas
          ref={canvas}
          tabIndex={0}
          role="img"
          aria-label="GPX geometry, north up"
          aria-describedby="map-help"
          onKeyDown={(event) => {
            const key = event.key;
            if (
              ![
                "ArrowLeft",
                "ArrowRight",
                "ArrowUp",
                "ArrowDown",
                "+",
                "=",
                "-",
                "Home",
              ].includes(key)
            )
              return;
            event.preventDefault();
            if (key === "Home") setView(initial);
            else if (key.startsWith("Arrow"))
              setView((v) => ({
                ...v,
                x:
                  v.x +
                  (key === "ArrowLeft" ? 40 : key === "ArrowRight" ? -40 : 0),
                y:
                  v.y +
                  (key === "ArrowUp" ? 40 : key === "ArrowDown" ? -40 : 0),
              }));
            else setView((v) => zoom(v, key === "-" ? 0.5 : 2));
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }}
          onLostPointerCapture={(e) => release(e.pointerId)}
          onPointerCancel={(e) => release(e.pointerId)}
          onPointerUp={(e) => release(e.pointerId)}
          onPointerMove={(e) => {
            const active = pointers.current,
              old = active.get(e.pointerId);
            if (!old) return;
            const x = e.clientX,
              y = e.clientY;
            active.set(e.pointerId, { x, y });
            const other = [...active].find(([id]) => id !== e.pointerId)?.[1];
            if (other) {
              const start = Math.hypot(old.x - other.x, old.y - other.y);
              if (start < 1) return;
              const factor = Math.hypot(x - other.x, y - other.y) / start;
              const rect = e.currentTarget.getBoundingClientRect();
              const anchor = {
                x: (old.x + other.x - rect.width) / 2 - rect.left,
                y: (old.y + other.y - rect.height) / 2 - rect.top,
              };
              setView((v) => zoom(v, factor, anchor));
            } else
              setView((v) => ({
                ...v,
                x: v.x + x - old.x,
                y: v.y + y - old.y,
              }));
          }}
        />
        <span className="north" aria-hidden="true">
          ↑ N
        </span>
        <div className="map-tools">
          <button
            aria-label="Zoom in"
            onClick={() => setView((v) => zoom(v, 2))}
          >
            +
          </button>
          <button
            aria-label="Zoom out"
            onClick={() => setView((v) => zoom(v, 0.5))}
          >
            −
          </button>
          <button onClick={() => setView(initial)}>Fit</button>
        </div>
        {failed && (
          <p role="alert">Canvas unavailable. Route statistics are below.</p>
        )}
      </div>
      <div className="key">
        {geometry.lines.some((l) => l.kind === "track") && (
          <span>
            <i />
            Track
          </span>
        )}
        {geometry.lines.some((l) => l.kind === "embedded") && (
          <span>
            <i style={{ color: embeddedColor }} />
            Embedded path
          </span>
        )}
        {geometry.lines.some((l) => l.kind === "route") && (
          <span>
            <i className="dash" />
            Route estimate
          </span>
        )}
        {geometry.markers.length > 0 && (
          <span>
            <b>■</b> Waypoint
          </span>
        )}
        {geometry.lines.length > 0 && (
          <>
            <span>● Start</span>
            <span className="finish">● Finish</span>
          </>
        )}
      </div>
      <p className="note" id="map-help">
        Geometry only · No basemap. Drag or use arrow keys to pan. Pinch or use
        + and − to zoom. Home fits all points.
      </p>
    </div>
  );
}
