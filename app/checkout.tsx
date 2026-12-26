import { ShipmentHistory } from "./shipment-history";
import { OrderSupport } from "./support";
import { customerProfile } from "./orders";
import { deliveryOptions, type Zone } from "./delivery";
import { BuyAgain, type ReorderProps } from "./buy-again";
import { ReviewForm } from "./reviews";
import { deliveryStages } from "./catalog";
import { ReturnPanel } from "./returns";
import { useState, useEffect } from "react";
import { money, products as initialProducts, type Bag } from "./catalog";
import { cancelOrder } from "./orders";
import {
  selectDefaultAddress,
  addressBook,
  removeAddress,
  type Address,
} from "./orders";
import { CouponBox, type Deal } from "./coupons";
import { placeOrder, historyForGuest, type Receipt } from "./orders";

export function Checkout({
  member,
  zones,
  initialPin,
  initialDeal,
  products,
  bag,
  finish,
  customer,
}: {
  member: boolean;
  zones: Zone[];
  initialPin: string;
  initialDeal: Deal | null;
  products: typeof initialProducts;
  customer: string;
  bag: Bag;
  finish: () => void;
}) {
  const [gift, setGift] = useState(false);
  const [pin, setPin] = useState(initialPin);
  const [method, setMethod] = useState("Standard");
  const [saving, setSaving] = useState(initialDeal?.discount ?? 0);
  const [profile, setProfile] = useState({ name: "", phone: "" });
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressBusy, setAddressBusy] = useState(false);
  const [selected, setSelected] = useState("");
  useEffect(() => {
    if (!customer) return;
    let current = true;
    customerProfile()
      .then((data) => {
        if (current) setProfile(data);
      })
      .catch(() => setError("Enter your contact details manually."));
    addressBook()
      .then((data) => {
        if (!current) return;
        setAddresses(data);
        const preferred = data.find((item) => item.preferred);
        if (preferred) {
          setSelected(preferred.id);
          setPin(preferred.fields[5]);
        }
      })
      .catch(() => setError("Enter your address manually."));
    return () => {
      current = false;
    };
  }, [customer]);
  const address = addresses.find((item) => item.id === selected);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [id] = useState(() => crypto.randomUUID());
  const total = products.reduce(
    (sum, p, i) => sum + p.price * (bag[i] || 0),
    0,
  );
  const options = deliveryOptions(pin, total - saving, zones, member);
  const selectedRate =
    options.find((rate) => rate.method === method) ?? options[0];
  return (
    <form
      className="checkout"
      onSubmit={async (e) => {
        e.preventDefault();
        if (pending) return;
        setPending(true);
        try {
          const details = new FormData(e.currentTarget);
          products.forEach((p, id) =>
            details.set("price" + id, String(p.price)),
          );
          const message = await placeOrder(id, bag, details);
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
      {addresses.length > 0 && (
        <>
          <label>
            Saved addresses
            <select
              className="block w-full p-2 border rounded"
              disabled={addressBusy || pending}
              value={selected}
              onChange={(e) => {
                setSelected(e.target.value);
                setPin(
                  addresses.find((a) => a.id === e.target.value)?.fields[5] ??
                    "",
                );
                setMethod("Standard");
              }}
            >
              <option value="">Enter another address</option>
              {addresses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.preferred ? "Default: " : ""}
                  {item.fields[0]} � {item.fields[2]}, {item.fields[3]}
                </option>
              ))}
            </select>
          </label>
          {address && (
            <div className="flex flex-wrap gap-4">
              {address.preferred ? (
                <b>Default address</b>
              ) : (
                <button
                  type="button"
                  disabled={addressBusy || pending}
                  onClick={async () => {
                    setAddressBusy(true);
                    try {
                      await selectDefaultAddress(selected);
                      setAddresses(await addressBook());
                      setError("");
                    } catch {
                      setError(
                        "Could not save the default address. Please retry.",
                      );
                    } finally {
                      setAddressBusy(false);
                    }
                  }}
                >
                  Set as default
                </button>
              )}
              <button
                type="button"
                disabled={addressBusy || pending}
                onClick={async () => {
                  setAddressBusy(true);
                  try {
                    await removeAddress(selected);
                    setAddresses(await addressBook());
                    setSelected("");
                    setPin("");
                    setMethod("Standard");
                    setError("");
                  } catch {
                    setError(
                      "Could not confirm removal. Reopen checkout to check.",
                    );
                  } finally {
                    setAddressBusy(false);
                  }
                }}
              >
                Remove saved address
              </button>
            </div>
          )}
        </>
      )}
      {["Name", "Phone", "Street", "City", "State", "PIN"].map(
        (field, index) => {
          const digits = field === "Phone" || field === "PIN";
          return (
            <label key={field + selected}>
              {field}
              <input
                required
                name={field}
                {...(field === "PIN"
                  ? {
                      value: pin,
                      onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                        setPin(e.target.value);
                        setMethod("Standard");
                      },
                    }
                  : {
                      defaultValue:
                        address?.fields[index] ??
                        (field === "Name"
                          ? profile.name
                          : field === "Phone"
                            ? profile.phone
                            : ""),
                    })}
                inputMode={digits ? "numeric" : "text"}
                pattern={
                  digits
                    ? field === "Phone"
                      ? "[0-9]{10}"
                      : "[0-9]{6}"
                    : ".*\\S.*"
                }
                maxLength={field === "PIN" ? 6 : 160}
              />
            </label>
          );
        },
      )}
      {customer && (
        <label className="flex items-center gap-2">
          <input
            style={{ width: "auto" }}
            type="checkbox"
            name="remember"
            value="yes"
          />
          Save this address to my account
        </label>
      )}
      {products.map(
        (p, i) =>
          bag[i] > 0 && (
            <div className="flex justify-between" key={i}>
              {bag[i]} × {p.name}
              <b>{money(p.price * bag[i])}</b>
            </div>
          ),
      )}
      <CouponBox
        initialDeal={initialDeal}
        bag={bag}
        setSaving={setSaving}
        pending={pending}
      />
      <fieldset className="space-y-3 border-b pb-4">
        <legend className="font-semibold mb-2">Delivery options</legend>
        {!options.length && (
          <p role="status">
            {/^[1-9][0-9]{5}$/.test(pin)
              ? "Delivery is unavailable for this PIN. Choose a different address."
              : "Enter a six-digit PIN starting with 1 to 9."}
          </p>
        )}
        {options.map((rate) => (
          <label key={rate.method} className="flex items-center gap-3">
            <input
              style={{ width: "auto" }}
              type="radio"
              name="delivery"
              value={rate.method}
              checked={selectedRate?.method === rate.method}
              onChange={() => setMethod(rate.method)}
            />
            <div className="flex-1">
              {rate.method}
              <p>{rate.estimate}</p>
            </div>
            <b>{rate.fee ? money(rate.fee) : "Free"}</b>
          </label>
        ))}
        <input
          type="hidden"
          name="deliveryFee"
          value={selectedRate?.fee ?? ""}
        />
        <p>
          Free standard delivery on orders of {money(999)} or more after
          discounts.
        </p>
      </fieldset>
      <fieldset className="space-y-3 border-b pb-4">
        <label className="flex items-center gap-2">
          <input style={{ width: "auto" }} type="checkbox" name="gift"
            value="yes" checked={gift} onChange={(e) => setGift(e.target.checked)} />
          Send as a gift
        </label>
        {gift && (
          <>
            <label className="block">
              Gift message
              <textarea rows={3} name="giftNote" maxLength={240} className="mt-1 w-full rounded-lg border p-2" />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" style={{ width: "auto" }} name="giftWrap"/>
              Request gift wrapping at no extra cost
            </label>
            <p className="text-sm">Each seller sees the message and packing request. Wrapping depends on availability.</p>
          </>
        )}
      </fieldset>
      <div className="flex justify-between">
        Delivery <b>{selectedRate ? money(selectedRate.fee) : "Enter PIN"}</b>
      </div>
      <h3>Total {money(total - saving + (selectedRate?.fee ?? 0))}</h3>
      {error && <p role="alert">{error}</p>}
      <button
        className="primary"
        disabled={pending || addressBusy || !selectedRate}
      >
        {pending ? "Submitting…" : "Place demo order"}
      </button>
    </form>
  );
}

