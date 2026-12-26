import { useState } from "react";
import { deliveryOptions, type Zone } from "./delivery";
import { money, type Bag, products as catalog } from "./catalog";

type Product = (typeof catalog)[number] & { stock: number };
export function Comparison({
  member,
  zones,
  ids,
  products,
  imageFor,
  remove,
  add,
  bag,
  ready,
}: {
  member: boolean;
  zones: Zone[];
  ids: number[];
  products: Product[];
  imageFor: (id: number) => string;
  remove: (id: number) => void;
  add: (id: number) => void;
  bag: Bag;
  ready: boolean;
}) {
  const [pin, setPin] = useState("");
  function row(
    label: string,
    render: (p: Product, id: number) => React.ReactNode,
  ) {
    return (
      <tr>
        {ids.map((id) => (
          <td key={id}>
            <small>{label}</small>
            {render(products[id], id)}
          </td>
        ))}
      </tr>
    );
  }
  return (
    <>
      <label>
        Delivery PIN
        <input
          className="block border rounded-lg p-2"
          inputMode="numeric"
          maxLength={6}
          value={pin}
          onChange={(e) => setPin(e.target.value)}
        />
      </label>
      {pin && !deliveryOptions(pin, 0, zones).length && (
        <p>Enter a valid six-digit PIN.</p>
      )}
      <div className="overflow-x-auto">
        <table className="compare-grid">
          <thead>
            <tr>
              {ids.map((id) => (
                <th key={id}>
                  <img src={imageFor(id)} alt="" />
                  {products[id].name}
                  <button
                    aria-label={"Remove " + products[id].name}
                    onClick={() => remove(id)}
                  >
                    Remove
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {row("Price", (p) => (
              <b>{money(p.price)}</b>
            ))}
            {row("Rating", (p) =>
              p.reviews
                ? p.rating + " / 5 (" + p.reviews + ")"
                : "No reviews yet",
            )}
            {row("Availability", (p) =>
              p.stock ? p.stock + " available" : "Sold out",
            )}
            {row("Delivery", (p) => {
              const rates = deliveryOptions(pin, p.price, zones, member);
              if (!p.stock) return "Unavailable";
              if (!rates.length) return "Enter PIN";
              return rates.map((rate) => (
                <p key={rate.method}>
                  {rate.method} · {rate.estimate} ·{" "}
                  {rate.fee ? money(rate.fee) : "Free"}
                </p>
              ));
            })}
            {row("Description", (p) => p.description)}
            {row("", (p, id) => (
              <button
                className="primary"
                disabled={
                  !ready || !p.stock || bag[id] >= Math.min(99, p.stock)
                }
                onClick={() => add(id)}
              >
                Add to bag
              </button>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Delivery estimates are for one item before coupons. Checkout uses your
        full bag.
      </p>
    </>
  );
}
