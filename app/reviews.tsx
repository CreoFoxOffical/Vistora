import { sellerReviews, replyToReview } from "./orders";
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
  const [rating, setRating] = useState(0);
  const [sort, setSort] = useState("Newest");
  const [page, setPage] = useState(0);
  useEffect(() => {
    let current = true;
    setFailed(false);
    setReviews(undefined);
    productReviews(sku, rating, sort, page)
      .then((data) => {
        if (current) setReviews(data);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [sku, rating, sort, page]);
  return (
    <section className="border-t pt-4 space-y-3">
      <h3>Customer reviews</h3>
      {failed ? (
        <p>Reviews unavailable.</p>
      ) : !reviews ? (
        <p>Loading reviews…</p>
      ) : reviews.counts[0] === 0 ? (
        <p>No reviews yet.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <label>
              Star rating
              <select
                className="block w-full rounded border p-2"
                value={rating}
                onChange={(e) => {
                  setRating(Number(e.target.value));
                  setPage(0);
                }}
              >
                {[0, 5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n ? n + (n === 1 ? " star" : " stars") : "All ratings"} (
                    {reviews.counts[n]})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Sort reviews
              <select
                className="block w-full rounded border p-2"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(0);
                }}
              >
                {["Newest", "Highest first", "Lowest first"].map((label) => (
                  <option key={label}>{label}</option>
                ))}
              </select>
            </label>
          </div>
          <p role="status">
            {reviews.total === 0
              ? "No reviews with this rating."
              : page * 10 +
                1 +
                " to " +
                (page * 10 + reviews.rows.length) +
                " of " +
                reviews.total}
          </p>
          {reviews.rows.map((review, index) => (
            <div key={index} className="space-y-1">
              <b>{review.rating} / 5 · Verified purchase</b>
              <p className="break-words">{review.body}</p>
              {review.reply && (
                <div className="border-l-2 border-blue-600 pl-3">
                  <b>Seller response</b>
                  <p className="break-words">{review.reply}</p>
                </div>
              )}
            </div>
          ))}
          {reviews.total > 10 && (
            <div className="flex justify-between">
              <button disabled={!page} onClick={() => setPage(page - 1)}>
                Previous reviews
              </button>
              <button
                disabled={(page + 1) * 10 >= reviews.total}
                onClick={() => setPage(page + 1)}
              >
                Next reviews
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function SellerReviews() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof sellerReviews>>>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function reload() {
    try {
      setRows(await sellerReviews());
    } catch {
      setMessage("Unable to load reviews.");
    }
  }
  useEffect(() => {
    reload();
  }, []);
  return (
    <>
      <button disabled={busy} onClick={reload}>
        Refresh reviews
      </button>
      <p role="status">{message}</p>
      {rows?.length === 0 && <p>No customer reviews yet.</p>}
      {rows?.map((row) => (
        <section key={row.id} className="space-y-3 border-t pt-3 break-words">
          <h3>{row.name}</h3>
          <b>{row.rating} / 5</b>
          <p>{row.body}</p>
          {row.reply ? (
            <div>
              <b>Your response</b>
              <p>{row.reply}</p>
            </div>
          ) : (
            <form
              className="checkout"
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                setBusy(true);
                try {
                  const ok = await replyToReview(
                    row.id,
                    String(new FormData(e.currentTarget).get("reply")),
                  );
                  setMessage(
                    ok
                      ? "Response published."
                      : "Check your response or refresh the review.",
                  );
                  await reload();
                } catch {
                  setMessage(
                    "Refresh reviews to check whether your response was published.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                Public response
                <textarea
                  name="reply"
                  className="block w-full p-2 border rounded"
                  required
                  maxLength={600}
                />
              </label>
              <p>
                Responses are public and final. Keep order and contact details
                private.
              </p>
              <button className="primary" disabled={busy}>
                Publish response
              </button>
            </form>
          )}
        </section>
      ))}
    </>
  );
}
