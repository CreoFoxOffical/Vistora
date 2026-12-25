import { notFound } from "next/navigation";
import { sellerPickList } from "../orders";
import { PrintReceipt } from "../receipt/print";

export const metadata = {
  title: "Pick list | Vistora",
  robots: { index: false, follow: false },
};
export default async function PickList() {
  const items = await sellerPickList();
  if (!items) notFound();
  return (
    <main className="mx-auto max-w-3xl px-5 py-10 space-y-6 print:p-0">
      <div className="flex gap-5 print:hidden">
        <a href="/pick-list">Refresh list</a>
        {items.length > 0 && <PrintReceipt />}
      </div>
      <header>
        <b>Vistora</b>
        <h1 style={{ fontSize: "2rem", lineHeight: 1.3 }}>Pick list</h1>
        <p>
          Confirmed orders awaiting packing ·{" "}
          {new Date().toLocaleString("en-IN", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "Asia/Kolkata",
          })}{" "}
          IST
        </p>
      </header>
      {items.length === 0 ? (
        <p>No orders waiting to be packed.</p>
      ) : (
        <>
          <b>
            {items.length} products ·{" "}
            {items.reduce((sum, item) => sum + item.quantity, 0)} units
          </b>
          <table className="w-full text-right">
            <thead>
              <tr>
                <th className="text-left">Product</th>
                <th>Orders</th>
                <th>Units</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr className="border-t break-inside-avoid" key={item.sku}>
                  <td className="py-4 text-left break-words">
                    <label className="flex gap-2 items-center">
                      <input
                        type="checkbox"
                        style={{ width: "18px", height: "18px" }}
                      />
                      {item.name}
                    </label>
                    <small>SKU {item.sku}</small>
                  </td>
                  <td>{item.orders}</td>
                  <td>{item.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Check off items as you collect them. Use Sales orders to mark each
            order packed. Refreshing clears checkmarks.
          </p>
        </>
      )}
    </main>
  );
}
