export const day = 86400000;
export function dateAfter(days: number, now = Date.now()) {
  return new Date(now + days * day).toISOString().slice(0, 10);
}
export function expiration(date: string, now = Date.now()) {
  const time = Date.parse(date + "T00:00:00Z");
  if (
    !Number.isFinite(time) ||
    new Date(time).toISOString().slice(0, 10) !== date ||
    time <= now ||
    time > now + 90 * day
  )
    return null;
  return new Date(time);
}
export type PublicRide = {
  name: string;
  description: string;
  expiresAt: string;
  allowOriginal: boolean;
  review: string[];
  preview: import("./preview").Preview;
};
export const maxHeader = 8192;
