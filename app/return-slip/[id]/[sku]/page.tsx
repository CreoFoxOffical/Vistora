import { notFound } from "next/navigation";
import { approvedReturnSlip } from "../../../orders";
import { PrintReceipt } from "../../../receipt/print";

export const metadata = {
  title: "Return slip | Vistora",
  robots: { index: false, follow: false },
};
export default async function ReturnSlip({
  params,
}: {
  params: Promise<{ id: string; sku: string }>;
}) {
  const { id, sku } = await params;
  const item = await approvedReturnSlip(id, Number(sku));
  if (!item) notFound();
  return (
    <main className="max-w-2xl mx-auto px-6 py-10 space-y-5 print:p-0 break-words">
      <div className="print:hidden">
        <PrintReceipt />
      </div>
      <b className="text-blue-800">Vistora</b>
      <h1 style={{ fontSize: "2rem", lineHeight: 1.2 }}>Approved return</h1>
      <p>Order #{id}</p>
      <section className="border-y py-5">
        <h2>{item.name}</h2>
        <p>
          Product #{sku} · Quantity {item.units}
        </p>
        <h3 className="mt-4">Reason for return</h3>
        <p>{item.reason}</p>
      </section>
      <p>
        Demo packing insert. This is not a shipping label. No courier pickup has
        been arranged.
      </p>
    </main>
  );
}
