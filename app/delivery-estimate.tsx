import { deliveryOptions, type Zone } from "./delivery";
import { money } from "./catalog";
export function DeliveryEstimate({
  member,
  zones,
  price,
  pin,
  change,
}: {
  member: boolean;
  zones: Zone[];
  price: number;
  pin: string;
  change: (value: string) => void;
}) {
  const rates = deliveryOptions(pin, price, zones, member);
  return (
    <section className="rounded-xl bg-slate-50 p-4 space-y-2">
      <label className="block font-semibold">
        Delivery PIN code
        <input
          className="block w-full mt-2 rounded-lg border bg-white p-2"
          inputMode="numeric"
          placeholder="Enter six-digit PIN"
          maxLength={6}
          value={pin}
          onChange={(e) => change(e.target.value.trim())}
        />
      </label>
      <div aria-live="polite">
        {pin.length === 6 && !rates.length && (
          <p>
            {/^[1-9][0-9]{5}$/.test(pin)
              ? "Delivery unavailable for this PIN."
              : "Enter a valid six-digit PIN code."}
          </p>
        )}
        {rates.map((rate) => (
          <div key={rate.method} className="flex justify-between py-1">
            <div>
              {rate.method} · {rate.estimate}
            </div>
            <b>{rate.fee ? money(rate.fee) : "Free"}</b>
          </div>
        ))}
      </div>
      <p className="text-sm">
        Demo estimates for one item. Checkout uses your full bag after
        discounts.
      </p>
    </section>
  );
}
