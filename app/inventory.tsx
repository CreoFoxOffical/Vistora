import { useEffect, useState } from "react";
import { inventory, adjustInventory } from "./orders";
import type { products as catalog } from "./catalog";

export function InventoryPanel({
  products,
  refresh,
}: {
  products: typeof catalog;
  refresh: () => Promise<void>;
}) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof inventory>>>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [onlyAlerts, setOnlyAlerts] = useState(false);
  async function reload() {
    setRows(await inventory());
  }
  useEffect(() => {
    reload().catch(() => setNotice("Inventory unavailable."));
  }, []);
  const alerts = rows?.filter((r) => r.stock <= r.threshold) ?? [];
  const empty = alerts.filter((r) => r.stock === 0).length;
  return (
    <>
      <div className="rounded-xl bg-slate-50 p-4">
        <h3>Stock alerts</h3>
        <p>
          {empty} sold out · {alerts.length - empty} low stock
        </p>
        <button
          className="text-blue-700"
          onClick={() => setOnlyAlerts(!onlyAlerts)}
        >
          {onlyAlerts ? "Show all offers" : "Show alerts only"}
        </button>
      </div>
      <button
        disabled={busy}
        onClick={() =>
          reload().catch(() => setNotice("Unable to refresh stock."))
        }
      >
        Refresh stock
      </button>
      <p role="status">{notice}</p>
      {rows && !rows.length && <p>Save an offer in Listings to track stock.</p>}
      {onlyAlerts && !alerts.length && rows && <p>No stock alerts.</p>}
      {(onlyAlerts ? alerts : (rows ?? []))
        .slice()
        .sort((a, b) => a.stock - b.stock)
        .map((row) => {
          const name = products[row.sku]?.name;
          return (
            <form
              key={[row.sku, row.stock, row.threshold].join("-")}
              className="checkout border-t pt-4"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const data = new FormData(form);
                setBusy(true);
                try {
                  const error = await adjustInventory(
                    row.sku,
                    Number(data.get("units")),
                    Number(data.get("threshold")),
                  );
                  if (error) {
                    setNotice(error);
                    return;
                  }
                  form.reset();
                  await reload();
                  await refresh();
                  setNotice(name + " inventory updated.");
                } catch {
                  setNotice(
                    "Refresh stock before retrying to avoid adding units twice.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <h3>{name}</h3>
              <b
                className={
                  row.stock <= row.threshold
                    ? "text-orange-800"
                    : "text-green-800"
                }
              >
                {row.stock === 0
                  ? "Sold out"
                  : row.stock <= row.threshold
                    ? "Low stock"
                    : "In stock"}{" "}
                · {row.stock} available
              </b>
              <div className="grid grid-cols-2 gap-3">
                <label>
                  Add units
                  <input
                    type="number"
                    min="0"
                    max="100000"
                    name="units"
                    defaultValue={0}
                    required
                  />
                </label>
                <label>
                  Alert at or below
                  <input
                    type="number"
                    min="0"
                    max="100000"
                    name="threshold"
                    defaultValue={row.threshold}
                    required
                  />
                </label>
              </div>
              <button className="primary" disabled={busy}>
                Update inventory
              </button>
            </form>
          );
        })}
    </>
  );
}
