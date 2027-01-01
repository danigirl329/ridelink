import {
  parseGpx,
  identifySource,
  reviewMetadata,
  sharingCopy,
} from "@ridelink/gpx-core";
import { projectDocument } from "../app/upload/preview.ts";

export function processRoute(bytes: Uint8Array, name: string) {
  const result = parseGpx(bytes);
  if (!result.ok) return { error: result.error.message };
  const doc = result.document;
  if (doc.extensions.length)
    return {
      error:
        "Review this file locally. Sharing is blocked because unsupported extensions could contain route details or private information.",
    };
  const preview = projectDocument(result);
  if (!preview.geometry)
    return { error: "Choose a GPX file containing points." };
  const copy = sharingCopy(doc, name);
  if (!copy)
    return {
      error:
        "A validated sharing copy cannot be made within GPX 1.1 or local limits. Nothing was published. Review your export.",
    };
  return {
    copy,
    preview,
    creator: doc.creator ?? null,
    sourceApp: identifySource(doc.creator),
    validation: {
      review: reviewMetadata(doc, result.warnings),
      warnings: preview.warnings,
    },
  };
}
export type Processed = ReturnType<typeof processRoute>;
