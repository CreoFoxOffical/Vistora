import { useEffect, useState } from "react";
import { orderUpdates, readUpdates } from "./orders";

export function Updates({
  count,
  orders,
}: {
  count: (n: number) => void;
  orders: () => void;
}) {
  const [items, setItems] =
    useState<Awaited<ReturnType<typeof orderUpdates>>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function load(through?: number) {
    setBusy(true);
    setError("");
    try {
      if (through) await readUpdates(through);
      const rows = await orderUpdates();
      setItems(rows);
      count(rows.filter((row) => !row.seen).length);
    } catch {
      setError("Unable to sync order updates. Try refreshing.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  return (
    <>
      <div className="flex flex-wrap gap-4">
        <button disabled={busy} onClick={() => load()}>
          Refresh updates
        </button>
        {items?.some((item) => !item.seen) && (
          <button disabled={busy} onClick={() => load(items[0].id)}>
            Mark all as read
          </button>
        )}
        <button onClick={orders}>My orders</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {items && (
        <p role="status">
          {!items.length
            ? "No updates yet."
            : items.some((r) => !r.seen)
              ? items.filter((r) => !r.seen).length + " unread"
              : "All caught up."}
        </p>
      )}
      {items?.map((item) => (
        <section
          key={item.id}
          className={
            "rounded-xl p-4 break-words " +
            (item.seen
              ? "bg-slate-50"
              : "bg-blue-50 border-l-4 border-blue-600")
          }
        >
          <div className="text-sm text-slate-600">
            Order #{item.order} ·{" "}
            {new Date(item.created).toLocaleString("en-IN", {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </div>
          <p className={item.seen ? "" : "font-semibold"}>{item.body}</p>
        </section>
      ))}
    </>
  );
}
