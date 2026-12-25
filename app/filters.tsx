export const emptyFilters = { min: "", max: "", rating: "", available: false };
type Filters = typeof emptyFilters;
export function matchesFilters(
  item: { price: number; rating: number; reviews: number; stock: number },
  filter: Filters,
) {
  return (
    (!filter.available || item.stock > 0) &&
    (!filter.rating ||
      (item.reviews > 0 && item.rating >= Number(filter.rating))) &&
    item.price >= Number(filter.min) &&
    (!filter.max || item.price <= Number(filter.max))
  );
}

export function ProductFilters({
  filters,
  update,
  count,
}: {
  filters: Filters;
  update: (next: Filters) => void;
  count: number;
}) {
  const active = Object.values(filters).filter(Boolean).length;
  const invalid =
    filters.max !== "" && Number(filters.min) > Number(filters.max);
  return (
    <div className="mb-5">
      <details className="rounded-xl border border-slate-200">
        <summary className="cursor-pointer py-3 px-4 font-medium">
          Filters {active > 0 && "(" + active + ")"}
        </summary>
        <div className="filter-fields">
          <label>
            Minimum price (INR)
            <input
              min="0"
              type="number"
              placeholder="0"
              value={filters.min}
              onChange={(e) => update({ ...filters, min: e.target.value })}
            />
          </label>
          <label>
            Maximum price (INR)
            <input
              min="0"
              type="number"
              placeholder="Any"
              value={filters.max}
              onChange={(e) => update({ ...filters, max: e.target.value })}
            />
          </label>
          <label>
            Minimum rating
            <select
              value={filters.rating}
              onChange={(e) => update({ ...filters, rating: e.target.value })}
            >
              <option value="">All ratings</option>
              {[3, 4, 4.5].map((value) => (
                <option key={value} value={value}>
                  {value} stars and up
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={filters.available}
              onChange={(e) =>
                update({ ...filters, available: e.target.checked })
              }
            />
            In stock only
          </label>
        </div>
      </details>
      {invalid && <p role="alert">Minimum price exceeds maximum price.</p>}
      <div className="flex justify-between mt-3 text-sm">
        <p aria-live="polite">
          {count} {count === 1 ? "product" : "products"}
        </p>
        {active > 0 && (
          <button
            className="text-blue-700"
            onClick={() => update(emptyFilters)}
          >
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
