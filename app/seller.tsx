import { ShipmentHistory } from "./shipment-history";
import { Statement } from "./statement";
import { Dispatch } from "./logistics";
import { SellerReviews } from "./reviews";
import { Questions } from "./questions";
import { InventoryPanel } from "./inventory";
import { ReturnPanel } from "./returns";
import { useEffect, useState } from "react";
import { Coupons } from "./coupons";
import { SalesReport } from "./sales-report";
import { salesAlerts, sellerOrders, advanceShipment } from "./orders";
import { deliveryStages } from "./catalog";
import { mySubmissions } from "./orders";
import { createListing, inventory, publishOffer } from "./orders";
import { products as seeds } from "./catalog";

export function Seller({
  refresh,
  products,
}: {
  products: typeof seeds;
  refresh: () => Promise<void>;
}) {
  const [reference, setReference] = useState("");
  const [alerts, setAlerts] = useState<Awaited<ReturnType<typeof salesAlerts>>>(
    [],
  );
  const [alertError, setAlertError] = useState("");
  async function refreshAlerts(id?: number) {
    try {
      setAlerts(await salesAlerts(id));
      setAlertError("");
    } catch {
      setAlertError("Could not load seller updates.");
    }
  }
  useEffect(() => {
    refreshAlerts();
  }, []);
  const [tab, setTab] = useState("Listings");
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
      <div className="flex flex-wrap gap-4 border-b">
        {[
          "Listings",
          "Sales orders",
          "Updates",
          "Reports",
          "Statement",
          "Coupons",
          "Stock",
          "Questions",
          "Reviews",
        ].map((label) => (
          <button
            key={label}
            className="pb-2 aria-pressed:border-b-2 aria-pressed:text-blue-700"
            aria-pressed={tab === label}
            onClick={() => {
              setReference("");
              setTab(label);
              if (label === "Updates") refreshAlerts();
            }}
          >
            {label}
            {label === "Updates" && alerts.some((a) => !a.read)
              ? " (" + alerts.filter((a) => !a.read).length + ")"
              : ""}
          </button>
        ))}
      </div>
      {tab === "Statement" ? (
        <Statement />
      ) : tab === "Updates" ? (
        <>
          <button onClick={() => refreshAlerts()}>Refresh sales updates</button>
          {alertError && <p role="alert">{alertError}</p>}
          {!alerts.length && !alertError && <p>No sales updates yet.</p>}
          {alerts.map((a) => (
            <section key={a.id} className="border-t pt-3">
              <h3>
                {a.event} #{a.order.slice(0, 8)}
              </h3>
              <p>{new Date(a.date).toLocaleString("en-IN")}</p>
              <div className="flex flex-wrap gap-4">
                <button
                  onClick={() => {
                    setReference(a.order);
                    setTab("Sales orders");
                    refreshAlerts(a.id);
                  }}
                >
                  View sale
                </button>
                {!a.read && (
                  <button onClick={() => refreshAlerts(a.id)}>Mark read</button>
                )}
              </div>
            </section>
          ))}
        </>
      ) : tab === "Reviews" ? (
        <SellerReviews />
      ) : tab === "Questions" ? (
        <Questions />
      ) : tab === "Stock" ? (
        <InventoryPanel
          products={products}
          refresh={async () => {
            await refresh();
            setOffers(await inventory());
          }}
        />
      ) : tab === "Coupons" ? (
        <Coupons products={products} />
      ) : tab === "Reports" ? (
        <SalesReport />
      ) : tab === "Sales orders" ? (
        <Fulfillment reference={reference} />
      ) : (
        <>
          <NewListing
            reload={async () => {
              await refresh();
              setOffers(await inventory());
            }}
          />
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
                  key={[id, offer?.price, offer?.stock].join("-")}
                  className="checkout border-t pt-3"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBusy(true);
                    try {
                      const error = await publishOffer(
                        new FormData(e.currentTarget),
                      );
                      setMessage(error || product.name + " updated.");
                      await refresh();
                      setOffers(await inventory());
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
                  <input
                    type="hidden"
                    name="previous"
                    value={offer?.stock ?? "new"}
                  />
                  <input
                    type="hidden"
                    name="previousPrice"
                    value={offer?.price ?? 0}
                  />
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

function Fulfillment({ reference }: { reference: string }) {
  const [query, setQuery] = useState(reference);
  const [stage, setStage] = useState("All stages");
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
  const term = query.trim().toLowerCase().replace(/^#/, "");
  const visible = orders?.filter((order) => {
    const status = order.stage < 0 ? "Cancelled" : deliveryStages[order.stage];
    return (
      (stage === "All stages" || stage === status) &&
      (order.id.toLowerCase().startsWith(term) ||
        order.tracking.toLowerCase().includes(term) ||
        order.items.some((item) => item.toLowerCase().includes(term)))
    );
  });
  return (
    <>
      <button disabled={busy} onClick={reload}>
        Refresh orders
      </button>
      <a
        href="/pick-list"
        target="_blank"
        rel="noopener noreferrer"
        className="block text-blue-700 underline"
      >
        Print pick list
      </a>
      <p role="status">{message}</p>
      {orders?.length === 0 && <p>No sales yet.</p>}
      {orders && orders.length > 0 && (
        <>
          <label>
            Search sales orders
            <input
              className="w-full rounded-lg border p-2 mt-2"
              type="search"
              disabled={busy}
              placeholder="Order number, tracking or product"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <select
              aria-label="Fulfillment stage"
              disabled={busy}
              className="border p-2 rounded-lg"
              value={stage}
              onChange={(e) => setStage(e.target.value)}
            >
              {["All stages", ...deliveryStages, "Cancelled"].map((label) => (
                <option key={label}>{label}</option>
              ))}
            </select>
            {(stage !== "All stages" || query) && (
              <button
                disabled={busy}
                onClick={() => {
                  setQuery("");
                  setStage("All stages");
                }}
              >
                Clear sales filters
              </button>
            )}
          </div>
          <p aria-live="polite">
            {visible?.length
              ? visible.length + " of " + orders.length + " orders"
              : "No matching sales orders."}
          </p>
        </>
      )}
      {visible?.map((order) => (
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
          {order.gift && (
            <div className="rounded-xl bg-amber-50 p-3">
              <b>Gift order{order.gift.wrap && " · Wrapping requested"}</b>
              <p className="whitespace-pre-line break-words">{order.gift.note}</p>
            </div>
          )}
          {order.address.length > 0 && (
            <address>{order.address.join(", ")}</address>
          )}
          <Dispatch
            id={order.id}
            stage={order.stage}
            booking={order.logistics}
            courierEnabled={order.courierEnabled}
            refresh={reload}
          />
          {order.scans.length > 0 && (
            <details className="rounded-xl border border-slate-200 p-3">
              <summary className="cursor-pointer font-medium">
                Shipment history
              </summary>
              <ShipmentHistory events={order.scans} />

            </details>
          )}
          {order.tracking && <p>Tracking {order.tracking}</p>}
          {order.stage >= 0 && order.stage < 3 && (
            <a
              className="block text-blue-700 underline"
              href={"/packing-slip/" + order.id}
              target="_blank"
              rel="noopener noreferrer"
            >
              View packing slip
            </a>
          )}
          {order.stage >= 0 && order.stage < 3 && (
            <a
              className="block text-blue-700 underline"
              href={"/shipping-label/" + order.id}
              target="_blank"
              rel="noopener noreferrer"
            >
              View shipping label
            </a>
          )}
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
                    key={order.logistics?.reference}
                    defaultValue={order.logistics?.reference ?? ""}
                    readOnly={!!order.logistics}
                    name="tracking"
                    maxLength={80}
                    required
                    pattern=".*\S.*"
                  />
                </label>
              )}
              <button
                disabled={
                  busy ||
                  order.logistics?.step === "Delivery failed" ||
                  (order.logistics?.pickup && !order.logistics.pickup.accepted) === true
                }
                className="primary"
              >
                {["Mark packed", "Mark shipped", "Mark delivered"][order.stage]}
              </button>
            </form>
          )}
        </section>
      ))}
    </>
  );
}

function NewListing({ reload }: { reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [entries, setEntries] = useState<
    Awaited<ReturnType<typeof mySubmissions>>
  >([]);
  const [revision, setRevision] = useState<number>();
  const draft = entries.find((row) => row.id === revision);
  async function load() {
    setEntries(await mySubmissions());
    setRevision(undefined);
  }
  useEffect(() => {
    load().catch(() => setStatus("Could not load submissions."));
  }, []);
  return (
    <>
      {entries.map((row) => (
        <div key={row.id} className="border-t py-2">
          <b>
            {row.name} {row.variant}
          </b>
          <p>{row.status}</p>
          {row.note && (
            <>
              <p>{row.note}</p>
              <button onClick={() => setRevision(row.id)}>
                Revise listing
              </button>
            </>
          )}
        </div>
      ))}
      <details open={!!draft} className="rounded-xl border p-4">
        <summary className="cursor-pointer font-semibold">Add product</summary>
        <form
          key={revision ?? "new"}
          className="checkout mt-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            setBusy(true);
            try {
              const error = await createListing(new FormData(form));
              if (error) {
                setStatus(error);
                return;
              }
              form.reset();
              setStatus("Submitted for review.");
              await load();
              await reload();
            } catch {
              setStatus("Check your listings before trying again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <input type="hidden" name="revision" value={revision ?? ""} />
          <label>
            Product name
            <input
              required
              name="name"
              defaultValue={draft?.name}
              maxLength={90}
            />
          </label>
          <label>
            Variant (optional)
            <input
              name="variant"
              maxLength={40}
              defaultValue={draft?.variant}
              placeholder="e.g. Blue, size M"
            />
          </label>
          <small>
            Use the same product name and category for each option. Submit each
            with its own photo, price and stock. Keep the combined name and
            option within 90 characters.
          </small>
          <label>
            Product category
            <select
              className="block w-full border p-2"
              name="category"
              defaultValue={draft?.category}
            >
              {[...new Set(seeds.map((p) => p.category))].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <fieldset className="space-y-2 rounded-lg border p-3">
            <legend>Product details (optional)</legend>
            <label>
              Brand
              <input name="brand" defaultValue={draft?.brand} maxLength={60}/>
            </label>
            <label>
              Product type
              <input name="kind" defaultValue={draft?.kind} maxLength={60} placeholder="e.g. Audio, Footwear"/>
            </label>
            <label>
              Colour
              <input name="colour" defaultValue={draft?.colour} maxLength={40}/>
            </label>
            <label>
              Warranty terms
              <input name="warranty" defaultValue={draft?.warranty} maxLength={120}/>
            </label>
            <label>
              Specifications
              <textarea className="block w-full border p-2" name="specifications"
                defaultValue={draft?.specifications} maxLength={800} placeholder="One feature per line"/>
            </label>
          </fieldset>
          <label>
            Description
            <textarea
              className="block w-full border p-2"
              name="description"
              defaultValue={draft?.description}
              required
              maxLength={1200}
            />
          </label>
          <label>
            Product photo (JPEG, PNG or WebP, up to 800 KB)
            <input
              required
              name="photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
            />
          </label>
          <label>
            Unit price (INR)
            <input
              name="price"
              defaultValue={draft?.price}
              type="number"
              min="1"
              max="10000000"
              required
            />
          </label>
          <label>
            Opening stock
            <input
              type="number"
              name="stock"
              defaultValue={draft?.stock}
              min="1"
              max="100000"
              required
            />
          </label>
          <button className="primary" disabled={busy}>
            Submit for review
          </button>
          <p role="status">{status}</p>
        </form>
      </details>
    </>
  );
}
