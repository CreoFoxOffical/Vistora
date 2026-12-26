"use client";
import { ReturnPanel } from "../returns";
import { useState } from "react";
import { operations, manageStore } from "../orders";
import { money, deliveryStages } from "../catalog";

function localDate(value?: string) {
  return value ? new Date(Date.parse(value) + 19800000).toISOString().slice(0,16) : "";
}

export function Operations() {
  const [data, setData] = useState<Awaited<ReturnType<typeof operations>>>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState("Dashboard");
  const [search, setSearch] = useState("");
  async function run(action?: string, form?: FormData) {
    setBusy(true);
    try {
      const error = action && form ? await manageStore(action, form) : "";
      setData(await operations());
      setMessage(error || (action ? "Changes saved." : ""));
    } catch {
      setMessage("Could not confirm access or changes. Refresh the dashboard.");
      setData(undefined);
    } finally {
      setBusy(false);
    }
  }
  function controls(
    action: string,
    fields: Record<string, string | number>,
    options: string[],
    children?: React.ReactNode,
    note = true,
  ) {
    return (
      <form
        className="checkout"
        onSubmit={(e) => {
          e.preventDefault();
          if (busy) return;
          const form = new FormData(e.currentTarget);
          const button = (e.nativeEvent as SubmitEvent)
            .submitter as HTMLButtonElement;
          form.set("status", button.value);
          run(action, form);
        }}
      >
        {Object.entries(fields).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        {children}
        {note && (
          <label>
            {action === "page" ? "Page content" : "Decision note"}
            <textarea
              name="note"
              className="w-full border rounded p-2 block"
              maxLength={1000}
            />
          </label>
        )}
        <div className="flex gap-3 flex-wrap">
          {options.map((label) => (
            <button
              className="text-blue-700"
              key={label}
              disabled={busy}
              value={label}
            >
              {label}
            </button>
          ))}
        </div>
      </form>
    );
  }
  return (
    <details
      className="border-y py-4"
      onToggle={(e) => {
        if (e.currentTarget.open) run();
      }}
    >
      <summary className="font-bold cursor-pointer">
        Marketplace operations
      </summary>
      <button className="my-4" disabled={busy} onClick={() => run()}>
        Refresh dashboard
      </button>
      <p role="status">{message}</p>
      {data && (
        <>
          <div className="flex gap-4 flex-wrap">
            {[
              "Dashboard",
              "Commissions",
              "Sellers",
              "Customers",
              "Shipments",
              "Warehouse",
              "Delivery zones",
              "Disputes",
              "Reviews",
              "Products",
              "Content",
              "Activity",
            ].map((t) => (
              <button
                className="aria-pressed:text-blue-700 aria-pressed:underline"
                aria-pressed={t === tab}
                key={t}
                onClick={() => {
                  setTab(t);
                  setSearch("");
                  setMessage("");
                }}
              >
                {t}
              </button>
            ))}
          </div>
          {["Sellers", "Customers", "Products", "Shipments"].includes(tab) && (
            <input
              className="border p-2 w-full my-3"
              aria-label="Search records"
              placeholder="Search records"
              value={search}
              onChange={(e) => setSearch(e.target.value.toLowerCase())}
            />
          )}
          <div className="space-y-5 my-4 break-words">
            {tab === "Dashboard" && (
              <>
                <p>
                  All time · Demo sales exclude shipping and cancelled orders,
                  before returns.
                </p>
                <dl className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {Object.entries({
                    "Demo merchandise value": money(data.gmv),
                    Orders: data.orders,
                    "Cancellation rate": ((100 * data.cancelled) / Math.max(data.orders,1)).toFixed(1) + "%",
                    "Orders with received returns": ((100 * data.returnedOrders) /
                      Math.max(data.orders - data.cancelled,1)).toFixed(1) + "%",
                    "Signed-in customers": data.activeCustomers,
                    "Repeat buyer share": ((100 * data.repeat) / Math.max(1,data.buyers)).toFixed(1) + "%",
                    "Seller fees after returns": money(data.ledger.reduce((sum,row) => sum + row.fee,0)),
                    "Average order": money(
                      Math.round(
                        data.gmv / Math.max(1, data.orders - data.cancelled),
                      ),
                    ),
                    Cancelled: data.cancelled,
                    Returns: data.returns,
                    "Repeat buyers": data.repeat,
                    Customers: data.customers.length,
                    "Open disputes": data.cases.filter(
                      (c) => c.status === "Open",
                    ).length,
                  }).map(([name, value]) => (
                    <div key={name} className="rounded-lg p-4 bg-blue-50">
                      <dt>{name}</dt>
                      <dd className="font-semibold text-xl">{value}</dd>
                    </div>
                  ))}
                </dl>
                <h3>Net sales by category</h3>
                {data.categories.map((line) => (
                  <p key={line.category} className="flex justify-between">
                    {line.category} <b>{money(line.net)}</b>
                  </p>
                ))}
                <p className="text-sm">Category sales exclude shipping, cancellations and received returns.
                  Accounts with an unexpired session count as signed in.</p>
              </>
            )}
            {tab === "Commissions" && (
              <>
                <p>
                  Apply a demo commission to new orders by category. 100 basis
                  points equals 1%. The rate is fixed at checkout. No money
                  moves.
                </p>
                {data.rates.map((rule) => (
                  <div key={rule.category + rule.bps}>
                    <b>{rule.category}</b>
                    {controls(
                      "commission",
                      { category: rule.category },
                      ["Save commission"],
                      <label>
                        Basis points
                        <input
                          type="number"
                          required
                          name="bps"
                          min={0}
                          max={5000}
                          defaultValue={rule.bps}
                        />
                      </label>,
                      false,
                    )}
                  </div>
                ))}
                <h3>Seller balances</h3>
                {data.ledger.map((line) => (
                  <div key={line.seller}>
                    <b>{line.seller}</b>
                    <p>
                      Demo fees {money(line.fee)} � Eligible{" "}
                      {money(line.available)} � Waiting {money(line.pending)}
                    </p>
                  </div>
                ))}
              </>
            )}
            {tab === "Sellers" && (
              <>
                {!data.sellers.length && <p>No seller applications yet.</p>}
                {data.sellers
                  .filter((r) =>
                    (r.shop + r.email).toLowerCase().includes(search),
                  )
                  .map((r) => (
                    <section className="border-t py-4" key={r.email}>
                      <h3>
                        {r.shop} · {r.state}
                      </h3>
                      <p>
                        {r.email} · {r.contact}
                      </p>
                      <p>
                        Pickup: {r.pickup} {r.pin}
                      </p>
                      <p>Business reference: {r.registration}</p>
                      <p>{r.note}</p>
                      {controls(
                        "seller",
                        { email: r.email, previous: r.state },
                        r.state === "Approved"
                          ? ["Suspended"]
                          : ["Approved", "Changes required"],
                      )}
                    </section>
                  ))}
              </>
            )}
            {tab === "Customers" &&
              data.customers
                .filter((r) => r.email.includes(search))
                .map((r) => (
                  <section key={r.email}>
                    <b>{r.email}</b>
                    <p>
                      {r.verified ? "Verified" : "Unverified"} {r.reason}
                    </p>
                    <p>
                      Last 24 hours · {r.activity.recent} orders ·{" "}
                      {r.activity.cancelled} cancelled
                    </p>
                    {(r.activity.recent >= 10 || r.activity.cancelled >= 3) && (
                      <p className="text-amber-800 font-medium">
                        Review activity ·{" "}
                        {r.activity.cancelled >= 3
                          ? "Repeated cancellations"
                          : "High order volume"}
                      </p>
                    )}
                    {controls("access", { email: r.email }, [
                      r.reason ? "Restore" : "Restrict",
                    ])}
                  </section>
                ))}
            {tab === "Products" &&
              data.products
                .filter((p) => p.name.toLowerCase().includes(search))
                .map((p) => (
                  <section key={p.id}>
                    <b>{p.name}</b>
                    {controls(
                      "policy",
                      { sku: p.id },
                      ["Save product policy"],
                      <>
                        <label>
                          Return window in days (0 for final sale)
                          <input
                            type="number"
                            required
                            min="0"
                            max="90"
                            name="days"
                            defaultValue={p.days}
                          />
                        </label>
                        <label>
                          <input
                            style={{ width: "auto" }}
                            type="checkbox"
                            name="blocked"
                            defaultChecked={p.blocked}
                          />{" "}
                          Restrict listing
                        </label>
                      </>,
                      false,
                    )}
                  </section>
                ))}
            {tab === "Delivery zones" && (
              <>
                <h3>PIN delivery rules</h3>
                <p>
                  The longest matching PIN prefix wins. Enter -1 to disable
                  Express. A disabled zone blocks checkout. Unmatched PIN codes
                  use demo rates.
                </p>
                {controls(
                  "zone",
                  {},
                  ["Save delivery rule"],
                  <>
                    <label>
                      PIN prefix
                      <input
                        name="prefix"
                        required
                        maxLength={6}
                        pattern="[1-9][0-9]{0,5}"
                      />
                    </label>
                    <label>
                      Standard fee
                      <input
                        type="number"
                        min={0}
                        name="standard"
                        defaultValue={59}
                        required
                      />
                    </label>
                    <label>
                      Free delivery threshold
                      <input
                        name="threshold"
                        type="number"
                        defaultValue={999}
                        min={0}
                        required
                      />
                    </label>
                    <label>
                      Express fee
                      <input
                        name="express"
                        type="number"
                        min={-1}
                        defaultValue={129}
                        required
                      />
                    </label>
                    <label>
                      Minimum days
                      <input
                        name="days"
                        type="number"
                        min={1}
                        max={60}
                        required
                        defaultValue={3}
                      />
                    </label>
                    <label>
                      <input
                        name="enabled"
                        type="checkbox"
                        style={{ width: "auto" }}
                        defaultChecked
                      />{" "}
                      Serviceable
                    </label>
                  </>,
                  false,
                )}
                {data.zones.map((z) => (
                  <div key={z.prefix}>
                    <b>
                      PIN {z.prefix} � {z.enabled ? "Active" : "Unavailable"}
                    </b>
                    <p>
                      Standard {z.standard}, free from {z.threshold}, Express{" "}
                      {z.express}, {z.days} days
                    </p>
                    {controls(
                      "zone",
                      { prefix: z.prefix, days: z.days },
                      ["Remove rule"],
                      null,
                      false,
                    )}
                  </div>
                ))}
              </>
            )}
            {tab === "Warehouse" && (
              <>
                <h3>Store inventory</h3>
                <p>
                  Store offers are used when there is no third-party listing for
                  the item.
                </p>
                {data.warehouse.map((p) => (
                  <section key={p.sku + "-" + p.price + "-" + p.stock}>
                    <b>{p.name}</b>
                    {controls(
                      "warehouse",
                      {
                        sku: p.sku,
                        oldStock: p.created ? p.stock : "new",
                        oldPrice: p.price,
                      },
                      ["Save warehouse stock"],
                      <>
                        <label>
                          Store stock
                          <input
                            type="number"
                            name="stock"
                            min={0}
                            max={100000}
                            required
                            defaultValue={p.stock}
                          />
                        </label>
                        <label>
                          Store price
                          <input
                            type="number"
                            name="price"
                            min={1}
                            required
                            defaultValue={p.price}
                          />
                        </label>
                      </>,
                      false,
                    )}
                  </section>
                ))}
                <h3>Store returns</h3>
                {!data.storeOrders.length && <p>No store returns.</p>}
                {data.storeOrders.map((order) => (
                  <section key={order.id}>
                    <h3>#{order.id.slice(0, 8)}</h3>
                    {order.lines.map(
                      (line, i) =>
                        line.request && (
                          <div key={line.sku}>
                            {order.items[i]}
                            <ReturnPanel
                              sku={line.sku}
                              id={order.id}
                              seller
                              store
                              request={line.request}
                              refresh={() => run()}
                            />
                          </div>
                        ),
                    )}
                  </section>
                ))}
              </>
            )}
            {tab === "Shipments" && (
              <>
                <p>
                  Latest 150 seller shipments. Store-managed demo orders can be
                  advanced here.
                </p>
                {data.shipments
                  .filter((r) =>
                    (r.id + r.seller + r.tracking)
                      .toLowerCase()
                      .includes(search),
                  )
                  .map((r) => (
                    <section key={r.id + r.seller} className="border-t pt-4">
                      <b>
                        #{r.id.slice(0, 8)} ·{" "}
                        {r.stage < 0 ? "Cancelled" : deliveryStages[r.stage]}
                      </b>
                      <p>
                        {r.seller} {r.tracking} {r.step}
                      </p>
                      {r.seller === "__store__" &&
                        r.stage >= 0 &&
                        r.stage < 3 &&
                        controls(
                          "dispatch",
                          { order: r.id, stage: r.stage },
                          [["Pack", "Ship", "Deliver"][r.stage]],
                          r.stage === 1 ? (
                            <label>
                              Tracking
                              <input required name="tracking" />
                            </label>
                          ) : null,
                          false,
                        )}
                    </section>
                  ))}
              </>
            )}
            {tab === "Reviews" &&
              data.reviews.map((r) => (
                <section key={r.id}>
                  <b>
                    {r.product} · {r.rating}/5
                  </b>
                  <p>{r.body}</p>
                  <p>{r.reason}</p>
                  {controls("review", { sku: r.id }, [
                    r.reason ? "Restore" : "Hide",
                  ])}
                </section>
              ))}
            {tab === "Disputes" && (
              <>
                {!data.cases.length && <p>No disputes.</p>}
                {data.cases.map((c) => (
                  <section key={c.id + c.sku}>
                    <b>
                      {c.name} · {c.status}
                    </b>
                    <p>
                      #{c.id.slice(0, 8)} · {c.seller}
                    </p>
                    <p>
                      Return: {c.original} ({c.decision})
                    </p>
                    <p>Escalation: {c.reason}</p>
                    <p>{c.note}</p>
                    {c.status === "Open" &&
                      controls("dispute", { order: c.id, sku: c.sku }, [
                        "Resolve",
                        "Authorize return",
                      ])}
                  </section>
                ))}
              </>
            )}
            {tab === "Content" && (
              <section>
                <h3>Homepage campaigns</h3>
                <p>Set times in India. Leave either date blank for an open start or end.
                  Shoppers see published campaigns on their next visit or refresh.</p>
                {[1,2,3].map((position) => {
                  const row = data.campaigns.find((c) => c.position === position);
                  return (
                    <details key={position} className="border rounded-xl p-3 my-3">
                      <summary className="cursor-pointer font-semibold">
                        Banner {position} · {row?.title ?? "Empty"}
                      </summary>
                      {controls("campaign", {position}, ["Save banner"], <>
                        <label>Collection label<input name="label" required maxLength={32} defaultValue={row?.label}/></label>
                        <label>Banner title<input name="title" required maxLength={55} defaultValue={row?.title}/></label>
                        <label>Banner text<input name="body" required maxLength={100} defaultValue={row?.body}/></label>
                        <label>Starts in IST<input name="starts" type="datetime-local" defaultValue={localDate(row?.starts)}/></label>
                        <label>Ends in IST<input name="ends" type="datetime-local" defaultValue={localDate(row?.ends)}/></label>
                        {[0,1,2,3].map((i) => (
                          <label key={i}>
                            Featured product {i+1}
                            <select name="featured" required={i===0} defaultValue={row?.selection[i] ?? ""}
                              className="block w-full rounded-lg border p-2">
                              <option value="">Select product</option>
                              {data.products.filter((p) => !p.blocked).map((p) => (
                                <option value={p.id} key={p.id}>{p.name}</option>
                              ))}
                            </select>
                          </label>
                        ))}
                        <label><input type="checkbox" name="enabled" defaultChecked={row?.enabled}/> Publish banner</label>
                      </>, false)}
                    </details>
                  );
                })}
              </section>
            )}
            {tab === "Content" &&
              [
                "announcement",
                "FAQ",
                "Returns policy",
                "Shipping policy",
                "Privacy",
              ].map((slug) => {
                const row = data.pages.find((r) => r.slug === slug);
                return (
                  <section key={slug}>
                    <h3>{slug}</h3>
                    {controls(
                      "page",
                      { slug },
                      ["Save content"],
                      <>
                        <label>
                          Heading
                          <input
                            name="title"
                            maxLength={100}
                            defaultValue={row?.title ?? slug}
                            required
                          />
                        </label>
                        <label>
                          Page content
                          <textarea
                            name="note"
                            required
                            className="block w-full border p-2"
                            defaultValue={row?.body}
                            maxLength={1000}
                          />
                        </label>
                        <label>
                          <input
                            type="checkbox"
                            style={{ width: "auto" }}
                            name="enabled"
                            defaultChecked={row?.enabled}
                          />{" "}
                          Publish
                        </label>
                      </>,
                      false,
                    )}
                  </section>
                );
              })}
            {tab === "Activity" &&
              data.log.map((r) => (
                <p key={r.id}>
                  {r.created} · {r.actor} · {r.action} · {r.subject}
                </p>
              ))}
          </div>
        </>
      )}
    </details>
  );
}
