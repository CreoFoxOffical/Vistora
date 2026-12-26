import { useRef, useState } from "react";
import { Camera } from "lucide-react";

async function signature(file: Blob) {
  const image = await createImageBitmap(file);
  try {
    if (image.width * image.height > 25000000) throw Error("Image too large");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 16;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Image matching unavailable");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 16, 16);
    ctx.drawImage(image, 0, 0, 16, 16);
    return ctx.getImageData(0, 0, 16, 16).data;
  } finally {
    image.close();
  }
}

function distance(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  let difference = 0;
  for (let i = 0; i < a.length; i++) {
    difference += (a[i] - b[i]) ** 2;
  }
  return difference;
}

export function PhotoSearch({catalog, choose}: {
  catalog: { id: number; url: string }[];
  choose: (ids: number[]) => void;
}) {
  const upload = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function match(file: File) {
    setError("");
    if (file.size > 8000000 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPEG, PNG or WebP up to 8 MB.");
      return;
    }
    setBusy(true);
    try {
      const source = await signature(file);
      const scores: {id: number; score: number}[] = [];
      let next = 0;
      async function worker() {
        while (next < catalog.length) {
          const {id,url} = catalog[next++];
          try {
            const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
            if (!response.ok) continue;
            const image = await signature(await response.blob());
            scores.push({id, score: distance(source, image)});
          } catch {
            // A listing may have been withdrawn during comparison.
          }
        }
      }
      await Promise.all(Array.from({ length: 3 }, () => worker()));
      if (!scores.length) throw Error("No photos available");
      choose(scores.sort((a,b) => a.score - b.score).slice(0,12).map(({id}) => id));
    } catch {
      setError("Could not compare this image. Try another photo.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <input ref={upload} hidden type="file" aria-label="Choose search photo"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void match(file);
        }}/>
      <button disabled={busy} type="button" title="Find products by colour and shape on this device"
        aria-label="Search by photo" onClick={() => upload.current?.click()}>
        <Camera size={19}/>
      </button>
      {(busy || error) && (
        <small className="absolute left-4 top-full bg-white p-2" role="status">
          {busy ? "Comparing photos on this device…" : error}
        </small>
      )}
    </>
  );
}
