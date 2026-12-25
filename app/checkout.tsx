import { useState, useEffect } from "react";
import { money, products, type Bag } from "./catalog";
import { placeOrder, historyForGuest, type Receipt } from "./orders";

export function Checkout({ bag, finish }: { bag: Bag; finish: () => void }) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [id] = useState(() => crypto.randomUUID());
  const total = products.reduce(
    (sum, p, i) => sum + p.price * (bag[i] || 0),
    0,
  );
  return (
    <form
      className="checkout"
      onSubmit={async (e) => {
        e.preventDefault();
        if (pending) return;
        setPending(true);
        try {
          const message = await placeOrder(
            id,
            bag,
            new FormData(e.currentTarget),
          );
          if (message) setError(message);
          else finish();
        } catch {
          setError("Unable to confirm. Check your orders before retrying.");
        } finally {
          setPending(false);
        }
      }}
    >
      <h3>Delivery address</h3>
      <p>
        Demo only. Use fictional details. No payment or shipment will occur.
      </p>
      {["Name", "Phone", "Street", "City", "State", "PIN"].map((field) => {
        const digits = field === "Phone" || field === "PIN";
        return (
          <label key={field}>
            {field}
            <input
              required
              name={field}
              inputMode={digits ? "numeric" : "text"}
              pattern={
                digits
                  ? field === "Phone"
                    ? "[0-9]{10}"
                    : "[0-9]{6}"
                  : ".*\\S.*"
              }
              maxLength={160}
            />
          </label>
        );
      })}
      {products.map(
        (p, i) =>
          bag[i] > 0 && (
            <div className="flex justify-between" key={i}>
              {bag[i]} × {p.name}
              <b>{money(p.price * bag[i])}</b>
            </div>
          ),
      )}
      <div>Standard delivery · Free</div>
      <h3>Total {money(total)}</h3>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={pending}>
        {pending ? "Submitting…" : "Place demo order"}
      </button>
    </form>
  );
}

export function History() {
  const [orders, setOrders] = useState<Receipt[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    historyForGuest()
      .then(setOrders)
      .catch(() => setFailed(true));
  }, []);
  if (failed) return <p role="alert">Could not load orders.</p>;
  if (!orders) return <p>Loading orders…</p>;
  if (!orders.length) return <p>No orders yet.</p>;
  return (
    <>
      {orders.map((order) => (
        <section key={order.id} className="border-t pt-4">
          <h3>Demo order #{order.id.slice(0, 8)}</h3>
          <p>{new Date(order.date).toLocaleDateString("en-IN")}</p>
          {order.items.map((item) => (
            <div key={item}>{item}</div>
          ))}
          <b>{money(order.total)}</b>
        </section>
      ))}
    </>
  );
}
