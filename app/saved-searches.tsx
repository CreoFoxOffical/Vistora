import { useState, useEffect } from "react";
import {
  saveSearch,
  savedSearches,
  deleteSearch,
  type SearchCriteria,
} from "./orders";
import { money } from "./catalog";

export function SaveSearch({ criteria }: { criteria: SearchCriteria }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="mb-4">
      <button
        className="text-blue-700"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            setMessage(await saveSearch(criteria));
          } catch {
            setMessage("Could not save this search. Try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        Save search
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
export function SearchLibrary({
  choose,
}: {
  choose: (criteria: SearchCriteria) => void;
}) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof savedSearches>>>();
  const [error, setError] = useState("");
  useEffect(() => {
    savedSearches()
      .then(setRows)
      .catch(() => setError("Unable to load saved searches."));
  }, []);
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {rows?.length === 0 && <p>No saved searches yet.</p>}
      {rows?.map(({ id, criteria }) => {
        const { query, filters, sort } = criteria;
        return (
          <section key={id} className="border-t pt-3 space-y-2 break-words">
            <button className="font-semibold" onClick={() => choose(criteria)}>
              {query}
            </button>
            <p>
              {[
                filters.min && "From " + money(Number(filters.min)),
                filters.max && "Up to " + money(Number(filters.max)),
                filters.rating && filters.rating + " stars and up",
                filters.available && "In stock",
                sort,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <button
              className="text-sm"
              aria-label={"Delete search " + query}
              onClick={async () => {
                try {
                  await deleteSearch(id);
                  setRows(await savedSearches());
                } catch {
                  setError("Could not refresh saved searches.");
                }
              }}
            >
              Delete search
            </button>
          </section>
        );
      })}
    </>
  );
}