export function History({
  refresh,
  ...props
}: ReorderProps & { refresh: () => Promise<void> }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All orders");
  function resetConfirmation() {
    setConfirmId("");
    setMessage("");
  }
  const [confirmId, setConfirmId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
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
  const term = query.trim().toLowerCase().replace(/^#/, "");
  const visible = orders.filter((order) => {
    const matches =
      order.id.toLowerCase().startsWith(term) ||
      order.items.some((item) => item.toLowerCase().includes(term)) ||
      order.shipments?.some((line) =>
        line.tracking.toLowerCase().includes(term),
      );
    if (!matches) return false;
    if (status === "All orders") return true;
    if (order.cancelledAt) return status === "Cancelled";
    if (status === "Returns")
      return order.shipments?.some((line) => line.request);
    if (!order.shipments?.length) return status === deliveryStages[0];
    return order.shipments.some(
      (line) => deliveryStages[line.stage] === status,
    );
  });
  return (
    <>
      {message && <p role="status">{message}</p>}
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setMessage("");
          try {
            setOrders(await historyForGuest());
          } catch {
            setMessage("Could not refresh delivery updates. Try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        Refresh tracking
      </button>
      <div className="space-y-3">
        <label>
          Search orders
          <input
            className="block w-full rounded-lg border p-2"
            type="search"
            placeholder="Product, order number or tracking reference"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              resetConfirmation();
            }}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Order status"
            className="border rounded-lg p-2"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              resetConfirmation();
            }}
          >
            {["All orders", ...deliveryStages, "Cancelled", "Returns"].map(
              (label) => (
                <option key={label}>{label}</option>
              ),
            )}
          </select>
          {(query || status !== "All orders") && (
            <button
              onClick={() => {
                setQuery("");
                setStatus("All orders");
                resetConfirmation();
              }}
            >
              Clear order filters
            </button>
          )}
        </div>
        <p aria-live="polite">
          {visible.length
            ? visible.length + (visible.length === 1 ? " order" : " orders")
            : "No matching orders."}
        </p>
      </div>
      {visible.map((order) => (
        <section key={order.id} className="border-t pt-4">
          <h3>Demo order #{order.id.slice(0, 8)}</h3>
          <p>{new Date(order.date).toLocaleDateString("en-IN")}</p>
          {order.items.map((item) => (
            <div key={item}>{item}</div>
          ))}
          {order.discount && (
            <p>
              Coupon {order.coupon} saved {money(order.discount)}
            </p>
          )}
          {order.delivery && (
            <p>
              {order.delivery.method} delivery � {money(order.delivery.fee)} �
              Estimated {order.delivery.estimate} from order date
            </p>
          )}
          {order.gift && (
            <section className="rounded-lg bg-amber-50 p-3">
              <b>Gift order{order.gift.wrap && " · Wrapping requested"}</b>
              <p className="whitespace-pre-line break-words">{order.gift.note}</p>
            </section>
          )}
          <b>{money(order.total)}</b>
          <OrderSupport id={order.id} />
          <a
            className="block mt-2 text-blue-700"
            href={"/receipt/" + order.id}
            target="_blank"
            rel="noopener noreferrer"
          >
            View receipt
          </a>
          {order.lines && <BuyAgain {...props} id={order.id} />}
          {order.cancelledAt ? (
            <p>
              Cancelled on{" "}
              {new Date(order.cancelledAt).toLocaleDateString("en-IN")}
            </p>
          ) : (
            <>
              {order.shipments?.length ? (
                order.shipments.map((line) => (
                  <div key={line.sku} className="my-3">
                    <p>
                      {line.name} - {deliveryStages[line.stage]}{" "}
                      {line.tracking && " - Tracking " + line.tracking}
                    </p>
                    <details className="my-3 rounded-xl border border-slate-200 p-3">
                      <summary className="cursor-pointer font-semibold">
                        Track delivery
                      </summary>
                      {line.logistics ? (
                        <div className="my-3 rounded-xl bg-slate-50 p-3">
                          <b>
                            {line.logistics.carrier} ·{" "}
                            {line.logistics.pickup && !line.logistics.pickup.accepted
                              ? "Awaiting confirmation"
                              : line.logistics.step}
                          </b>
                          <p className="break-all">
                            Current reference: {line.logistics.reference}
                            {line.logistics.pickup?.waybill && (
                              <span className="block">
                                Waybill {line.logistics.pickup.waybill}
                              </span>
                            )}
                          </p>
                        </div>
                      ) : line.scans.length > 0 && line.stage === 1 ? (
                        <p className="my-3 rounded-xl bg-amber-50 p-3">
                          Pickup cancelled. Your order is packed and waiting for
                          a new pickup.
                        </p>
                      ) : null}
                      {line.scans.length > 0 && (
                        <section aria-label="Shipment history">
                          <h4 className="font-medium">Shipment history</h4>
                          <ShipmentHistory events={line.scans} />
                        </section>
                      )}
                      <ol aria-label="Delivery stages" className="mt-4 space-y-3">
                        {deliveryStages.map((label, index) => {
                          const date =
                            index === 0 ? order.date : line.timestamps[index];
                          const reached = index <= line.stage;
                          return (
                            <li
                              key={label}
                              className="flex items-start gap-3"
                              aria-current={
                                index === line.stage ? "step" : undefined
                              }
                            >
                              <div
                                className={
                                  "mt-1 h-3 w-3 rounded-full " +
                                  (reached ? "bg-blue-700" : "bg-slate-200")
                                }
                              />
                              <div>
                                <b
                                  className={
                                    reached
                                      ? "text-slate-900"
                                      : "text-slate-500"
                                  }
                                >
                                  {label}
                                </b>
                                {reached ? (
                                  date ? (
                                    <time
                                      className="block text-sm text-slate-600"
                                      dateTime={date}
                                    >
                                      {new Date(date).toLocaleString("en-IN", {
                                        dateStyle: "medium",
                                        timeStyle: "short",
                                      })}
                                    </time>
                                  ) : (
                                    <p>Update time unavailable</p>
                                  )
                                ) : (
                                  <p>Pending</p>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    </details>
                    {line.stage === 3 &&
                      (line.reviewed ? (
                        <p>Review published</p>
                      ) : (
                        <ReviewForm
                          id={order.id}
                          sku={line.sku}
                          done={async () => {
                            setOrders(await historyForGuest());
                            await refresh();
                          }}
                        />
                      ))}
                    {line.stage === 3 && !line.request && (
                      <p>
                        {line.returnDays
                          ? line.returnDays + "-day return window from delivery"
                          : "Final sale"}
                      </p>
                    )}
                    {line.stage === 3 &&
                      (line.request || line.returnDays > 0) && (
                        <ReturnPanel
                          id={order.id}
                          sku={line.sku}
                          request={line.request}
                          refresh={async () =>
                            setOrders(await historyForGuest())
                          }
                        />
                      )}
                  </div>
                ))
              ) : (
                <p>Confirmed</p>
              )}
              {order.shipments?.some((line) => line.stage >= 2) ? (
                <p>Cancellation closed after dispatch.</p>
              ) : confirmId === order.id ? (
                <div className="space-y-3">
                  <p>Cancel all items in this order?</p>
                  <button
                    disabled={busy}
                    className="text-red-700"
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const ok = await cancelOrder(order.id);
                        setOrders(await historyForGuest());
                        setMessage(
                          ok
                            ? "Order cancelled."
                            : "Order status changed. Review your orders.",
                        );
                        setConfirmId("");
                      } catch {
                        setMessage(
                          "Could not confirm cancellation. Reload your orders.",
                        );
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Confirm cancellation
                  </button>
                  <button disabled={busy} onClick={() => setConfirmId("")}>
                    Keep order
                  </button>
                </div>
              ) : (
                <button disabled={busy} onClick={() => setConfirmId(order.id)}>
                  Cancel order
                </button>
              )}
            </>
          )}
        </section>
      ))}
    </>
  );
}
