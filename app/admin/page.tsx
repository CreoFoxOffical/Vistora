"use client";
import { Operations } from "./operations";
import { SupportQueue } from "../support";
import { useState } from "react";
import {
  signOut,
  pendingListings,
  moderateListing,
  reviewLog,
} from "../orders";
import { money } from "../catalog";

export default function ReviewQueue() {
  const [log, setLog] = useState<Awaited<ReturnType<typeof reviewLog>>>([]);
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
      setItems(await pendingListings());
      setLog(await reviewLog());
    } catch {
      setItems(undefined);
      setLog([]);
      setMessage(
        "Access denied or queue unavailable. Sign in with a reviewer account.",
      );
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
        <>
          <p>Sign in through Account on the storefront, then open the queue.</p>
          <button className="primary" disabled={busy} onClick={() => load()}>
            Open queue
          </button>
        </>
      ) : (
        <>
          <div className="flex gap-6">
            <button disabled={busy} onClick={() => load()}>
              Refresh queue
            </button>
            <button
              disabled={busy}
              onClick={async () => {
                await signOut();
                setLog([]);
                setItems(undefined);
                setMessage("");
              }}
            >
              Sign out
            </button>
          </div>
          <Operations />
          <SupportQueue />
          <details>
            <summary>Recent decisions</summary>
            {log.map((entry) => (
              <div className="border-t py-3" key={entry.id}>
                <b>
                  {entry.product} - {entry.status}
                </b>
                <p>
                  {entry.reviewer} �{" "}
                  {new Date(entry.created).toLocaleString("en-IN")}
                </p>
                <p>{entry.note}</p>
              </div>
            ))}
          </details>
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
                <p>{[item.brand, item.kind, item.colour, item.warranty].filter(Boolean).join(" · ")}</p>
                <p className="whitespace-pre-line">{item.specifications}</p>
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
