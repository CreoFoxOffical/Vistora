"use client";
export function PrintReceipt() {
  return (
    <button
      type="button"
      className="primary print:hidden"
      onClick={() => window.print()}
    >
      Print or save PDF
    </button>
  );
}
