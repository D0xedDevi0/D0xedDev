import Link from "next/link";

export default function LoopNotFound() {
  return (
    <div className="lp-card" style={{ padding: 28 }}>
      <div className="lp-kicker">404 · OFF THE LOOP</div>
      <h1 className="lp-display lp-h2" style={{ marginTop: 14 }}>
        no such identity
      </h1>
      <p className="lp-body lp-muted" style={{ marginTop: 14 }}>
        That handle, cast or loop does not exist here. Nothing is faked to fill the gap — try the directory instead.
      </p>
      <div className="lp-row-flex" style={{ marginTop: 22 }}>
        <Link className="lp-btn lp-btn-primary" href="/the-loop/~">
          back to the loop
        </Link>
        <Link className="lp-btn" href="/the-loop/~/explore">
          explore
        </Link>
      </div>
    </div>
  );
}
