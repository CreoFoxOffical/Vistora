import { useState } from "react";
import { ticketMessages, postTicket, supportQueue } from "./orders";

export function OrderSupport({
  id,
  staff = false,
  updated,
}: {
  id: string;
  staff?: boolean;
  updated?: () => Promise<void>;
}) {
  const [rows, setRows] =
    useState<Awaited<ReturnType<typeof ticketMessages>>>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const last = rows?.at(-1);
  async function sync(form?: HTMLFormElement) {
    setBusy(true);
    setMessage("");
    try {
      if (form) {
        const data = new FormData(form);
        const ok = await postTicket(
          id,
          staff,
          String(data.get("body")),
          data.has("resolve"),
          last?.key ?? 0,
        );
        if (ok) {
          form.reset();
          await updated?.();
        } else
          setMessage(
            "Check your message and the latest replies before sending again.",
          );
      }
      setRows(await ticketMessages(id, staff));
    } catch {
      setMessage(
        "Unable to sync support messages. Refresh before trying again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="my-3 rounded-xl border p-3"
      onToggle={(e) => {
        if (e.currentTarget.open) sync();
      }}
    >
      <summary className="cursor-pointer font-medium">
        {staff ? "Conversation" : "Get order help"}
      </summary>
      <div className="space-y-3 mt-3">
        <button disabled={busy} onClick={() => sync()}>
          Refresh messages
        </button>
        {message && <p role="alert">{message}</p>}
        {rows?.map((row) => (
          <div key={row.key} className="bg-slate-50 p-3 rounded-xl break-words">
            <b>{row.author}</b>{" "}
            <small>{new Date(row.date).toLocaleString("en-IN")}</small>
            <p className="whitespace-pre-wrap">{row.body}</p>
          </div>
        ))}
        {last && (
          <p role="status">
            {last.closed
              ? "Resolved"
              : last.author === "Buyer"
                ? "Awaiting support"
                : "Support replied"}
          </p>
        )}
        {rows && (!staff || !last?.closed) && (
          <form
            className="checkout"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) sync(e.currentTarget);
            }}
          >
            <label>
              {staff ? "Support reply" : "Message to support"}
              <textarea
                name="body"
                required
                maxLength={1000}
                className="block w-full rounded-lg border p-2"
              />
            </label>
            <p>
              Keep passwords, payment details and verification codes private.
            </p>
            {staff && (
              <label>
                <input
                  style={{ width: "auto" }}
                  type="checkbox"
                  name="resolve"
                />{" "}
                Resolve this request
              </label>
            )}
            <button className="primary" disabled={busy}>
              {staff
                ? "Send reply"
                : last?.closed
                  ? "Reopen request"
                  : "Send message"}
            </button>
          </form>
        )}
      </div>
    </details>
  );
}

export function SupportQueue() {
  const [tickets, setTickets] =
    useState<Awaited<ReturnType<typeof supportQueue>>>();
  const [error, setError] = useState(false);
  async function load() {
    try {
      setTickets(await supportQueue());
      setError(false);
    } catch {
      setTickets(undefined);
      setError(true);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) load();
      }}
    >
      <summary className="cursor-pointer font-bold">Customer support</summary>
      <button className="my-3" onClick={load}>
        Refresh tickets
      </button>
      {error && <p role="alert">Support unavailable.</p>}
      {tickets?.length === 0 && <p>No support requests.</p>}
      {tickets?.map((ticket) => (
        <section className="border-t py-3 break-words" key={ticket.id}>
          <b>
            Order #{ticket.id.slice(0, 8)} ·{" "}
            {ticket.closed ? "Resolved" : "Open"}
          </b>
          <p>{ticket.preview}</p>
          <OrderSupport id={ticket.id} staff updated={load} />
        </section>
      ))}
    </details>
  );
}
