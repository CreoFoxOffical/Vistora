import { listingPhoto } from "../../orders";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const photo = /^[0-9]+$/.test(id) ? await listingPhoto(Number(id)) : null;
  if (!photo) return new Response(null, { status: 404 });
  return new Response(photo, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
