# ADR 003 — Local GPX preview without tile requests

Phase 03 local proof of concept. Public ingestion, provider selection and native wrappers remain undecided.

## Processing boundary

The picker and drop area on /upload select one file at a time. The .gpx suffix is a selection hint. Check File.size against gpx-core's 4 MiB cap before starting a dedicated Web Worker. The worker reads the File, calls parseGpx and analyzeGpx, groups warning codes and projects the display points. All [existing validation limits](../architecture/GPX_PROCESSING.md) still apply. A metadata-rich file below 4 MiB can still exceed the element or warning cap.

The main thread receives counts, distances, elevation extrema, grouped warnings and projected points. No raw GPX, metadata strings or extension payloads are returned by the worker. The filename is displayed as text. Clear the native input value immediately to allow reselection. Replacement, reset, timeout and unmount terminate the worker. A per-job active flag ignores queued replies. Worker startup or read failure produces a visible error. No synchronous parsing fallback. The 15-second watchdog is a local UI safeguard subject to browser timer throttling, not an approved ingestion budget.

Only in-memory component state is used. No route requests, persistent browser storage, analytics, remote styles, geolocation, tile fetches or API changes. The browser still requests the application and worker scripts. Coordinates remain sensitive even after projection. Reset releases application references but does not guarantee immediate memory erasure or control OS file history, browser extensions or browser back/forward caches. A worker does not enforce a hard memory ceiling. The [Phase 02 security findings](../research/GPX_HARDENING.md) and archived XML dependency remain relevant.

## Renderer and tile strategy

**Use Canvas 2D without a basemap for this phase.** It works without billing, credentials, a WebGL context or geographic requests. The muted grid is decorative and does not indicate roads or distances. Pan by dragging, zoom by wheel or pinch and use Fit to restore the extent. Focus the canvas for arrows, +, − and Home. Native controls and textual statistics supplement the canvas. No app support or navigation fidelity is implied.

- [Leaflet](https://leafletjs.com/) is the preferred candidate if conventional raster maps are later approved. [BSD-2-Clause](https://github.com/Leaflet/Leaflet), mobile-oriented touch, keyboard and zoom controls, polylines, Canvas/SVG and GeoJSON support. Disable [polyline simplification](https://leafletjs.com/reference.html#polyline-smoothfactor) and review clipping and dateline behavior. Its standard Web Mercator view also needs a policy for polar points.
- [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) is a stronger candidate for styled vector maps, with keyboard and gesture interaction. Review its [BSD license and included notices](https://github.com/maplibre/maplibre-gl-js/blob/main/LICENSE.txt). GPU requirements, style resources and workers add mobile overhead. Verify [GeoJSON source tolerance](https://maplibre.org/maplibre-style-spec/sources/#geojson-tolerance), precision and tiling before adopting it.
- Both can consume locally prepared geometry. Neither requires submitting a GPX file to a provider. For a future GeoJSON renderer use [longitude, latitude] with distinct features or multipart lines per source segment. Neither library's license includes commercial rights to a third-party tile service. No comparative browser throughput benchmark was run.

Tile coordinates and zoom can reveal route areas to a provider together with IP and timing. Keep the geometry-only view as the default fallback even if tiles are approved later. Do not silently use the [OSM community tile servers](https://operations.osmfoundation.org/policies/tiles/) as a free commercial backend. Attribution, caching and access policies apply. [MapTiler pricing](https://www.maptiler.com/cloud/pricing/) distinguishes free evaluation from commercial plans. Confirm current quotas, overages, licensing, attribution, logging and owner approval before activation. Current external service cost is zero.

## Geometry and device limitations

The worker uses a north-up equirectangular projection with a shared cosine correction at the latitude midpoint. For each independent path, position its first point relative to the western bound and unwrap subsequent longitudes by the shortest step. Fit all projected samples. Never connect separate paths, remove duplicate samples, snap or recalculate. Empty segments remain in counts. A singleton or closed loop has concentric start and finish dots. Track paths are solid and routing hints form dashed straight segments. Bounds and shapes can be distorted near poles or across very large or multi-wrap journeys. Coincident markers can overlap. Statistics use the original spherical calculations, independent of display projection.

Use 1,609.344 metres per mile and 0.3048 metres per foot. Round only for display. Elevation uses available samples of all kinds. No riding time is inferred.

Requires File.arrayBuffer, workers, structured cloning, Canvas 2D, Pointer Events and ResizeObserver. Main-thread canvas redraws retain every point and can slow down on dense files. The Node-backed integration suite exercises the worker handler and drawing commands. Browser engines, device memory, touch interactions and file pickers require actual browser testing. Future Capacitor WebViews must allow same-origin worker scripts and local file access. Recheck the worker URL, CSP, touch gestures and file selection on physical iOS and Android devices before relying on wrapper compatibility.
