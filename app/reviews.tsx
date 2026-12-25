import { useState, useEffect } from "react";
import { postReview, productReviews } from "./orders";

export function ReviewForm({
  id,
  sku,
  done,
}: {
  id: string;
  sku: number;
  done: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!open)
    return <button onClick={() => setOpen(true)}>Write a review</button>;
  return (
    <form
      className="checkout"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        setBusy(true);
        try {
          const ok = await postReview(
            id,
            sku,
            Number(data.get("rating")),
            String(data.get("body")),
          );
          if (!ok)
            setError(
              "Check your rating and review. Each purchase can be reviewed once.",
            );
          await done();
        } catch {
          setError(
            "Could not confirm publication. Reload your orders to check.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Rating
        <select
          name="rating"
          className="block border rounded p-2"
          required
          defaultValue=""
        >
          <option value="" disabled>
            Choose a rating
          </option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} out of 5
            </option>
          ))}
        </select>
      </label>
      <label>
        Public review
        <textarea
          className="w-full border rounded p-2"
          name="body"
          required
          maxLength={600}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="primary">
        Publish review
      </button>
      <button disabled={busy} type="button" onClick={() => setOpen(false)}>
        Discard
      </button>
    </form>
  );
}

export function ProductReviews({ sku }: { sku: number }) {
  const [reviews, setReviews] =
    useState<Awaited<ReturnType<typeof productReviews>>>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    productReviews(sku)
      .then(setReviews)
      .catch(() => setFailed(true));
  }, [sku]);
  return (
    <section className="border-t pt-4 space-y-3">
      <h3>Customer reviews</h3>
      {failed ? (
        <p>Reviews unavailable.</p>
      ) : !reviews ? (
        <p>Loading reviews…</p>
      ) : reviews.length === 0 ? (
        <p>No reviews yet.</p>
      ) : (
        reviews.map((review, index) => (
          <div key={index} className="space-y-1">
            <b>{review.rating} / 5 · Verified purchase</b>
            <p className="break-words">{review.body}</p>
          </div>
        ))
      )}
    </section>
  );
}
