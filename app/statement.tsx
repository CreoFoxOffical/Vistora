import { useState, useEffect } from "react";
import { sellerStatement } from "./orders";
import { money } from "./catalog";
export function Statement() {
  const [info, setInfo] =
    useState<Awaited<ReturnType<typeof sellerStatement>>>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    sellerStatement()
      .then(setInfo)
      .catch(() => setFailed(true));
  }, []);
  if (failed) return <p role="alert">Could not load the statement.</p>;
  if (!info) return <p>Loading statement...</p>;
  return (
    <section className="space-y-4">
      <h3>Demo settlement statement</h3>
      <p>Estimated amounts only. No transfers are initiated.</p>
      <dl className="space-y-3">
        <div className="p-4 rounded-lg bg-blue-50">
          <dt>Eligible after returns</dt>
          <dd className="text-2xl font-bold">{money(info.available)}</dd>
        </div>
        <div>
          <dt>Awaiting delivery or return clearance</dt>
          <dd>{money(info.pending)}</dd>
        </div>
        <div>
          <dt>Estimated marketplace fees</dt>
          <dd>{money(info.fee)}</dd>
        </div>
      </dl>
      <p>
        Amounts exclude shipping, cancellations and received returns. Fees use
        the rate recorded at checkout. Older orders without a rate use zero.
      </p>
      {!!info.missing && (
        <p>{info.missing} items excluded due to missing prices.</p>
      )}
    </section>
  );
}
