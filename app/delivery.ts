export function deliveryOptions(pin: string, subtotal: number) {
  if (!/^[1-9][0-9]{5}$/.test(pin)) return [];
  const standard = {
    method: "Standard",
    fee: subtotal >= 999 ? 0 : 59,
    estimate: pin.startsWith("9") ? "6-9 days" : "3-5 days",
  };
  if (pin.startsWith("9")) return [standard];
  return [standard, { method: "Express", fee: 129, estimate: "1-2 days" }];
}
