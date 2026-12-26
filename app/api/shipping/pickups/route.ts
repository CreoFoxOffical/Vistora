import { confirmPickup, pickupRequests } from "../../../orders";

export const runtime = "nodejs";

function reply(status: number, body: object = { accepted: status === 200 }) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET(request: Request) {
  const after = new URL(request.url).searchParams.get("after") ?? "0";
  const result = await pickupRequests(
    request.headers.get("authorization") ?? "",
    Number(after),
  );
  return reply(result.status, { jobs: result.jobs });
}

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.includes("application/json"))
    return reply(415);
  const body = await request.text();
  if (body.length > 2048) return reply(413);
  let event;
  try {
    event = JSON.parse(body);
  } catch {
    return reply(400);
  }
  if (!event || typeof event !== "object") return reply(400);
  return reply(await confirmPickup(
    request.headers.get("authorization") ?? "",
    event.revision,
    event.reference,
    event.carrier ?? "",
    event.waybill ?? "",
  ));
}
