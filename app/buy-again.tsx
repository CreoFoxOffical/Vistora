import { useState } from "react";
import { money, type Bag, type Shopping } from "./catalog";
import { reorder } from "./orders";

export type ReorderProps = {
  email: string;
  bag: Bag;
  add: (state: Shopping) => Promise<void>;
};

export function BuyAgain({
  id,
  email,
  bag,
  add,
}: ReorderProps & { id: string }) {
  const [lines, setLines] =
    useState<Awaited<ReturnType<typeof reorder>>["lines"]>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function review() {
    setBusy(true);
    setNotice("");
    try {
      const result = await reorder(id, email, bag, JSON.stringify(lines));
      if (result.state) {
        await add(result.state);
        return;
      }
      if (lines)
        setNotice(
          "Availability or price changed. Review the updated quantities.",
        );
      setLines(result.lines);
    } catch {
      setNotice(
        "Could not confirm your items. Check your bag before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="my-3 space-y-3">
      {notice && <p role="status">{notice}</p>}
      {!lines ? (
        <button disabled={busy} onClick={review}>
          Buy again
        </button>
      ) : (
        <div className="rounded-xl bg-slate-50 p-4 space-y-3">
          <h3>Review items</h3>
          {lines.map((line) => (
            <div key={line.sku}>
              <b>{line.name}</b>
              <p>
                {line.add} of {line.quantity} to add at {money(line.current)}{" "}
                each
              </p>
              {line.current !== line.price && (
                <p>Previously {money(line.price)} each</p>
              )}
              {line.existing > 0 && <p>Already in bag: {line.existing}</p>}
              {line.stock === 0 ? (
                <p>Sold out</p>
              ) : (
                line.add < line.quantity && (
                  <p>Limited by stock or bag capacity.</p>
                )
              )}
            </div>
          ))}
          {lines.some((line) => line.add > 0) && (
            <>
              <p>
                Items subtotal{" "}
                {money(
                  lines.reduce((sum, line) => sum + line.add * line.current, 0),
                )}
              </p>
              <button className="primary" disabled={busy} onClick={review}>
                Add available items
              </button>
            </>
          )}
          <button
            disabled={busy}
            onClick={() => {
              setLines(undefined);
              setNotice("");
            }}
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
