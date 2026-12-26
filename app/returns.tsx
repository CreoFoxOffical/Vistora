import { ReturnSteps } from "./logistics";
import { useState } from "react";
import { requestReturn, reviewReturn, type ReturnInfo } from "./orders";

export function ReturnPanel({
  id,
  sku,
  request,
  seller = false,
  store = false,
  refresh,
}: {
  id: string;
  sku: number;
  request: ReturnInfo | null;
  seller?: boolean;
  store?: boolean;
  refresh: () => Promise<void>;
}) {
  const [kind, setKind] = useState("Refund");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [show, setShow] = useState(false);
  async function submit(value: string) {
    if (busy) return;
    setBusy(true);
    try {
      const ok = seller
        ? await reviewReturn(id, sku, value, store)
        : await requestReturn(id, sku, value, kind);
      setMessage(ok ? "" : "Request changed. Review the latest status.");
      await refresh();
    } catch {
      setMessage("Unable to update the return. Reload to check its status.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="my-3 rounded-xl bg-slate-50 p-3 text-sm space-y-2">
      {message && <p role="alert">{message}</p>}
      {request ? (
        <>
          <strong>Return: {request.status}</strong>
          <p className="break-words">{request.reason}</p>
          <ReturnSteps
            id={id}
            sku={sku}
            seller={seller}
            store={store}
            request={request}
            refresh={refresh}
          />
          {seller && request.status === "Requested" && (
            <div className="flex gap-5">
              <button disabled={busy} onClick={() => submit("Approved")}>
                Approve return
              </button>
              <button disabled={busy} onClick={() => submit("Declined")}>
                Decline return
              </button>
            </div>
          )}
          {!seller && request.status === "Approved" && (
            <a
              className="block text-blue-700 underline"
              href={"/return-slip/" + id + "/" + sku}
              target="_blank"
              rel="noopener noreferrer"
            >
              View return slip
            </a>
          )}
          {seller &&
            request.status === "Approved" &&
            request.case.progress === "Collected" && (
              <button disabled={busy} onClick={() => submit("Received")}>
                Confirm receipt and restock
              </button>
            )}
          {request.status === "Received" && (
            <p>Demo return complete. No payment was collected.</p>
          )}
        </>
      ) : show ? (
        <form
          className="checkout"
          onSubmit={(e) => {
            e.preventDefault();
            submit(String(new FormData(e.currentTarget).get("reason")));
          }}
        >
          <label>
            Preferred resolution
            <select
              className="border block w-full p-2"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              <option>Refund</option>
              <option>Replacement</option>
              <option>Exchange</option>
            </select>
          </label>
          <label>
            Reason for return
            <textarea
              className="block w-full border p-2 rounded"
              name="reason"
              required
              maxLength={300}
            />
          </label>
          <p>Return all units of this product.</p>
          <button className="primary" disabled={busy}>
            Submit return
          </button>
          <button type="button" disabled={busy} onClick={() => setShow(false)}>
            Keep item
          </button>
        </form>
      ) : (
        <button onClick={() => setShow(true)}>Request return</button>
      )}
    </div>
  );
}
