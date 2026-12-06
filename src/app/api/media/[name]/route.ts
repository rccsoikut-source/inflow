import { NextResponse } from "next/server";
import { readUpload } from "@/lib/storage";

const types: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4", mov: "video/quicktime" };

/** Public on purpose: Meta fetches media from here when publishing. Names are unguessable. */
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const buf = await readUpload(name);
  if (!buf) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(buf), {
    headers: { "Content-Type": types[name.split(".").pop()!]!, "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
