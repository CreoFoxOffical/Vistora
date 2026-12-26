import { useState } from "react";
import {
  bookPickup,
  changePickup,
  shipmentUpdate,
  processReturn,
  scheduleReturn,
  raiseDispute,
  type ReturnInfo,
} from "./orders";

type Refresh = () => Promise<void>;
function Slot() {
  return (
    <label>
      Pickup window (IST)
      <select className="block w-full border p-2" name="slot" required>
        {Array.from({ length: 7 }, (_, i) =>
          new Date(Date.now() + 19800000 + 86400000 * (i + 1))
            .toISOString()
            .slice(0, 10),
        ).flatMap((date) =>
          ["09-13", "14-18"].map((time) => (
            <option key={date + time} value={date + " " + time}>
              {date} · {time === "09-13" ? "9 am to 1 pm" : "2 pm to 6 pm"}
            </option>
          )),
        )}
      </select>
    </label>
  );
}
function Task({
  label,
  run,
  refresh,
  children,
}: {
  label: string;
  run: (data: FormData) => Promise<boolean>;
  refresh: Refresh;
  children?: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="checkout"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        try {
          const ok = await run(new FormData(e.currentTarget));
          setError(ok ? "" : "Check details and refresh the current status.");
          await refresh();
        } catch {
          setError("Check inventory and order status before retrying.");
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="text-blue-700">
        {label}
      </button>
    </form>
  );
}

export function Dispatch({
  id,
  stage,
  booking,
  courierEnabled,
  refresh,
}: {
  id: string;
  stage: number;
  courierEnabled: boolean;
  booking: {
    pickup: { accepted: boolean; waybill: string } | null;
    carrier: string;
    reference: string;
    slot: string;
    step: string;
    weight: number;
  } | null;
  refresh: Refresh;
}) {
  if (stage === 1 && !booking)
    return (
      <details className="rounded-lg border p-3">
        <summary className="cursor-pointer">{courierEnabled ? "Schedule courier pickup" : "Schedule demo pickup"}</summary>
        <Task
          label={courierEnabled ? "Request pickup" : "Book demo pickup"}
          run={(form) =>
            bookPickup(id, String(form.get("slot")), Number(form.get("weight")), courierEnabled)
          }
          refresh={refresh}
        >
          <p>{courierEnabled
            ? "The courier must confirm this request before you can mark it shipped."
            : "Simulated courier. No package will be collected."}</p>
          <Slot />
          <label>
            Package weight in grams
            <input type="number" name="weight" min="10" max="30000" required />
          </label>
        </Task>
      </details>
    );
  if (!booking || stage < 0 || stage > 2) return null;
  const next =
    booking.step === "Delivery failed"
      ? "Retry scheduled"
      : booking.step === "Out for delivery"
        ? "Delivery failed"
        : "Out for delivery";
  return (
    <div className="p-3 bg-blue-50 rounded-lg space-y-2">
      {booking.weight > 0 && (
        <p>
          {booking.pickup ? "Pickup" : "Demo pickup"} {booking.slot} IST · {booking.weight} g ·{" "}
          {booking.reference}
        </p>
      )}
      <b>Courier status: {booking.pickup && !booking.pickup.accepted ? "Awaiting confirmation" : booking.step}</b>
      {booking.pickup?.accepted && (
        <p className="break-all">{booking.carrier} · Waybill {booking.pickup.waybill}</p>
      )}
      {stage === 1 && booking.weight > 0 && (
        <details className="rounded-lg border bg-white p-3">
          <summary className="cursor-pointer">Manage pickup</summary>
          <Task
            label="Reschedule pickup"
            run={(form) =>
              changePickup(id, booking.reference, String(form.get("slot")))
            }
            refresh={refresh}
          >
            <Slot />
          </Task>
          <Task
            label="Cancel pickup"
            run={() => changePickup(id, booking.reference, null)}
            refresh={refresh}
          >
            <p>Cancellation retires this tracking reference. The order stays packed.</p>
          </Task>
        </details>
      )}
      {stage === 2 && (
        <Task
          label={
            next === "Delivery failed"
              ? "Record failed attempt"
              : next === "Retry scheduled"
                ? "Schedule redelivery"
                : "Mark out for delivery"
          }
          run={() => shipmentUpdate(id, next)}
          refresh={refresh}
        />
      )}
    </div>
  );
}

export function ReturnSteps({
  id,
  sku,
  request,
  seller,
  store = false,
  refresh,
}: {
  id: string;
  sku: number;
  request: ReturnInfo;
  seller: boolean;
  store?: boolean;
  refresh: Refresh;
}) {
  const info = request.case;
  const action: Record<string, string> = {
    "Pickup scheduled": "Collected",
    "Replacement pending": "Replacement sent",
    "Replacement sent": "Replacement delivered",
  };
  const next = action[info.progress];
  return (
    <>
      <p>
        {info.kind} · {info.progress || request.status}
      </p>
      {info.slot && (
        <p>
          Demo pickup {info.slot} IST · {info.reference}
        </p>
      )}
      {!seller &&
        request.status === "Approved" &&
        info.progress !== "Collected" && (
          <Task
            label={info.slot ? "Change pickup" : "Schedule return pickup"}
            run={(form) => scheduleReturn(id, sku, String(form.get("slot")))}
            refresh={refresh}
          >
            <p>Demo pickup at your original delivery address.</p>
            <Slot />
          </Task>
        )}
      {seller && next && (
        <Task
          label={"Confirm: " + next}
          run={() => processReturn(id, sku, next, store)}
          refresh={refresh}
        />
      )}
      {info.dispute ? (
        <p>
          Dispute: {info.dispute} {info.note}
        </p>
      ) : (
        !seller &&
        request.status !== "Received" && (
          <details>
            <summary>Escalate to marketplace</summary>
            <Task
              label="Submit dispute"
              refresh={refresh}
              run={(form) => raiseDispute(id, sku, String(form.get("issue")))}
            >
              <label>
                Describe the issue
                <textarea
                  className="block w-full border p-2"
                  name="issue"
                  required
                  minLength={5}
                  maxLength={500}
                />
              </label>
            </Task>
          </details>
        )
      )}
    </>
  );
}
