"use client";
import { useEffect, useState } from "react";
import type { PublicRide } from "../../upload/publication";
import Details from "../../upload/details";

export default function Recipient({ id }: { id: string }) {
  const [ride, setRide] = useState<PublicRide | null>();
  const [error, setError] = useState(false);
  const url = "/api/v1/rides/" + encodeURIComponent(id);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      if (!/^[a-f0-9]{48}$/.test(id)) {
        setRide(null);
        return;
      }
      try {
        const res = await fetch(url, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (res.status === 404) {
          setRide(null);
          return;
        }
        if (!res.ok) throw Error();
        const next: PublicRide = await res.json();
        function expire() {
          const left = Date.parse(next.expiresAt) - Date.now();
          if (left <= 0) setRide(null);
          else timer = setTimeout(expire, Math.min(left, 86400000));
        }
        if (!controller.signal.aborted) {
          setRide(next);
          expire();
        }
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void refresh();
    function restore(e: PageTransitionEvent) {
      if (e.persisted) location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => {
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener("pageshow", restore);
    };
  }, [id, url]);
  if (error)
    return (
      <section>
        <h1>Ride service unavailable</h1>
        <button onClick={() => location.reload()}>Try again</button>
      </section>
    );
  if (ride === undefined) return <p role="status">Opening shared ride…</p>;
  if (!ride)
    return (
      <section>
        <h1>Ride unavailable</h1>
        <p className="copy">
          This link may be incorrect, expired or deleted. Ask the publisher for
          a current link.
        </p>
      </section>
    );
  return (
    <section className="preview">
      <p className="eyebrow">Unlisted ride</p>
      <h1>{ride.name}</h1>
      {ride.description && (
        <p className="ride-description">{ride.description}</p>
      )}
      <p className="note">
        Available until {ride.expiresAt.slice(0, 10)} at 00:00 UTC
      </p>
      <div className="download-actions">
        <a download className="action" href={url + "/clean"}>
          Download sharing GPX
        </a>
        {ride.allowOriginal && (
          <a download href={url + "/original"}>
            Download original GPX
          </a>
        )}
      </div>
      <Details preview={ride.preview} />
      <section className="publication">
        <h2>About the files</h2>
        <p>
          The preview shows the published route geometry. The sharing copy
          removes author details, timestamps and descriptions. Recognized
          embedded geometry is retained. Point labels and locations may remain.
          Check your navigation app before riding.
        </p>
        {ride.review.length > 0 && (
          <>
            <p>Review these fields for possible changes or omissions.</p>
            <ul>
              {ride.review.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </>
        )}
        {ride.allowOriginal && (
          <p>The original is unmodified and may include private metadata.</p>
        )}
      </section>
    </section>
  );
}
