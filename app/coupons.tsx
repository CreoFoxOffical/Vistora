import { useEffect, useState } from "react";
import {
  addCoupon,
  disableCoupon,
  sellerCoupons,
  inventory,
  bestBagCoupon,
  applyCoupon,
} from "./orders";
import { money, type Bag, products as seeds } from "./catalog";

export function Coupons({ products }: { products: typeof seeds }) {
  const [offers, setOffers] = useState<Awaited<ReturnType<typeof inventory>>>(
    [],
  );
  const [codes, setCodes] = useState<Awaited<ReturnType<typeof sellerCoupons>>>(
    [],
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    inventory()
      .then(setOffers)
      .catch(() => setMessage("Offers unavailable."));
    sellerCoupons()
      .then(setCodes)
      .catch(() => setMessage("Coupons unavailable."));
  }, []);
  async function run(action: () => Promise<string>) {
    setBusy(true);
    try {
      setMessage(await action());
      setCodes(await sellerCoupons());
    } catch {
      setMessage("Unable to update coupons. Reload the list.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p>
        Each code discounts one product when your offer wins. Savings round down
        to whole rupees per unit. Codes expire at the end of the selected day in
        UTC.
      </p>
      <form
        className="checkout"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          run(async () => {
            const error = await addCoupon(new FormData(form));
            if (!error) form.reset();
            return error || "Coupon created.";
          });
        }}
      >
        <label>
          Eligible product
          <select
            className="block w-full border rounded p-2"
            name="sku"
            required
          >
            {offers.map((item) => (
              <option key={item.sku} value={item.sku}>
                {products[item.sku]?.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Coupon code
          <input
            name="code"
            required
            pattern="[a-zA-Z0-9\-]{4,24}"
            placeholder="4–24 letters, numbers or hyphens"
          />
        </label>
        <label>
          Discount percent
          <input name="percent" type="number" required min="1" max="90" />
        </label>
        <label>
          Expiry date
          <input
            type="date"
            name="expires"
            min={new Date().toISOString().slice(0, 10)}
            required
          />
        </label>
        <button disabled={busy || !offers.length} className="primary">
          Create coupon
        </button>
      </form>
      <p role="status">{message}</p>
      {codes.map((c) => (
        <section key={c.code} className="border-t py-3">
          <b>
            {c.code} · {c.percent}% off
          </b>
          <p>
            {products[c.sku]?.name} · Through {c.expires}
          </p>
          {!c.enabled ? (
            <p>Disabled</p>
          ) : c.expires < new Date().toISOString().slice(0, 10) ? (
            <p>Expired</p>
          ) : (
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await disableCoupon(c.code);
                  return "Coupon disabled.";
                })
              }
            >
              Disable code
            </button>
          )}
        </section>
      ))}
    </>
  );
}

export function CouponBox({
  initialDeal,
  bag,
  pending,
  setSaving,
}: {
  bag: Bag;
  pending: boolean;
  initialDeal: Deal | null;
  setSaving: (n: number) => void;
}) {
  const [code, setCode] = useState("");
  const [deal, setDeal] =
    useState<Awaited<ReturnType<typeof applyCoupon>>>(initialDeal);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <fieldset className="border-y py-3" disabled={pending || busy}>
      {deal ? (
        <>
          <input type="hidden" name="coupon" value={deal.code} />
          <input type="hidden" name="discount" value={deal.discount} />
          <input type="hidden" name="discountSku" value={deal.sku} />
          <b>
            {deal.code} saved {money(deal.discount)}
          </b>
          <button
            type="button"
            onClick={() => {
              setDeal(null);
              setSaving(0);
              setCode("");
            }}
          >
            Remove coupon
          </button>
        </>
      ) : (
        <div className="flex gap-3 items-end">
          <label>
            Coupon code
            <input
              value={code}
              maxLength={24}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <button
            type="button"
            disabled={!code.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                const result = await applyCoupon(code, bag);
                setDeal(result);
                setSaving(result?.discount ?? 0);
                setMessage(
                  result ? "" : "Code expired or ineligible for this bag.",
                );
              } catch {
                setMessage("Could not check this code. Try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            Apply code
          </button>
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </fieldset>
  );
}

export type Deal = NonNullable<Awaited<ReturnType<typeof applyCoupon>>>;
export function BagCoupon({
  bag,
  choose,
}: {
  bag: Bag;
  choose: (deal: Deal) => void;
}) {
  const [deal, setDeal] = useState<Deal | null>(null);
  useEffect(() => {
    let current = true;
    bestBagCoupon(bag)
      .then((value) => {
        if (current) setDeal(value);
      })
      .catch(() => setDeal(null));
    return () => {
      current = false;
    };
  }, [bag]);
  if (!deal) return null;
  return (
    <section className="p-4 space-y-2 rounded-xl bg-green-50 text-green-900">
      <b>Best available coupon</b>
      <p>Save {money(deal.discount)} on items before delivery fees.</p>
      <button className="font-semibold underline" onClick={() => choose(deal)}>
        Checkout with {deal.code}
      </button>
    </section>
  );
}
