import { ReturnPanel } from "./returns";
import { useEffect, useState } from "react";
import { sellerOrders, advanceShipment } from "./orders";
import { deliveryStages } from "./catalog";
import { inventory, publishOffer } from "./orders";
import { products } from "./catalog";

export function Seller({ refresh }: { refresh: () => void }) {
  const [sales, setSales] = useState(false);
  const [offers, setOffers] = useState<Awaited<ReturnType<typeof inventory>>>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    inventory()
      .then(setOffers)
      .catch(() => setMessage("Seller access unavailable."));
  }, []);
  return (
    <>
      <div className="flex gap-4">
        <button aria-pressed={!sales} onClick={() => setSales(false)}>
          Listings
        </button>
        <button aria-pressed={sales} onClick={() => setSales(true)}>
          Sales orders
        </button>
      </div>
      {sales ? (
        <Fulfillment />
      ) : (
        <>
          <p>
            Choose a catalog item and set your offer. The lowest priced
            available offer appears in the store. Set stock to zero to pause
            sales.
          </p>
          <p role="status">{message}</p>
          {offers &&
            products.map((product, id) => {
              const offer = offers.find((o) => o.sku === id);
              return (
                <form
                  key={id}
                  className="checkout border-t pt-3"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBusy(true);
                    try {
                      const error = await publishOffer(
                        new FormData(e.currentTarget),
                      );
                      setMessage(error || product.name + " updated.");
                      refresh();
                    } catch {
                      setMessage(
                        "Could not save this offer. Check seller access.",
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <h3>{product.name}</h3>
                  <input type="hidden" name="sku" value={id} />
                  <div className="grid grid-cols-2 gap-3">
                    <label>
                      Price (₹)
                      <input
                        name="price"
                        required
                        type="number"
                        min="1"
                        max="10000000"
                        defaultValue={offer?.price ?? product.price}
                      />
                    </label>
                    <label>
                      Stock
                      <input
                        name="stock"
                        required
                        type="number"
                        min="0"
                        max="100000"
                        defaultValue={offer?.stock ?? 0}
                      />
                    </label>
                  </div>
                  <button className="primary" disabled={busy}>
                    Save offer
                  </button>
                </form>
              );
            })}
        </>
      )}
    </>
  );
}

function Fulfillment() {
  const [orders, setOrders] =
    useState<Awaited<ReturnType<typeof sellerOrders>>>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function reload() {
    try {
      setOrders(await sellerOrders());
    } catch {
      setMessage("Unable to load sales.");
    }
  }
  useEffect(() => {
    reload();
  }, []);
  return (
    <>
      <button disabled={busy} onClick={reload}>
        Refresh orders
      </button>
      <p role="status">{message}</p>
      {orders?.length === 0 && <p>No sales yet.</p>}
      {orders?.map((order) => (
        <section key={order.id} className="border-t pt-4 space-y-2">
          <h3>Order #{order.id.slice(0, 8)}</h3>
          <p>
            {new Date(order.date).toLocaleDateString("en-IN")} ·{" "}
            {order.stage < 0 ? "Cancelled" : deliveryStages[order.stage]}
          </p>
          {order.items.map((item, index) => (
            <div key={item}>
              {item}
              {order.lines[index].request && (
                <ReturnPanel
                  seller
                  id={order.id}
                  sku={order.lines[index].sku}
                  request={order.lines[index].request}
                  refresh={reload}
                />
              )}
            </div>
          ))}
          {order.address.length > 0 && (
            <address>{order.address.join(", ")}</address>
          )}
          {order.tracking && <p>Tracking {order.tracking}</p>}
          {order.stage >= 0 && order.stage < 3 && (
            <form
              className="checkout"
              onSubmit={async (e) => {
                e.preventDefault();
                const reference = String(
                  new FormData(e.currentTarget).get("tracking") ?? "",
                );
                setBusy(true);
                try {
                  const ok = await advanceShipment(
                    order.id,
                    order.stage,
                    reference,
                  );
                  setMessage(
                    ok
                      ? "Shipment updated."
                      : "Order changed. Review the current status.",
                  );
                  await reload();
                } catch {
                  setMessage("Update failed. Refresh orders to check status.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {order.stage === 1 && (
                <label>
                  Tracking reference
                  <input
                    name="tracking"
                    maxLength={80}
                    required
                    pattern=".*\S.*"
                  />
                </label>
              )}
              <button disabled={busy} className="primary">
                {["Mark packed", "Mark shipped", "Mark delivered"][order.stage]}
              </button>
            </form>
          )}
        </section>
      ))}
    </>
  );
}
