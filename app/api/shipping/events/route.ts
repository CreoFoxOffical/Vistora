import { courierEvent } from "../../../orders";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.includes("application/json"))
    return Response.json({ accepted: false }, { status: 415 });
  const content = await request.text();
  if (content.length > 4096)
    return Response.json({ accepted: false }, { status: 413 });
  let event;
  try {
    event = JSON.parse(content);
  } catch {
    return Response.json({ accepted: false }, { status: 400 });
  }
  if (!event || typeof event !== "object")
    return Response.json({ accepted: false }, { status: 400 });
  const status = await courierEvent(
    request.headers.get("authorization") ?? "",
    event.eventId,
    event.reference,
    event.status,
  );
  return Response.json({ accepted: status === 200 }, { status });
}
