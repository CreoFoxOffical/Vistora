import { notFound } from "next/navigation";
import { orderReceipt } from "../../orders";
import { money } from "../../catalog";
import { PrintReceipt } from "../print";

export const metadata = {
  title: "Order receipt | Vistora",
  robots: { index: false, follow: false },
};

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const order = await orderReceipt(id);
  if (!order) notFound();
  const discount = order.discount ?? 0;
  const fee = order.delivery?.fee ?? 0;
  const subtotal = order.total + discount - fee;
  return (
    <main className="mx-auto max-w-2xl px-5 py-10 space-y-7 print:p-0">
      <div className="flex items-center justify-between print:hidden">
        <a href="/">Back to store</a>
        <PrintReceipt />
      </div>
      <header className="border-b pb-5">
        <b className="text-blue-700 text-xl">Vistora</b>
        <h1 style={{ fontSize: "2rem", margin: "12px 0", lineHeight: 1.2 }}>
          Order receipt
        </h1>
        <p className="break-all">Order #{order.id}</p>
        <p>
          {new Date(order.date).toLocaleString("en-IN", {
            dateStyle: "long",
            timeStyle: "short",
          })}
        </p>
        {order.cancelledAt && (
          <strong className="block text-red-700">
            Cancelled on{" "}
            {new Date(order.cancelledAt).toLocaleDateString("en-IN")}
          </strong>
        )}
      </header>
      <table className="w-full text-right text-sm">
        <thead>
          <tr>
            <th className="text-left">Item</th>
            <th>Qty</th>
            <th>Unit price</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item, i) => {
            const line = order.lines?.[i];
            return line ? (
              <tr className="border-b break-inside-avoid" key={i}>
                <td className="py-4 text-left break-words">
                  {item.replace(/^\d+\s+×\s+/, "")}
                </td>
                <td>{line.quantity}</td>
                <td>{money(line.price)}</td>
                <td>{money(line.price * line.quantity)}</td>
              </tr>
            ) : (
              <tr key={i}>
                <td className="text-left py-3" colSpan={4}>
                  {item}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!order.lines && (
        <p>Individual prices were not recorded for this order.</p>
      )}
      <dl className="space-y-3 break-inside-avoid">
        <div className="flex justify-between">
          <dt>Items before discounts</dt>
          <dd>{money(subtotal)}</dd>
        </div>
        {discount > 0 && (
          <div className="flex justify-between text-green-800">
            <dt>Coupon {order.coupon}</dt>
            <dd>-{money(discount)}</dd>
          </div>
        )}
        {order.delivery && (
          <div className="flex justify-between">
            <dt>{order.delivery.method} delivery</dt>
            <dd>{money(fee)}</dd>
          </div>
        )}
        <div className="flex justify-between border-t pt-4 text-xl font-bold">
          <dt>Order total</dt>
          <dd>{money(order.total)}</dd>
        </div>
      </dl>
      <p>
        Unit prices include any discounts. This demo receipt records the
        original order. No payment was collected.
      </p>
    </main>
  );
}
