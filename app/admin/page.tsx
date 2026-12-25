"use client";
import { useState } from "react";
import { pendingListings, moderateListing } from "../orders";
import { money } from "../catalog";

export default function ReviewQueue() {
  const [key, setKey] = useState("");
  const [items, setItems] =
    useState<Awaited<ReturnType<typeof pendingListings>>>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function load(decision?: {
    id: number;
    note: string;
    approve: boolean;
  }) {
    setBusy(true);
    setMessage("");
    try {
      if (decision) {
        const ok = await moderateListing(
          key,
          decision.id,
          decision.note,
          decision.approve,
        );
        setMessage(
          ok
            ? decision.approve
              ? "Listing published."
              : "Feedback sent."
            : "Listing changed. Check the queue.",
        );
      }
      setItems(await pendingListings(key));
    } catch {
      setMessage("Could not access the queue. Check the review key and retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto max-w-3xl p-6 space-y-6">
      <a href="/">Back to store</a>
      <h1 className="text-3xl">Product review</h1>
      <p role="status">{message}</p>
      {!items ? (
        <form
          className="checkout"
          onSubmit={(e) => {
            e.preventDefault();
            load();
          }}
        >
          <label>
            Review key
            <input
              type="password"
              required
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
          </label>
          <button disabled={busy} className="primary">
            Open queue
          </button>
        </form>
      ) : (
        <>
          <div className="flex gap-6">
            <button disabled={busy} onClick={() => load()}>
              Refresh queue
            </button>
            <button
              disabled={busy}
              onClick={() => {
                setKey("");
                setItems(undefined);
                setMessage("");
              }}
            >
              Lock queue
            </button>
          </div>
          {!items.length && <p>No products awaiting review.</p>}
          {items.map((item) => (
            <article
              key={item.id}
              className="border-t py-6 grid gap-5 sm:grid-cols-2"
            >
              <img
                src={item.image}
                alt={item.name}
                className="w-full rounded-xl"
              />
              <div className="space-y-3 break-words">
                <h2>{item.name}</h2>
                <p>
                  {item.category} · {money(item.price)} · Stock {item.stock}
                </p>
                <p>{item.description}</p>
                <p>Seller {item.seller}</p>
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => load({ id: item.id, approve: true, note: "" })}
                >
                  Approve listing
                </button>
                <form
                  className="checkout"
                  onSubmit={(e) => {
                    e.preventDefault();
                    load({
                      id: item.id,
                      approve: false,
                      note: String(new FormData(e.currentTarget).get("note")),
                    });
                  }}
                >
                  <label>
                    Feedback for seller
                    <textarea
                      name="note"
                      className="block w-full border p-2 rounded"
                      maxLength={400}
                      required
                    />
                  </label>
                  <button disabled={busy}>Request changes</button>
                </form>
              </div>
            </article>
          ))}
        </>
      )}
    </main>
  );
}
