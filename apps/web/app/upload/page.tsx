"use client";
import { useEffect, useRef, useState } from "react";
import Details from "./details";
import Publish from "./publish";
import type { Reply } from "./preview";
import { selectFile } from "./selection";
type Selection = { name: string; file: File; reply?: Reply };
export default function Upload() {
  const input = useRef<HTMLInputElement>(null);
  const cancel = useRef<(() => void) | undefined>(undefined);
  const [selection, setSelection] = useState<Selection>();
  const [drag, setDrag] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const preview = selection?.reply?.preview;
  const error = selection?.reply?.error;
  const busy = selection && !selection.reply;
  useEffect(() => () => cancel.current?.(), []);
  function reset() {
    cancel.current?.();
    setSelection(undefined);
    input.current?.focus();
  }
  function choose(file?: File) {
    if (!file || publishing) return;
    cancel.current?.();
    const name = file.name;
    setSelection({ name, file });
    cancel.current = selectFile(file, (reply) =>
      setSelection({ name, file, reply }),
    );
  }
  return (
    <section
      className={preview ? "preview" : "picker"}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setDrag(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        choose(e.dataTransfer.files[0]);
      }}
    >
      <div className="select-head">
        <div className="title-block">
          <p className="eyebrow">Local preview</p>
          <h1>
            {preview ? <bdi>{selection?.name}</bdi> : "Preview a GPX file"}
          </h1>
          <p className="copy" id="hint">
            Preview stays on this device. Only publishing sends the file to the
            local server.
          </p>
        </div>
        <div className={drag ? "box dragging" : "box"}>
          {!preview && (
            <p className="drop-tip">
              Drop a GPX file here or choose one from your device.
            </p>
          )}
          <label className="action relative focus-within:outline-4 focus-within:outline-offset-4 focus-within:outline-orange-800">
            {preview ? "Replace file" : "Choose file"}
            <input
              ref={input}
              type="file"
              disabled={publishing}
              accept=".gpx,application/gpx+xml"
              aria-describedby="hint result"
              aria-invalid={!!error}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              onChange={(event) => {
                choose(event.currentTarget.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
          </label>
          {selection && (
            <button className="reset" disabled={publishing} onClick={reset}>
              {busy ? "Cancel" : "Clear selection"}
            </button>
          )}
          <p
            id="result"
            role="status"
            aria-atomic="true"
            className={error ? "error" : preview ? "sr-only" : ""}
          >
            {error ??
              (busy
                ? "Reading and checking your file…"
                : preview
                  ? `Preview ready. ${preview.counts.points + preview.counts.embeddedPoints} points. ${preview.warnings.length ? "Check preview warnings." : ""}`
                  : "No file selected · Up to 4 MiB")}
          </p>
        </div>
      </div>
      {preview && <Details preview={preview} />}
      {selection?.reply?.preview && preview?.geometry && (
        <Publish
          blocked={preview.warnings.some(
            ([code]) => code === "EXTENSION_OMITTED",
          )}
          file={selection.file}
          source={selection.reply.source}
          review={selection.reply.review}
          busy={publishing}
          setBusy={setPublishing}
        />
      )}
    </section>
  );
}
