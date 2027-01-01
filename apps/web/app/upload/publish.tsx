"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { dateAfter, expiration } from "./publication";

export default function Publish({
  file,
  blocked,
  review,
  source,
  busy,
  setBusy,
}: {
  file: File;
  blocked: boolean;
  review: string[];
  source: string;
  busy: boolean;
  setBusy: (value: boolean) => void;
}) {
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState("");
  const [link, setLink] = useState("");
  const [expires, setExpires] = useState(() => dateAfter(30));
  const [original, setOriginal] = useState(false);
  const pending = useRef(false);
  const key = useRef("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/v1/sharing", { cache: "no-store", signal: controller.signal })
      .then((res) => res.json())
      .then((capability) => setEnabled(capability.enabled === true))
      .catch(() => setEnabled(false));
    return () => controller.abort();
  }, []);
  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || link) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    if (!name || !expiration(expires)) {
      setMessage(
        "Enter a ride name and select a date within the next 90 days.",
      );
      return;
    }
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      key.current ||= crypto.randomUUID();
      const header = new TextEncoder().encode(
        JSON.stringify({
          requestId: key.current,
          name,
          description: data.get("description"),
          expires,
          allowOriginal: original,
          confirm: data.has("confirm"),
          acceptLoss: data.has("loss"),
        }),
      );
      const prefix = new ArrayBuffer(4);
      new DataView(prefix).setUint32(0, header.byteLength);
      const response = await fetch("/api/v1/rides", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-RideLink-Publish": "1",
        },
        body: new Blob([prefix, header, file]),
        redirect: "error",
      });
      const result = await response.json();
      if (!response.ok || typeof result.url !== "string") {
        setMessage(result.error || "Publishing failed. Retry shortly.");
        return;
      }
      setLink(result.url);
    } catch {
      setMessage(
        "Could not confirm publication. Retry without editing to reuse this request.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setMessage("Link copied.");
    } catch {
      setMessage("Select the link and copy it manually.");
    }
  }
  if (link)
    return (
      <section className="publication">
        <h2>Ride published</h2>
        <p>
          Anyone with this link on this computer can open it until {expires} at
          00:00 UTC.
        </p>
        <label>
          Unlisted sharing link
          <input
            readOnly
            value={link}
            onFocus={(event) => event.target.select()}
          />
        </label>
        <div className="flex gap-5 items-center">
          <button className="action" onClick={copy}>
            Copy link
          </button>
          <a href={link} target="_blank" rel="noreferrer">
            Open ride ↗
          </a>
        </div>
        <p role="status">{message}</p>
        <p>
          Save this link before clearing the preview. Clearing it does not
          delete the published ride.
        </p>
      </section>
    );
  return (
    <section className="publication">
      <p className="eyebrow">Sharing review</p>
      <h2>
        {enabled && !blocked
          ? "Publish an unlisted ride"
          : "Local preview only"}
      </h2>
      <p>
        Source indicator ·{" "}
        {source === "unknown" ? "Unknown" : source + " (self-reported)"}.
        Destination support is unverified.
      </p>
      {blocked && (
        <p role="alert">
          Sharing is blocked. This file contains unsupported extensions that may
          carry navigation or private information. Try a different export and
          compare the preview.
        </p>
      )}
      {!enabled && !blocked && (
        <p>Publishing requires the dedicated localhost prototype.</p>
      )}
      {enabled && !blocked && (
        <form
          onSubmit={publish}
          onChange={() => {
            key.current = "";
            setMessage("");
          }}
        >
          <fieldset disabled={busy}>
            <div className="fields">
              <label>
                Ride name
                <input
                  required
                  maxLength={100}
                  name="name"
                  placeholder="Sunday ridge ride"
                />
              </label>
              <label>
                Expires at 00:00 UTC
                <input
                  required
                  type="date"
                  min={dateAfter(1)}
                  max={dateAfter(90)}
                  value={expires}
                  onChange={(e) => setExpires(e.target.value)}
                />
              </label>
            </div>
            <label>
              Description (optional)
              <textarea name="description" maxLength={1000} rows={3} />
            </label>
            <h3>What recipients get</h3>
            <p>
              Preview warnings describe what the viewer omits. The separate
              sharing copy replaces document, track and route names with your
              ride name. It removes author and source details, links,
              descriptions and timestamps. Supported embedded route geometry is
              retained. Waypoint and route point names, types and symbols remain
              visible.
            </p>
            {review.length > 0 && (
              <div className="warnings">
                <strong>Review before publishing</strong>
                <ul>
                  {review.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <label>
                  <input name="loss" type="checkbox" required />I reviewed these
                  fields and accept possible loss of directions, timing or stop
                  information and disclosure of retained labels.
                </label>
              </div>
            )}
            <p>
              The server retains the original privately by default. It may
              contain names, usernames, timestamps and private locations.
            </p>
            <label>
              <input
                type="checkbox"
                checked={original}
                onChange={(event) => setOriginal(event.target.checked)}
              />
              Also allow anyone with the link to download the unchanged original
              GPX.
            </label>
            <p>
              Cleaning metadata does not hide start or end locations. Links can
              be forwarded. Downloaded copies cannot be revoked. Expired data is
              retained for 30 days before cleanup.
            </p>
            <label>
              <input required type="checkbox" name="confirm" />I confirm sending
              this file to the local RideLink server and publishing the ride to
              anyone with the link.
            </label>
            <button type="submit" className="action">
              {busy ? "Validating and publishing…" : "Publish ride"}
            </button>
          </fieldset>
          {message && <p role="alert">{message}</p>}
        </form>
      )}
    </section>
  );
}
