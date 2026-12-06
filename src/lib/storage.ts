import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "./env";

/**
 * Local-disk media storage. Meta downloads media from a public URL when you publish,
 * so files are served from /api/media/<name>. On serverless hosts (Vercel), replace
 * these two functions with S3 / R2 / Cloudinary uploads.
 */
const dir = () => path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR ?? path.join(process.cwd(), "uploads"));

export const ALLOWED = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/quicktime": "mov" } as const;
export const MAX_BYTES = 100 * 1024 * 1024;

export async function saveUpload(file: File): Promise<string> {
  const ext = ALLOWED[file.type as keyof typeof ALLOWED];
  if (!ext) throw new Error("Upload a JPG, PNG, WebP, MP4 or MOV file.");
  if (file.size > MAX_BYTES) throw new Error("Files can be up to 100 MB.");
  await mkdir(dir(), { recursive: true });
  const name = `${Date.now().toString(36)}-${randomBytes(8).toString("hex")}.${ext}`;
  await writeFile(path.join(dir(), name), Buffer.from(await file.arrayBuffer()));
  return `${env().APP_URL}/api/media/${name}`;
}

export async function readUpload(name: string) {
  if (!/^[a-z0-9]+-[a-f0-9]{16}\.(jpg|png|webp|mp4|mov)$/.test(name)) return null;
  try {
    return await readFile(path.join(dir(), name));
  } catch {
    return null;
  }
}
