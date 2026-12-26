export type Zone = {
  prefix: string;
  standard: number;
  threshold: number;
  express: number;
  days: number;
  enabled: boolean;
};
export function deliveryOptions(
  pin: string,
  subtotal: number,
  zones: Zone[] = [],
  member = false,
) {
  if (!/^[1-9][0-9]{5}$/.test(pin)) return [];
  const zone = zones.find((r) => pin.startsWith(r.prefix));
  if (zone) {
    if (!zone.enabled) return [];
    const normal = {
      method: "Standard",
      fee: member || subtotal >= zone.threshold ? 0 : zone.standard,
      estimate: zone.days + "-" + (zone.days + 2) + " days",
    };
    return zone.express < 0
      ? [normal]
      : [
          normal,
          { method: "Express", fee: zone.express, estimate: "1-2 days" },
        ];
  }
  const standard = {
    method: "Standard",
    fee: member || subtotal >= 999 ? 0 : 59,
    estimate: pin.startsWith("9") ? "6-9 days" : "3-5 days",
  };
  if (pin.startsWith("9")) return [standard];
  return [standard, { method: "Express", fee: 129, estimate: "1-2 days" }];
}
