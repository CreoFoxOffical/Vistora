import { notFound } from "next/navigation";
import { packingSlip } from "../../orders";
import { PrintReceipt } from "../../receipt/print";

export const metadata = {
  title: "Packing slip | Vistora",
  robots: { index: false, follow: false },
};

export default async function PackingSlip({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const order = await packingSlip(id);
  if (!order) notFound();
  const [name, phone, street, city, state, pin] = order.address;
  return (
    <main className="mx-auto max-w-2xl px-5 py-10 space-y-7 print:p-0">
      <div className="flex justify-end print:hidden">
        <PrintReceipt />
      </div>
      <header className="border-b pb-5">
        <b className="text-blue-700 text-xl">Vistora</b>
        <h1 className="text-3xl my-3">Packing slip</h1>
        <p className="break-all">Order #{order.id}</p>
        <p>{new Date(order.date).toLocaleDateString("en-IN")}</p>
        {order.tracking && (
          <p className="break-all">Tracking {order.tracking}</p>
        )}
      </header>
      <section className="space-y-2">
        <h2>Ship to</h2>
        <address className="not-italic break-words">
          <b>{name}</b>
          <br />
          {street}
          <br />
          {city}, {state} {pin}
          <br />
          Phone {phone}
        </address>
      </section>
      <section>
        <h2>Items in this shipment</h2>
        <ul>
          {order.items.map((item, i) => (
            <li
              key={i}
              className="border-b py-4 break-inside-avoid break-words"
            >
              {item}
            </li>
          ))}
        </ul>
      </section>
      {order.gift && (
        <section className="break-inside-avoid rounded-lg border p-4">
          <h2>Gift order{order.gift.wrap && " · Wrapping requested"}</h2>
          <p className="whitespace-pre-line break-words">{order.gift.note}</p>
        </section>
      )}
      <p>Demo shipment. Check quantities before packing.</p>
    </main>
  );
}
