"use client";
import { useRef, useState } from "react";
import { hasGpxExtension } from "@ridelink/gpx-core";
export default function Upload() {
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const invalid = !!name && !hasGpxExtension(name);
  return (
    <section className="picker">
      <p className="eyebrow">Upload preview</p>
      <h1>Choose a GPX file</h1>
      <p className="copy" id="hint">
        Try selecting a route from your device. Only the filename is checked.
        Nothing is uploaded, processed or shared.
      </p>
      <div className="box">
        <label className="action relative focus-within:outline-4 focus-within:outline-offset-4 focus-within:outline-orange-800">
          Choose file
          <input
            ref={input}
            type="file"
            accept=".gpx"
            aria-describedby="hint result"
            aria-invalid={invalid}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            onChange={(event) => {
              setName(event.currentTarget.files?.[0]?.name ?? "");
            }}
          />
        </label>
        <p id="result" role="status" className={invalid ? "error" : ""}>
          {invalid
            ? "Choose a file ending in .gpx."
            : name
              ? `Selected locally · ${name}`
              : "No file selected"}
        </p>
        {name && (
          <button
            onClick={() => {
              if (input.current) {
                input.current.value = "";
                input.current.focus();
              }
              setName("");
            }}
          >
            Clear selection
          </button>
        )}
      </div>
    </section>
  );
}
