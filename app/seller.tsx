import { useEffect, useState } from "react";
import { inventory, publishOffer } from "./orders";
import { products } from "./catalog";

export function Seller({ refresh }: { refresh: () => void }) {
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
      <p>
        Choose a catalog item and set your offer. The lowest priced available
        offer appears in the store. Set stock to zero to pause sales.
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
                  setMessage("Could not save this offer. Check seller access.");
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
  );
}
