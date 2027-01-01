import Link from "next/link";
import Terrain from "./terrain";
export default function Home() {
  return (
    <div className="hero">
      <section>
        <p className="eyebrow">The RideLink vision</p>
        <h1>
          One route.
          <br />
          Any rider.
          <br />
          <em>Any navigation app.</em>
        </h1>
        <p className="copy">
          Planning a group ride? We’re building a way to share one GPX link and
          let each rider choose how to open the route.
        </p>
        <Link className="action" href="/upload">
          Preview a GPX file <span aria-hidden="true">→</span>
        </Link>
        <p className="note">
          Sharing is limited to the local prototype. App support is unverified.
        </p>
      </section>
      <Terrain />
    </div>
  );
}
