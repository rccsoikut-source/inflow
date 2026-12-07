import "server-only";
import { put } from "@vercel/blob";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "./env";

/**
 * Media & avatar storage.
 * When BLOB_READ_WRITE_TOKEN is set (e.g. Vercel production), uploads to @vercel/blob
 * and returns the public blob URL. Otherwise falls back to local ./uploads served via /api/media/<name>.
 */
const dir = () => path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR ?? path.join(process.cwd(), "uploads"));

export const ALLOWED = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/quicktime": "mov" } as const;
export const MAX_BYTES = 100 * 1024 * 1024;

export type UploadFolder = "media" | "avatars" | "logos";

export async function saveUpload(file: File, folder: UploadFolder = "media"): Promise<string> {
  const ext = ALLOWED[file.type as keyof typeof ALLOWED];
  if (!ext) throw new Error("Upload a JPG, PNG, WebP, MP4 or MOV file.");
  if (file.size > MAX_BYTES) throw new Error("Files can be up to 100 MB.");
  const name = `${Date.now().toString(36)}-${randomBytes(8).toString("hex")}.${ext}`;

  const blobToken = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (blobToken) {
    const blob = await put(`${folder}/${name}`, file, {
      access: "public",
      contentType: file.type,
      token: blobToken,
    });
    return blob.url;
  }

  await mkdir(dir(), { recursive: true });
  await writeFile(path.join(dir(), name), Buffer.from(await file.arrayBuffer()));
  return `${env().APP_URL.replace(/\/$/, "")}/api/media/${name}`;
}

export async function readUpload(name: string) {
  if (!/^[a-z0-9]+-[a-f0-9]{16}\.(jpg|png|webp|mp4|mov)$/.test(name)) return null;
  try {
    return await readFile(path.join(dir(), name));
  } catch {
    return null;
  }
}
