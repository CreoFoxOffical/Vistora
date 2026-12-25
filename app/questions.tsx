import { useEffect, useState } from "react";
import { listingQuestions, askProduct, answerProduct } from "./orders";

export function Questions({
  sku,
  signedIn,
}: {
  sku?: number;
  signedIn?: boolean;
}) {
  const seller = sku === undefined;
  const [rows, setRows] =
    useState<Awaited<ReturnType<typeof listingQuestions>>>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function load() {
    const fresh = await listingQuestions(sku);
    setRows(fresh);
  }
  useEffect(() => {
    load().catch(() => setMessage("Questions unavailable. Try refreshing."));
  }, [sku]);
  function editor(id?: number) {
    return (
      <form
        className="checkout"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          if (busy) return;
          setBusy(true);
          try {
            const body = String(new FormData(form).get("body"));
            const error =
              id === undefined
                ? await askProduct(sku!, body)
                : await answerProduct(id, body);
            if (!error) form.reset();
            setMessage(
              error || (seller ? "Answer published." : "Question published."),
            );
            await load();
          } catch {
            setMessage(
              "Could not confirm publication. Refresh questions before retrying.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          {seller ? "Seller answer" : "Ask a question"}
          <textarea
            name="body"
            className="block w-full border rounded-lg p-2"
            maxLength={seller ? 800 : 400}
            required
          />
        </label>
        <p>Public post. Leave out personal and order details.</p>
        <button className="primary" disabled={busy}>
          {seller ? "Publish answer" : "Post question"}
        </button>
      </form>
    );
  }
  return (
    <section className="space-y-3 border-t pt-4">
      <h3>{seller ? "Product questions" : "Questions and answers"}</h3>
      <button
        disabled={busy}
        onClick={() => {
          setMessage("");
          load().catch(() => setMessage("Could not refresh questions."));
        }}
      >
        Refresh questions
      </button>
      {!seller &&
        (signedIn ? (
          editor()
        ) : (
          <p>Sign in with a verified email to ask a question.</p>
        ))}
      <p role="status">{message}</p>
      {rows?.length === 0 && <p>No questions yet.</p>}
      {rows?.map((row) => (
        <div key={row.id} className="border-t pt-3 space-y-2 break-words">
          {seller && <small>{row.product}</small>}
          <b className="block">{row.question}</b>
          {row.answer ? (
            <div>
              <b>Seller answer</b>
              <p>{row.answer}</p>
            </div>
          ) : seller ? (
            editor(row.id)
          ) : (
            <p>Awaiting seller reply</p>
          )}
        </div>
      ))}
    </section>
  );
}
