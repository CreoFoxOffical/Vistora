import { notFound } from "next/navigation";
import { packingSlip } from "../../orders";
import { PrintReceipt } from "../../receipt/print";

export const metadata = {
  title: "Shipping label | Vistora",
  robots: { index: false, follow: false },
};

export default async function ShippingLabel({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const order = await packingSlip(id);
  if (!order) notFound();
  const [name, phone, street, city, state, pin] = order.address;
  return (
    <main className="mx-auto max-w-lg p-5 print:p-0">
      <div className="my-6 print:hidden">
        <PrintReceipt />
      </div>
      <section className="shipping-label">
        <header className="flex justify-between border-b-2 border-black pb-4">
          <b>Vistora</b>
          <b>Demo shipment</b>
        </header>
        <div className="space-y-2 my-6">
          <h1 style={{ fontSize: "17px", lineHeight: 1.3 }}>Ship to</h1>
          <address className="not-italic text-xl break-words">
            <strong>{name}</strong>
            <br />
            {street}
            <br />
            {city}, {state}
            <br />
            <b className="text-3xl tracking-widest">{pin}</b>
            <div>Phone {phone}</div>
          </address>
        </div>
        <div className="border-y py-4 space-y-2 break-all">
          <p>Order #{id}</p>
          {order.tracking && <b>Tracking {order.tracking}</b>}
        </div>
        <p className="mt-4">
          Address label only. Postage and courier booking are separate.
        </p>
      </section>
    </main>
  );
}
