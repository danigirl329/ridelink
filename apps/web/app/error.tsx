"use client";
export default function PageError({ reset }: { reset: () => void }) {
  return (
    <section>
      <h1>Page unavailable</h1>
      <button onClick={reset}>Try again</button>
    </section>
  );
}
