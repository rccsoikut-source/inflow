"use client";

import clsx from "clsx";
import { ImagePlus, Loader2, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Dialog } from "@/components/dialog";
import { Button, ChannelGlyph, Field, Input, Textarea } from "@/components/ui";
import type { Platform } from "@/db/schema";
import { deletePost, savePost, type PostState } from "./actions";

export type ComposerPost = {
  id?: string;
  body: string;
  mediaUrls: string[];
  link: string;
  channelIds: string[];
  scheduledAt: string; // local datetime
  status?: string;
  targets?: { channelName: string; platform: Platform; status: string; error: string | null; permalink: string | null }[];
};

const LIMITS: Partial<Record<Platform, number>> = { INSTAGRAM: 2200, FACEBOOK: 63206 };

export function Composer({
  open, post, channels, closeHref,
}: {
  open: boolean;
  post: ComposerPost;
  channels: { id: string; name: string; handle: string | null; platform: Platform }[];
  closeHref: string;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState<PostState, FormData>(savePost, {});
  const [body, setBody] = useState(post.body);
  const [media, setMedia] = useState<string[]>(post.mediaUrls);
  const [selected, setSelected] = useState<string[]>(post.channelIds);
  const [intent, setIntent] = useState<"draft" | "schedule" | "now">(post.scheduledAt ? "schedule" : "draft");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [urlDraft, setUrlDraft] = useState("");
  const [deleting, startDelete] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const locked = post.status === "PUBLISHED" || post.status === "PUBLISHING";

  useEffect(() => { if (state.ok) router.push(closeHref); }, [state.ok, router, closeHref]);

  const chosen = channels.filter((c) => selected.includes(c.id));
  const needsMedia = chosen.some((c) => c.platform === "INSTAGRAM") && media.length === 0;
  const limit = Math.min(...chosen.map((c) => LIMITS[c.platform] ?? Infinity), Infinity);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    setUploadError(null);
    for (const f of Array.from(files).slice(0, 10 - media.length)) {
      const fd = new FormData();
      fd.set("file", f);
      const r = await fetch("/api/media", { method: "POST", body: fd });
      const j = (await r.json()) as { url?: string; error?: string };
      if (j.url) setMedia((m) => [...m, j.url!]);
      else setUploadError(j.error ?? "Upload failed");
    }
    setUploading(false);
  }

  return (
    <Dialog open={open} onClose={() => router.push(closeHref)} title={post.id ? (locked ? "Published post" : "Edit post") : "New post"} side>
      <form action={action} className="space-y-5">
        {post.id && <input type="hidden" name="id" value={post.id} />}
        <input type="hidden" name="intent" value={intent} />

        <fieldset>
          <legend className="pb-2 text-[13px] font-medium text-ink-2">Post to</legend>
          {channels.length === 0 ? (
            <p className="text-sm text-muted">Connect a Facebook Page or Instagram account in Settings first.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {channels.map((c) => {
                const on = selected.includes(c.id);
                return (
                  <label key={c.id} className={clsx("inline-flex cursor-pointer items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm transition",
                    on ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-faint", locked && "pointer-events-none opacity-70")}>
                    <input type="checkbox" name="channelIds" value={c.id} checked={on} className="sr-only"
                      onChange={(e) => setSelected((s) => (e.target.checked ? [...s, c.id] : s.filter((x) => x !== c.id)))} />
                    <ChannelGlyph platform={c.platform} size={22} className="ring-0" />
                    {c.handle ?? c.name}
                  </label>
                );
              })}
            </div>
          )}
        </fieldset>

        <Field label="Text">
          <Textarea name="body" rows={7} value={body} onChange={(e) => setBody(e.target.value)} disabled={locked} placeholder="What do you want to share?" />
        </Field>
        <p className={clsx("-mt-3 text-right text-xs tabular", body.length > limit ? "font-semibold text-coral" : "text-muted")}>
          {body.length.toLocaleString()}{Number.isFinite(limit) && ` / ${limit.toLocaleString()}`}
        </p>

        <div>
          <p className="pb-2 text-[13px] font-medium text-ink-2">Images and video</p>
          <div className="grid grid-cols-4 gap-2">
            {media.map((url, i) => (
              <div key={url + i} className="group relative aspect-square overflow-hidden rounded-[10px] bg-sunk ring-1 ring-line-soft">
                <input type="hidden" name="mediaUrls" value={url} />
                {/\.(mp4|mov)(\?|$)/i.test(url) ? (
                  <video src={url} className="h-full w-full object-cover" muted />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={url} alt="" className="h-full w-full object-cover" />
                )}
                {!locked && (
                  <button type="button" onClick={() => setMedia((m) => m.filter((_, j) => j !== i))} aria-label="Remove"
                    className="absolute right-1 top-1 rounded-full bg-ink/70 p-1 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100">
                    <X size={13} />
                  </button>
                )}
              </div>
            ))}
            {!locked && media.length < 10 && (
              <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
                className="flex aspect-square flex-col items-center justify-center gap-1 rounded-[10px] border border-dashed border-line text-xs text-muted hover:border-jade hover:text-jade">
                {uploading ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={18} />}
                {uploading ? "Uploading" : "Upload"}
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" multiple hidden onChange={(e) => upload(e.target.files)} />
          {!locked && (
            <div className="mt-2 flex gap-2">
              <Input value={urlDraft} onChange={(e) => setUrlDraft(e.target.value)} placeholder="Or paste an image URL" className="h-8 text-[13px]" />
              <Button type="button" size="sm" disabled={!urlDraft} onClick={() => { setMedia((m) => [...m, urlDraft.trim()]); setUrlDraft(""); }}>Add</Button>
            </div>
          )}
          {uploadError && <p className="mt-1 text-xs text-coral">{uploadError}</p>}
          {needsMedia && <p className="mt-1.5 text-xs text-[#8a5e00]">Instagram needs at least one image or video.</p>}
        </div>

        <Field label="Link (optional)" hint="Facebook shows a preview card. On Instagram it's added to the caption.">
          <Input name="link" type="url" defaultValue={post.link} disabled={locked} placeholder="https://" />
        </Field>

        {post.targets && post.targets.length > 0 && post.status !== "DRAFT" && post.status !== "SCHEDULED" && (
          <ul className="space-y-1.5 rounded-[10px] bg-sunk p-3 text-sm">
            {post.targets.map((t) => (
              <li key={t.channelName + t.platform} className="flex items-start gap-2">
                <ChannelGlyph platform={t.platform} size={16} className="mt-0.5 ring-0" />
                <span className="flex-1">
                  {t.channelName}: <b className={t.status === "FAILED" ? "text-coral" : "text-jade"}>{t.status === "PUBLISHED" ? "published" : t.status.toLowerCase()}</b>
                  {t.error && <span className="block text-xs text-coral">{t.error}</span>}
                </span>
                {t.permalink && <a href={t.permalink} target="_blank" rel="noreferrer" className="text-xs text-jade underline">View</a>}
              </li>
            ))}
          </ul>
        )}

        {!locked && (
          <fieldset className="space-y-3 border-t border-line-soft pt-5">
            <legend className="sr-only">When</legend>
            <div className="grid grid-cols-3 gap-1 rounded-[10px] bg-sunk p-1" role="radiogroup">
              {(["draft", "schedule", "now"] as const).map((i) => (
                <button key={i} type="button" role="radio" aria-checked={intent === i} onClick={() => setIntent(i)}
                  className={clsx("h-8 rounded-[7px] text-[13px] font-medium", intent === i ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink")}>
                  {i === "draft" ? "Save as draft" : i === "schedule" ? "Schedule" : "Publish now"}
                </button>
              ))}
            </div>
            {intent === "schedule" && (
              <Field label="Date and time" hint="Shown in your team's timezone.">
                <Input name="scheduledAt" type="datetime-local" defaultValue={post.scheduledAt} required />
              </Field>
            )}
          </fieldset>
        )}

        {state.error && <p role="alert" className="rounded-lg bg-coral-wash px-3 py-2 text-sm text-[#b23a17]">{state.error}</p>}

        <div className="flex items-center gap-2 pb-2">
          {post.id && post.status !== "PUBLISHING" && (
            <Button type="button" variant="danger" disabled={deleting} onClick={() => startDelete(async () => { await deletePost(post.id!); router.push(closeHref); })}>
              <Trash2 size={15} /> {deleting ? "Deleting…" : "Delete"}
            </Button>
          )}
          {!locked && (
            <Button variant="primary" className="ml-auto" disabled={pending || uploading || selected.length === 0 || needsMedia}>
              {pending ? "Working…" : intent === "draft" ? "Save draft" : intent === "schedule" ? "Schedule post" : "Publish now"}
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
