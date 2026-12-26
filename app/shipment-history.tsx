export function ShipmentHistory({
  events,
}: {
  events: { label: string; at: string }[];
}) {
  return (
    <ol className="mt-3 space-y-3 border-l-2 border-blue-200 pl-4">
      {events.map((event, index) => (
        <li key={index} className="break-words">
          <span className="block">{event.label}</span>
          <time dateTime={event.at} className="text-sm text-slate-600">
            {new Date(event.at).toLocaleString("en-IN", {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: "Asia/Kolkata",
            })}{" "}
            IST
          </time>
        </li>
      ))}
    </ol>
  );
}
