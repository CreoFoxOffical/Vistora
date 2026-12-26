import { useEffect, useState } from "react";
import { salesCsv, salesReport } from "./orders";
import { money } from "./catalog";

export function SalesReport() {
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [days, setDays] = useState(30);
  const [version, setVersion] = useState(0);
  const [report, setReport] =
    useState<Awaited<ReturnType<typeof salesReport>>>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setError(false);
    setReport(undefined);
    salesReport(days)
      .then((data) => {
        if (active) setReport(data);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [days, version]);
  return (
    <>
      <div className="flex justify-between gap-2">
        <select
          aria-label="Order period"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          {[7, 30, 90, 0].map((n) => (
            <option key={n} value={n}>
              {n ? "Last " + n + " days" : "All time"}
            </option>
          ))}
        </select>
        <button onClick={() => setVersion((v) => v + 1)}>Refresh report</button>
      </div>
      {report && (
        <button
          disabled={exporting}
          onClick={async () => {
            setExporting(true);
            setExportError("");
            try {
              const data = await salesCsv(days);
              const url = URL.createObjectURL(
                new Blob([data], { type: "text/csv;charset=utf-8" }),
              );
              const link = document.createElement("a");
              link.href = url;
              link.download =
                "sales-" + (days ? days + "-days" : "all-time") + ".csv";
              link.click();
              setTimeout(() => URL.revokeObjectURL(url), 10000);
            } catch {
              setExportError("Could not export sales. Refresh and retry.");
            } finally {
              setExporting(false);
            }
          }}
        >
          {exporting ? "Preparing file..." : "Download sales CSV"}
        </button>
      )}
      {exportError && <p role="alert">{exportError}</p>}
      {error ? (
        <p role="alert">Could not load sales. Try refreshing.</p>
      ) : !report ? (
        <p>Loading sales…</p>
      ) : (
        <>
          <div className="rounded-2xl bg-blue-50 p-5">
            <p>Net demo sales</p>
            <strong className="text-3xl" data-testid="net-sales">
              {money(report.net)}
            </strong>
            <p>
              {report.orders} orders · {report.cancelled} cancelled
            </p>
          </div>
          <dl className="space-y-2">
            <div className="flex justify-between">
              <dt>Gross sales</dt>
              <dd>{money(report.gross)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Received returns</dt>
              <dd>{money(report.returns)}</dd>
            </div>
            {report.orders > 0 && (
              <>
                <div className="flex justify-between">
                  <dt>Average gross order</dt>
                  <dd>{money(Math.round(report.gross / report.orders))}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Unit return rate</dt>
                  <dd>
                    {((100 * report.unitsReturned) / report.unitsSold).toFixed(
                      1,
                    )}
                    % ({report.unitsReturned} of {report.unitsSold})
                  </dd>
                </div>
              </>
            )}
          </dl>
          {report.monthly.length > 0 && (
            <section className="space-y-3 rounded-xl border p-4">
              <h3>Monthly net sales</h3>
              <p className="text-xs">By order month in India, within the selected period</p>
              {report.monthly.map((period) => (
                <div key={period.month}>
                  <div className="flex justify-between gap-2 text-sm">
                    <time dateTime={period.month}>{period.month}</time>
                    <span>{period.orders} orders</span>
                    <b>{money(period.net)}</b>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-blue-600"
                      style={{ width: (100 * period.net / Math.max(1, report.net)) + "%" }} />
                  </div>
                </div>
              ))}
            </section>
          )}
          {report.lines.length ? (
            <table className="w-full text-right text-sm">
              <caption className="text-left font-bold py-3">
                Sales by product
              </caption>
              <thead>
                <tr>
                  <th className="text-left">Product</th>
                  <th>Sold</th>
                  <th>Returned</th>
                  <th>Net</th>
                </tr>
              </thead>
              <tbody>
                {report.lines.map((line, i) => (
                  <tr className="border-t" key={i}>
                    <td className="text-left py-3 break-words">{line.name}</td>
                    <td>{line.units}</td>
                    <td>{line.returned}</td>
                    <td>{money(line.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p>No sales for this period.</p>
          )}
          <p>
            Based on order date. Cancelled orders are excluded from sales.
            Returns reduce sales when received.
          </p>
          {report.missing > 0 && (
            <p>
              {report.missing} older order lines excluded because the original
              price was not recorded.
            </p>
          )}
        </>
      )}
    </>
  );
}
