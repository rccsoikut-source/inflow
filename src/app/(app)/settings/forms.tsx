"use client";

import { ArrowDown, ArrowUp, Camera, Loader2, Plus, RefreshCw, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Logo } from "@/components/logo";
import { Avatar, Button, Field, Input, Select, Textarea, cx } from "@/components/ui";

async function uploadImageFile(file: File, folder: "avatars" | "logos"): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("folder", folder);
  const res = await fetch("/api/media", { method: "POST", body: fd });
  const data = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !data.url) throw new Error(data.error || "Upload failed");
  return data.url;
}
import {
  type CustomerTagConfig,
  type InboxTabConfig,
  type Language,
  type TagColor,
  TAG_COLOR_CLASSES,
  translations,
} from "@/lib/i18n";
import {
  CALL_STATUS_BADGE_MAP,
  DEFAULT_WORKSPACE_CONFIG,
  type CallStatusTone,
  type WorkspaceConfig,
} from "@/lib/workspace-types";
import {
  addQuickReply, addTeammate, changeOwnPassword, connectWhatsApp, deleteQuickReply, deleteStage, disconnectChannel,
  moveStage, resetPassword, resetWorkspaceSettings, saveStage, syncNow, updateCustomTabs, updateLanguage, updateOwnProfile, updateTeammate, updateWorkspaceSettings, type State,
} from "./actions";

function Msg({ s }: { s: State }) {
  if (s.error) return <p role="alert" className="text-sm text-coral">{s.error}</p>;
  if (s.ok) return <p aria-live="polite" className="text-sm text-jade">{s.ok}</p>;
  return null;
}

function useResetOnOk(s: State) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (s.ok) ref.current?.reset(); }, [s]);
  return ref;
}

export function WhatsAppForm() {
  const [s, action, pending] = useActionState<State, FormData>(connectWhatsApp, {});
  const ref = useResetOnOk(s);
  return (
    <form ref={ref} action={action} className="grid gap-3 sm:grid-cols-2">
      <Field label="Phone number ID"><Input name="phoneNumberId" inputMode="numeric" required /></Field>
      <Field label="WhatsApp Business Account ID"><Input name="wabaId" inputMode="numeric" required /></Field>
      <Field label="Permanent access token" hint="Create a System User in Meta Business Settings with whatsapp_business_messaging and whatsapp_business_management." className="sm:col-span-2">
        <Input name="token" type="password" autoComplete="off" required />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button variant="primary" disabled={pending}>{pending ? "Checking with Meta…" : "Connect WhatsApp number"}</Button>
        <Msg s={s} />
      </div>
    </form>
  );
}

export function ChannelActions({ id, canAdmin }: { id: string; canAdmin: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<State>({});
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="flex items-center gap-1.5">
      {msg.error || msg.ok ? <span className={`max-w-[220px] truncate text-xs ${msg.error ? "text-coral" : "text-jade"}`} title={msg.error ?? msg.ok}>{msg.error ?? msg.ok}</span> : null}
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => start(async () => setMsg(await syncNow(id)))} title="Sync stats now">
        <RefreshCw size={14} className={pending ? "animate-spin" : ""} />
      </Button>
      {canAdmin && (confirm ? (
        <>
          <Button size="sm" variant="danger" onClick={() => start(() => disconnectChannel(id))}>Disconnect</Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>Keep</Button>
        </>
      ) : (
        <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}>Disconnect</Button>
      ))}
    </div>
  );
}

export function AddTeammateForm() {
  const [s, action, pending] = useActionState<State, FormData>(addTeammate, {});
  const ref = useResetOnOk(s);
  return (
    <form ref={ref} action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_140px_1fr_auto] sm:items-end">
      <Field label="Name"><Input name="name" required /></Field>
      <Field label="Email"><Input name="email" type="email" required /></Field>
      <Field label="Role">
        <Select name="role" defaultValue="AGENT"><option value="AGENT">Agent</option><option value="MANAGER">Manager</option><option value="ADMIN">Admin</option></Select>
      </Field>
      <Field label="Temporary password"><Input name="password" type="text" minLength={10} required autoComplete="off" /></Field>
      <Button variant="primary" disabled={pending}>Add</Button>
      <div className="sm:col-span-5"><Msg s={s} /></div>
    </form>
  );
}

export function TeammateControls({ id, role, active, isMe }: { id: string; role: "ADMIN" | "MANAGER" | "AGENT"; active: boolean; isMe: boolean }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [pw, setPw] = useState<string | null>(null);
  const run = (fn: () => Promise<unknown>) => start(async () => { try { setErr(null); await fn(); } catch (e) { setErr((e as Error).message); } });
  return (
    <div className="flex flex-wrap items-center justify-end gap-2" aria-busy={pending}>
      <Select value={role} onChange={(e) => run(() => updateTeammate(id, { role: e.target.value as typeof role }))} className="h-8 w-32 text-[13px]" aria-label="Role">
        <option value="AGENT">Agent</option><option value="MANAGER">Manager</option><option value="ADMIN">Admin</option>
      </Select>
      {pw === null ? (
        <Button size="sm" variant="ghost" onClick={() => setPw("")}>Reset password</Button>
      ) : (
        <span className="flex gap-1">
          <Input value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password" className="h-8 w-36 text-[13px]" autoFocus />
          <Button size="sm" onClick={() => run(async () => { const r = await resetPassword(id, pw); if (r.error) throw new Error(r.error); setPw(null); })}>Set</Button>
        </span>
      )}
      {!isMe && (
        <Button size="sm" variant={active ? "ghost" : "secondary"} onClick={() => run(() => updateTeammate(id, { active: !active }))}>
          {active ? "Deactivate" : "Reactivate"}
        </Button>
      )}
      {err && <span className="w-full text-right text-xs text-coral">{err}</span>}
    </div>
  );
}

export function StageRow({ stage, first, last }: { stage: { id: string; name: string; color: string; kind: string }; first: boolean; last: boolean }) {
  const [s, action, pending] = useActionState<State, FormData>(saveStage, {});
  const [del, startDel] = useTransition();
  const [delMsg, setDelMsg] = useState<State>({});
  const [, startMove] = useTransition();
  const open = stage.kind === "OPEN";
  return (
    <li className="py-2.5">
      <form action={action} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={stage.id} />
        <input type="color" name="color" defaultValue={stage.color} className="h-8 w-8 cursor-pointer rounded-md border border-line bg-surface p-0.5" aria-label="Stage colour" />
        <Input name="name" defaultValue={stage.name} className="h-8 max-w-[240px] flex-1" aria-label="Stage name" />
        {!open && <span className="text-xs text-muted">{stage.kind === "WON" ? "Counts as won" : "Counts as lost"}</span>}
        <Button size="sm" disabled={pending}>Save</Button>
        {open && (
          <span className="ml-auto flex gap-0.5">
            <Button type="button" size="sm" variant="ghost" disabled={first} onClick={() => startMove(() => moveStage(stage.id, -1))} aria-label="Move up"><ArrowUp size={14} /></Button>
            <Button type="button" size="sm" variant="ghost" disabled={last} onClick={() => startMove(() => moveStage(stage.id, 1))} aria-label="Move down"><ArrowDown size={14} /></Button>
            <Button type="button" size="sm" variant="ghost" disabled={del} onClick={() => startDel(async () => setDelMsg(await deleteStage(stage.id)))} aria-label="Remove stage"><Trash2 size={14} /></Button>
          </span>
        )}
      </form>
      <Msg s={delMsg.error ? delMsg : s} />
    </li>
  );
}

export function NewStageForm() {
  const [s, action, pending] = useActionState<State, FormData>(saveStage, {});
  const ref = useResetOnOk(s);
  return (
    <form ref={ref} action={action} className="flex flex-wrap items-center gap-2 pt-3">
      <input type="color" name="color" defaultValue="#3b5bdb" className="h-8 w-8 cursor-pointer rounded-md border border-line bg-surface p-0.5" aria-label="Stage colour" />
      <Input name="name" placeholder="New stage name" className="h-8 max-w-[240px] flex-1" required />
      <Button size="sm" variant="primary" disabled={pending}>Add stage</Button>
      <Msg s={s} />
    </form>
  );
}

export function QuickReplyForm() {
  const [s, action, pending] = useActionState<State, FormData>(addQuickReply, {});
  const ref = useResetOnOk(s);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <Field label="Shortcut" hint="Type /shortcut in the inbox to insert it."><Input name="shortcut" placeholder="delivery" className="max-w-[220px]" required /></Field>
      <Field label="Reply"><Textarea name="body" rows={3} required /></Field>
      <div className="flex items-center gap-3"><Button variant="primary" disabled={pending}>Save reply</Button><Msg s={s} /></div>
    </form>
  );
}

export function DeleteReply({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return <Button size="sm" variant="ghost" disabled={pending} onClick={() => start(() => deleteQuickReply(id))} aria-label="Delete saved reply"><Trash2 size={14} /></Button>;
}

export function PasswordForm() {
  const [s, action, pending] = useActionState<State, FormData>(changeOwnPassword, {});
  const ref = useResetOnOk(s);
  return (
    <form ref={ref} action={action} className="max-w-sm space-y-3">
      <Field label="Current password"><Input name="current" type="password" autoComplete="current-password" required /></Field>
      <Field label="New password" hint="At least 10 characters."><Input name="next" type="password" autoComplete="new-password" minLength={10} required /></Field>
      <div className="flex items-center gap-3"><Button variant="primary" disabled={pending}>Change password</Button><Msg s={s} /></div>
    </form>
  );
}

// ─── Language & Custom Tabs Forms ──────────────────────────────────────

export function LanguagePreferencesForm({ currentLang }: { currentLang: Language }) {
  const [lang, setLang] = useState<Language>(currentLang);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<State>({});

  const handleSave = () => {
    start(async () => {
      const res = await updateLanguage(lang);
      setMsg(res);
    });
  };

  const t = translations[lang];

  return (
    <div className="space-y-5 max-w-lg">
      <div>
        <label className="text-sm font-semibold text-ink block mb-1">
          {t.language_label}
        </label>
        <p className="text-xs text-muted mb-3">{t.language_desc}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setLang("en")}
            className={cx(
              "flex flex-col items-start p-3.5 rounded-[var(--radius-control)] border text-left transition",
              lang === "en"
                ? "border-jade bg-jade/10 ring-2 ring-jade/30"
                : "border-line bg-surface hover:bg-canvas"
            )}
          >
            <span className="font-semibold text-sm text-ink">English</span>
            <span className="text-xs text-muted mt-0.5">Default interface language</span>
          </button>

          <button
            type="button"
            onClick={() => setLang("bn")}
            className={cx(
              "flex flex-col items-start p-3.5 rounded-[var(--radius-control)] border text-left transition",
              lang === "bn"
                ? "border-jade bg-jade/10 ring-2 ring-jade/30"
                : "border-line bg-surface hover:bg-canvas"
            )}
          >
            <span className="font-semibold text-sm text-ink">বাংলা (Bengali)</span>
            <span className="text-xs text-muted mt-0.5">বাংলা ভাষা নির্বাচন করুন</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3 pt-2">
        <Button variant="primary" disabled={pending} onClick={handleSave}>
          {pending ? (lang === "bn" ? "সংরক্ষণ হচ্ছে…" : "Saving…") : t.save_preferences}
        </Button>
        <Msg s={msg} />
      </div>
    </div>
  );
}

export function CustomTabsForm({
  initialInboxTabs,
  initialCustomerTags,
  lang,
}: {
  initialInboxTabs: InboxTabConfig[];
  initialCustomerTags: CustomerTagConfig[];
  lang: Language;
}) {
  const [inboxTabs, setInboxTabs] = useState<InboxTabConfig[]>(initialInboxTabs);
  const [customerTags, setCustomerTags] = useState<CustomerTagConfig[]>(initialCustomerTags);
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState<TagColor>("jade");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<State>({});

  const t = translations[lang];

  const handleSave = () => {
    start(async () => {
      const res = await updateCustomTabs({ inboxTabs, customerTags });
      setMsg(res);
    });
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTagName.trim();
    if (!clean || customerTags.some((c) => c.id.toLowerCase() === clean.toLowerCase())) return;
    const newTag: CustomerTagConfig = {
      id: clean,
      labelEn: clean,
      labelBn: clean,
      color: newTagColor,
      visible: true,
    };
    setCustomerTags([...customerTags, newTag]);
    setNewTagName("");
  };

  const handleDeleteTag = (id: string) => {
    setCustomerTags(customerTags.filter((x) => x.id !== id));
  };

  const toggleTagVisibility = (id: string) => {
    setCustomerTags(
      customerTags.map((x) => (x.id === id ? { ...x, visible: !x.visible } : x))
    );
  };

  const toggleInboxTabVisibility = (id: string) => {
    setInboxTabs(
      inboxTabs.map((x) => (x.id === id ? { ...x, visible: !x.visible } : x))
    );
  };

  const updateInboxTabLabel = (id: string, field: "labelEn" | "labelBn", value: string) => {
    setInboxTabs(
      inboxTabs.map((x) => (x.id === id ? { ...x, [field]: value } : x))
    );
  };

  const updateCustomerTagColor = (id: string, color: TagColor) => {
    setCustomerTags(
      customerTags.map((x) => (x.id === id ? { ...x, color } : x))
    );
  };

  const colorsList: TagColor[] = ["jade", "amber", "sky", "coral", "violet", "slate"];

  return (
    <div className="space-y-8">
      {/* 1. Inbox Tabs Customization */}
      <div>
        <h3 className="text-base font-semibold text-ink mb-1">
          {t.inbox_tabs_header}
        </h3>
        <p className="text-xs text-muted mb-4">
          {lang === "bn"
            ? "ইনবক্সের ভিউ ট্যাবগুলোর নাম এবং দৃশ্যমানতা পরিবর্তন করুন।"
            : "Customize labels and visibility of the main inbox view tabs."}
        </p>

        <div className="rounded-[var(--radius-card)] border border-line-soft bg-surface divide-y divide-line-soft">
          {inboxTabs.map((tab) => (
            <div key={tab.id} className="p-3.5 flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={tab.visible}
                  onChange={() => toggleInboxTabVisibility(tab.id)}
                  className="rounded text-jade focus:ring-jade/20"
                />
                <span className="text-xs font-semibold text-ink-2 w-20">{tab.id}</span>
              </label>

              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] text-muted block mb-0.5">English Label:</span>
                  <Input
                    value={tab.labelEn}
                    onChange={(e) => updateInboxTabLabel(tab.id, "labelEn", e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-muted block mb-0.5">বাংলা লেবেল:</span>
                  <Input
                    value={tab.labelBn}
                    onChange={(e) => updateInboxTabLabel(tab.id, "labelBn", e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Customer Tags & Category Customization */}
      <div>
        <h3 className="text-base font-semibold text-ink mb-1">
          {t.customer_tags_header}
        </h3>
        <p className="text-xs text-muted mb-4">
          {lang === "bn"
            ? "কাস্টমার ক্যাটাগরি ও সেগমেন্টের নাম, রং ও দৃশ্যমানতা নিজের মত পরিবর্তন বা নতুন ট্যাগ যোগ করুন।"
            : "Configure customer category tags: create custom tags, select colors, and manage visibility."}
        </p>

        <div className="rounded-[var(--radius-card)] border border-line-soft bg-surface divide-y divide-line-soft mb-4">
          {customerTags.map((tag) => {
            const colorCls = TAG_COLOR_CLASSES[tag.color] ?? TAG_COLOR_CLASSES.jade;
            return (
              <div key={tag.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={tag.visible}
                    onChange={() => toggleTagVisibility(tag.id)}
                    className="rounded text-jade focus:ring-jade/20"
                  />
                  <span className={cx("rounded px-2.5 py-1 text-xs font-semibold", colorCls.badge)}>
                    {lang === "bn" ? tag.labelBn || tag.id : tag.labelEn || tag.id}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-muted mr-1">{t.tag_color}:</span>
                    {colorsList.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => updateCustomerTagColor(tag.id, c)}
                        className={cx(
                          "h-5 w-5 rounded-full border transition",
                          c === "jade" ? "bg-jade" : c === "amber" ? "bg-amber" : c === "sky" ? "bg-sky-500" : c === "coral" ? "bg-coral" : c === "violet" ? "bg-purple-600" : "bg-slate-600",
                          tag.color === c ? "ring-2 ring-offset-1 ring-ink" : "opacity-60 hover:opacity-100"
                        )}
                        title={c}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteTag(tag.id)}
                    className="p-1 rounded text-muted hover:text-coral hover:bg-coral-wash transition"
                    title="Delete tag"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add New Category Tag Form */}
        <form onSubmit={handleAddTag} className="rounded-[var(--radius-control)] border border-line-soft bg-sunk/40 p-3.5 flex flex-wrap items-center gap-3">
          <Input
            value={newTagName}
            onChange={(e) => setNewTagName(e.target.value)}
            placeholder={lang === "bn" ? "নতুন ক্যাটাগরি নাম (যেমন VIP, Wholesale)…" : "New tag name (e.g. VIP, Wholesale)…"}
            className="h-8 max-w-[240px] text-xs flex-1"
          />

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-muted">{t.tag_color}:</span>
            {colorsList.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setNewTagColor(c)}
                className={cx(
                  "h-5 w-5 rounded-full border transition",
                  c === "jade" ? "bg-jade" : c === "amber" ? "bg-amber" : c === "sky" ? "bg-sky-500" : c === "coral" ? "bg-coral" : c === "violet" ? "bg-purple-600" : "bg-slate-600",
                  newTagColor === c ? "ring-2 ring-offset-1 ring-ink" : "opacity-60 hover:opacity-100"
                )}
                title={c}
              />
            ))}
          </div>

          <Button size="sm" variant="secondary" type="submit" disabled={!newTagName.trim()}>
            <Plus size={14} />
            <span>{t.add_new_tag}</span>
          </Button>
        </form>
      </div>

      {/* Save Button */}
      <div className="flex items-center gap-3 pt-3 border-t border-line-soft">
        <Button variant="primary" disabled={pending} onClick={handleSave}>
          {pending ? (lang === "bn" ? "সংরক্ষণ হচ্ছে…" : "Saving…") : (lang === "bn" ? "সব পরিবর্তন সংরক্ষণ করুন" : "Save All Changes")}
        </Button>
        <Msg s={msg} />
      </div>
    </div>
  );
}

// ─── User Profile Editor ───────────────────────────────────────────────

export function ProfileForm({
  initial,
  lang = "en",
}: {
  initial: {
    name: string;
    email: string;
    phone: string;
    jobTitle: string;
    avatarUrl: string;
  };
  lang?: Language;
}) {
  const isBn = lang === "bn";
  const [name, setName] = useState(initial.name);
  const [avatarUrl, setAvatarUrl] = useState(initial.avatarUrl);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [state, action, pending] = useActionState<State, FormData>(updateOwnProfile, {});
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const url = await uploadImageFile(file, "avatars");
      setAvatarUrl(url);
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  return (
    <form action={action} className="space-y-5 max-w-xl">
      <input type="hidden" name="avatarUrl" value={avatarUrl} />

      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={name || initial.name} src={avatarUrl || null} size={64} />
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFile}
              className="hidden"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              {uploading ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
              <span>{isBn ? "ছবি পরিবর্তন করুন" : "Upload photo"}</span>
            </Button>
            {avatarUrl && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setAvatarUrl("")}
              >
                {isBn ? "ছবি সরান" : "Remove"}
              </Button>
            )}
          </div>
          <p className="text-xs text-muted">
            {isBn ? "JPG, PNG বা WebP ফরম্যাটের ছবি আপলোড করতে পারবেন।" : "JPG, PNG, or WebP up to 100 MB."}
          </p>
          {uploadError && <p className="text-xs text-coral">{uploadError}</p>}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={isBn ? "পূর্ণ নাম" : "Full Name"}>
          <Input
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </Field>
        <Field label={isBn ? "ইমেইল" : "Email Address"}>
          <Input name="email" type="email" defaultValue={initial.email} required />
        </Field>
        <Field label={isBn ? "ফোন নাম্বার" : "Phone Number"}>
          <Input name="phone" type="tel" defaultValue={initial.phone} placeholder="017xxxxxxxx" />
        </Field>
        <Field label={isBn ? "পদবী / ডেজিগনেশন" : "Job Title / Designation"}>
          <Input
            name="jobTitle"
            defaultValue={initial.jobTitle}
            placeholder={isBn ? "যেমন: এডমিশন কাউন্সেলর" : "e.g. Admission Counselor"}
          />
        </Field>
      </div>

      <div className="flex items-center gap-3 pt-1">
        <Button variant="primary" disabled={pending || uploading}>
          {pending ? (isBn ? "সংরক্ষণ হচ্ছে…" : "Saving…") : isBn ? "প্রোফাইল সেভ করুন" : "Save Profile"}
        </Button>
        <Msg s={state} />
      </div>
    </form>
  );
}

// ─── Admin Workspace Customization Form ────────────────────────────────

export function WorkspaceCustomizationForm({
  initialConfig,
  lang = "en",
}: {
  initialConfig: WorkspaceConfig;
  lang?: Language;
}) {
  const router = useRouter();
  const isBn = lang === "bn";
  const [config, setConfig] = useState<WorkspaceConfig>(initialConfig);
  const [pending, start] = useTransition();
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [msg, setMsg] = useState<State>({});
  const logoInputRef = useRef<HTMLInputElement>(null);

  const persistConfig = (nextConfig: WorkspaceConfig) => {
    start(async () => {
      const res = await updateWorkspaceSettings(nextConfig);
      setMsg(res);
      if (res.ok) router.refresh();
    });
  };

  const handleSave = () => {
    persistConfig(config);
  };

  const handleReset = () => {
    start(async () => {
      const res = await resetWorkspaceSettings();
      if (res.ok) {
        setConfig(DEFAULT_WORKSPACE_CONFIG);
        router.refresh();
      }
      setMsg(res);
    });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setLogoError(null);
    try {
      const url = await uploadImageFile(file, "logos");
      const nextConfig = { ...config, logoUrl: url };
      setConfig(nextConfig);
      persistConfig(nextConfig);
    } catch (err) {
      setLogoError((err as Error).message);
    } finally {
      setUploadingLogo(false);
      e.target.value = "";
    }
  };

  const handleRemoveLogo = () => {
    const nextConfig = { ...config, logoUrl: null };
    setConfig(nextConfig);
    persistConfig(nextConfig);
  };

  const toggleSource = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      leadSources: prev.leadSources.map((s) =>
        s.id === id ? { ...s, enabled: !s.enabled } : s,
      ),
    }));
  };

  const updateSourceLabel = (id: string, field: "labelEn" | "labelBn", val: string) => {
    setConfig((prev) => ({
      ...prev,
      leadSources: prev.leadSources.map((s) =>
        s.id === id ? { ...s, [field]: val } : s,
      ),
    }));
  };

  return (
    <div className="space-y-8">
      {/* White-Label Branding Card */}
      <div className="rounded-[var(--radius-card)] border border-line-soft bg-sunk/40 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-ink">
              {isBn ? "ব্র্যান্ডিং ও লোগো (Branding)" : "Branding"}
            </h3>
            <p className="text-xs text-muted mt-0.5">
              {isBn
                ? "কাস্টম ওয়ার্কস্পেস নাম ও লোগো সেট করুন — সাইডবার, লগইন পেজ ও ব্রাউজার টাইটেলে এটি দেখাবে।"
                : "Customize your workspace name and logo across the sidebar header, login screen, and browser title."}
            </p>
          </div>
          <div className="rounded-lg border border-line-soft bg-surface px-3 py-2">
            <Logo name={config.workspaceName || "Rcc CRM"} logoUrl={config.logoUrl} />
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label={isBn ? "সিআরএম / ওয়ার্কস্পেস নাম (Workspace Name)" : "Workspace / CRM Name"}
            hint={isBn ? "সাইডবার, লগইন স্ক্রিন এবং ব্রাউজার ট্যাবে দেখাবে।" : "Shown in top-left sidebar, login page, and browser tab."}
          >
            <Input
              value={config.workspaceName}
              onChange={(e) =>
                setConfig({
                  ...config,
                  workspaceName: e.target.value,
                  brandName: e.target.value,
                })
              }
              placeholder="Rcc CRM"
            />
          </Field>

          <div className="space-y-1.5">
            <span className="block text-[13px] font-medium text-ink-2">
              {isBn ? "কাস্টম লোগো (Logo Image)" : "Workspace Logo"}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleLogoUpload}
                className="hidden"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={uploadingLogo || pending}
                onClick={() => logoInputRef.current?.click()}
              >
                {uploadingLogo ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
                <span>{isBn ? "লোগো আপলোড করুন" : "Upload Logo"}</span>
              </Button>
              {config.logoUrl && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={uploadingLogo || pending}
                  onClick={handleRemoveLogo}
                >
                  <Trash2 size={13} />
                  <span>{isBn ? "লোগো সরান" : "Remove Logo"}</span>
                </Button>
              )}
              <Button type="button" size="sm" variant="primary" disabled={pending || uploadingLogo} onClick={handleSave}>
                {isBn ? "ব্র্যান্ডিং সেভ করুন" : "Save Branding"}
              </Button>
            </div>
            <p className="text-xs text-muted">
              {isBn ? "JPG, PNG বা WebP (স্কয়ার ছবি সবচেয়ে ভালো দেখায়)।" : "JPG, PNG, or WebP. Square images look best."}
            </p>
            {logoError && <p className="text-xs text-coral">{logoError}</p>}
          </div>
        </div>
      </div>

      {/* General Timing */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={isBn ? "ডিফল্ট ফলো-আপ সময়" : "Default Quick Follow-up Hour"}
          hint={isBn ? "কুইক ফলো-আপ প্রিসেটে এই সময় ব্যবহার হবে।" : "Used as default time for Tomorrow/Week presets."}
        >
          <Select
            value={String(config.defaultFollowUpHour)}
            onChange={(e) => setConfig({ ...config, defaultFollowUpHour: Number(e.target.value) })}
          >
            {[8, 9, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20].map((h) => (
              <option key={h} value={h}>
                {h > 12 ? `${h - 12}:00 PM` : h === 12 ? "12:00 PM" : `${h}:00 AM`}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {/* Rules & Permissions */}
      <div className="space-y-3">
        <h3 className="text-base font-semibold text-ink">
          {isBn ? "লিড কালেকশন ও এস্কেলেশন নিয়মাবলি" : "Lead Collection & Escalation Rules"}
        </h3>
        <div className="rounded-[var(--radius-card)] border border-line-soft bg-surface divide-y divide-line-soft">
          <label className="flex items-start justify-between gap-4 p-4 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-ink">
                {isBn ? "১১ ডিজিটের ফোন নাম্বার বাধ্যতামূলক রাখুন" : "Require strictly 11-digit phone number"}
              </p>
              <p className="text-xs text-muted mt-0.5">
                {isBn
                  ? "লিড কালেক্ট করার সময় ঠিক ১১ ডিজিটের নাম্বার না হলে সেভ করতে দেবে না।"
                  : "Reject phone numbers that do not contain exactly 11 digits when collecting leads."}
              </p>
            </div>
            <input
              type="checkbox"
              checked={config.require11DigitPhone}
              onChange={(e) => setConfig({ ...config, require11DigitPhone: e.target.checked })}
              className="mt-1 h-4 w-4 rounded text-jade focus:ring-jade/20"
            />
          </label>

          <label className="flex items-start justify-between gap-4 p-4 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-ink">
                {isBn ? "এম্প্লয়িদের নিজস্ব এস্কেলেশন (Self-Claim) চালু রাখুন" : "Allow employees to self-escalate leads from Collected Pool"}
              </p>
              <p className="text-xs text-muted mt-0.5">
                {isBn
                  ? "চালু থাকলে এম্প্লয়িরা পুলে সেভ করা লিড থেকে নিজের কাছে এস্কেলেট করে নিতে পারবেন।"
                  : "Employees can claim unassigned leads from the Collected Pool directly onto their own queue."}
              </p>
            </div>
            <input
              type="checkbox"
              checked={config.allowSelfEscalation}
              onChange={(e) => setConfig({ ...config, allowSelfEscalation: e.target.checked })}
              className="mt-1 h-4 w-4 rounded text-jade focus:ring-jade/20"
            />
          </label>

          <label className="flex items-start justify-between gap-4 p-4 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-ink">
                {isBn ? "কল লগ করলেই আনঅ্যাসাইনড লিড অটো-অ্যাসাইন হবে" : "Auto-assign unassigned lead when an employee logs a call"}
              </p>
              <p className="text-xs text-muted mt-0.5">
                {isBn
                  ? "কেউ কোনো আনঅ্যাসাইনড লিডে প্রথম কল করলে লিডটি স্বয়ংক্রিয়ভাবে তার নামে অ্যাসাইন হবে।"
                  : "When an agent calls an unassigned lead, automatically assign ownership to them."}
              </p>
            </div>
            <input
              type="checkbox"
              checked={config.autoAssignOnCall}
              onChange={(e) => setConfig({ ...config, autoAssignOnCall: e.target.checked })}
              className="mt-1 h-4 w-4 rounded text-jade focus:ring-jade/20"
            />
          </label>
        </div>
      </div>

      {/* Lead Sources Customization */}
      <div className="space-y-3">
        <h3 className="text-base font-semibold text-ink">
          {isBn ? "লিড কালেকশন প্ল্যাটফর্ম সমূহ" : "Lead Collection Platforms / Sources"}
        </h3>
        <p className="text-xs text-muted">
          {isBn
            ? "লিড কালেক্ট ফর্মে কোন কোন প্ল্যাটফর্ম দেখাবে তা চালু/বন্ধ বা নাম পরিবর্তন করুন।"
            : "Enable, disable, or rename the platforms shown in the Collect Lead dialog."}
        </p>
        <div className="rounded-[var(--radius-card)] border border-line-soft bg-surface divide-y divide-line-soft">
          {config.leadSources.map((src) => (
            <div key={src.id} className="flex flex-wrap items-center gap-3 p-3.5">
              <label className="flex items-center gap-2 cursor-pointer min-w-[130px]">
                <input
                  type="checkbox"
                  checked={src.enabled}
                  onChange={() => toggleSource(src.id)}
                  className="rounded text-jade focus:ring-jade/20"
                />
                <span className="text-xs font-semibold text-ink-2">{src.id}</span>
              </label>
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Input
                  value={src.labelEn}
                  onChange={(e) => updateSourceLabel(src.id, "labelEn", e.target.value)}
                  className="h-8 text-xs"
                  placeholder="English label"
                />
                <Input
                  value={src.labelBn}
                  onChange={(e) => updateSourceLabel(src.id, "labelBn", e.target.value)}
                  className="h-8 text-xs"
                  placeholder="বাংলা লেবেল"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-line-soft">
        <Button variant="primary" disabled={pending} onClick={handleSave}>
          {pending ? (isBn ? "সংরক্ষণ হচ্ছে…" : "Saving…") : isBn ? "কাস্টমাইজেশন সেভ করুন" : "Save Workspace Settings"}
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={handleReset}>
          <RotateCcw size={14} /> {isBn ? "ডিফল্ট সেটিংস" : "Reset defaults"}
        </Button>
        <Msg s={msg} />
      </div>
    </div>
  );
}

// ─── Admin Dropdown Options Manager (Needs & Call Outcomes) ─────────────

export function DropdownOptionsForm({
  initialConfig,
  lang = "en",
}: {
  initialConfig: WorkspaceConfig;
  lang?: Language;
}) {
  const isBn = lang === "bn";
  const [config, setConfig] = useState<WorkspaceConfig>(initialConfig);
  const [newNeedEn, setNewNeedEn] = useState("");
  const [newNeedBn, setNewNeedBn] = useState("");
  const [newStatusEn, setNewStatusEn] = useState("");
  const [newStatusBn, setNewStatusBn] = useState("");
  const [newStatusTone, setNewStatusTone] = useState<CallStatusTone>("jade");
  const [newStatusTemp, setNewStatusTemp] = useState<"HOT" | "WARM" | "COLD">("WARM");

  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<State>({});

  const handleSave = () => {
    start(async () => {
      setMsg(await updateWorkspaceSettings(config));
    });
  };

  const addNeed = (e: React.FormEvent) => {
    e.preventDefault();
    const en = newNeedEn.trim();
    if (!en) return;
    const id = en.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "") || `NEED_${Date.now()}`;
    if (config.needs.some((n) => n.id === id)) return;
    setConfig((prev) => ({
      ...prev,
      needs: [...prev.needs, { id, labelEn: en, labelBn: newNeedBn.trim() || en }],
    }));
    setNewNeedEn("");
    setNewNeedBn("");
  };

  const moveNeed = (idx: number, dir: -1 | 1) => {
    const j = idx + dir;
    if (j < 0 || j >= config.needs.length) return;
    const next = [...config.needs];
    const tmp = next[idx]!;
    next[idx] = next[j]!;
    next[j] = tmp;
    setConfig({ ...config, needs: next });
  };

  const addCallStatus = (e: React.FormEvent) => {
    e.preventDefault();
    const en = newStatusEn.trim();
    if (!en) return;
    const id = en.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "") || `STATUS_${Date.now()}`;
    if (config.callStatuses.some((s) => s.id === id)) return;
    setConfig((prev) => ({
      ...prev,
      callStatuses: [
        ...prev.callStatuses,
        {
          id,
          labelEn: en,
          labelBn: newStatusBn.trim() || en,
          tone: newStatusTone,
          badgeClass: CALL_STATUS_BADGE_MAP[newStatusTone],
          suggestedTemp: newStatusTemp,
        },
      ],
    }));
    setNewStatusEn("");
    setNewStatusBn("");
  };

  const tones: CallStatusTone[] = ["jade", "amber", "sky", "coral", "neutral"];

  return (
    <div className="space-y-8">
      {/* 1. Customer Needs / Requirements Dropdown Options */}
      <div className="space-y-3">
        <div>
          <h3 className="text-base font-semibold text-ink">
            {isBn ? "১. কাস্টমারের প্রয়োজন / কোর্স ড্রপডাউন অপশন" : "1. Customer Needs / Requirement Options"}
          </h3>
          <p className="text-xs text-muted">
            {isBn
              ? "কল লগার এবং লিড কালেক্ট ফর্মের ড্রপডাউনে যে অপশনগুলো দেখায় তা নিজের মত যোগ, এডিট বা বাদ দিন।"
              : "Customize the requirement/course options shown in the Call Logger and Collect Lead dropdowns."}
          </p>
        </div>

        <div className="rounded-[var(--radius-card)] border border-line-soft bg-surface divide-y divide-line-soft">
          {config.needs.map((n, idx) => (
            <div key={n.id} className="flex flex-wrap items-center gap-2 p-3">
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Input
                  value={n.labelEn}
                  onChange={(e) => {
                    const val = e.target.value;
                    setConfig((prev) => ({
                      ...prev,
                      needs: prev.needs.map((x) => (x.id === n.id ? { ...x, labelEn: val } : x)),
                    }));
                  }}
                  className="h-8 text-xs"
                  placeholder="English label"
                />
                <Input
                  value={n.labelBn}
                  onChange={(e) => {
                    const val = e.target.value;
                    setConfig((prev) => ({
                      ...prev,
                      needs: prev.needs.map((x) => (x.id === n.id ? { ...x, labelBn: val } : x)),
                    }));
                  }}
                  className="h-8 text-xs"
                  placeholder="বাংলা লেবেল"
                />
              </div>
              <div className="flex items-center gap-1">
                <Button type="button" size="sm" variant="ghost" disabled={idx === 0} onClick={() => moveNeed(idx, -1)} aria-label="Move up">
                  <ArrowUp size={13} />
                </Button>
                <Button type="button" size="sm" variant="ghost" disabled={idx === config.needs.length - 1} onClick={() => moveNeed(idx, 1)} aria-label="Move down">
                  <ArrowDown size={13} />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={config.needs.length <= 1}
                  onClick={() => setConfig({ ...config, needs: config.needs.filter((x) => x.id !== n.id) })}
                  aria-label="Delete option"
                >
                  <Trash2 size={14} className="text-coral" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={addNeed} className="flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-line-soft bg-sunk/40 p-3">
          <Input
            value={newNeedEn}
            onChange={(e) => setNewNeedEn(e.target.value)}
            placeholder={isBn ? "নতুন অপশন (English, যেমন Spoken English)" : "New option (English, e.g. Spoken English)"}
            className="h-8 flex-1 min-w-[180px] text-xs"
          />
          <Input
            value={newNeedBn}
            onChange={(e) => setNewNeedBn(e.target.value)}
            placeholder={isBn ? "বাংলা নাম (যেমন স্পোকেন ইংলিশ)" : "Bengali label (optional)"}
            className="h-8 flex-1 min-w-[180px] text-xs"
          />
          <Button type="submit" size="sm" variant="secondary" disabled={!newNeedEn.trim()}>
            <Plus size={14} /> {isBn ? "যোগ করুন" : "Add Need"}
          </Button>
        </form>
      </div>

      {/* 2. Call / Interest Outcomes */}
      <div className="space-y-3">
        <div>
          <h3 className="text-base font-semibold text-ink">
            {isBn ? "২. আগ্রহ ও কলের ফলাফল (Call Outcomes)" : "2. Interest & Call Outcome Options"}
          </h3>
          <p className="text-xs text-muted">
            {isBn
              ? "কাস্টমার আগ্রহী, চিন্তাভাবনা করে জানাবে নাকি পরে কল করতে বলেছে—এই ড্রপডাউনগুলো কাস্টমাইজ করুন।"
              : "Customize the status options, badge colors, and lead temperature for call logging."}
          </p>
        </div>

        <div className="rounded-[var(--radius-card)] border border-line-soft bg-surface divide-y divide-line-soft">
          {config.callStatuses.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-2 p-3">
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Input
                  value={s.labelEn}
                  onChange={(e) => {
                    const val = e.target.value;
                    setConfig((prev) => ({
                      ...prev,
                      callStatuses: prev.callStatuses.map((x) => (x.id === s.id ? { ...x, labelEn: val } : x)),
                    }));
                  }}
                  className="h-8 text-xs"
                />
                <Input
                  value={s.labelBn}
                  onChange={(e) => {
                    const val = e.target.value;
                    setConfig((prev) => ({
                      ...prev,
                      callStatuses: prev.callStatuses.map((x) => (x.id === s.id ? { ...x, labelBn: val } : x)),
                    }));
                  }}
                  className="h-8 text-xs"
                />
              </div>
              <Select
                value={s.tone}
                onChange={(e) => {
                  const tone = e.target.value as CallStatusTone;
                  setConfig((prev) => ({
                    ...prev,
                    callStatuses: prev.callStatuses.map((x) =>
                      x.id === s.id ? { ...x, tone, badgeClass: CALL_STATUS_BADGE_MAP[tone] } : x,
                    ),
                  }));
                }}
                className="h-8 w-24 text-xs"
              >
                {tones.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </Select>
              <Select
                value={s.suggestedTemp}
                onChange={(e) => {
                  const temp = e.target.value as "HOT" | "WARM" | "COLD";
                  setConfig((prev) => ({
                    ...prev,
                    callStatuses: prev.callStatuses.map((x) =>
                      x.id === s.id ? { ...x, suggestedTemp: temp } : x,
                    ),
                  }));
                }}
                className="h-8 w-24 text-xs"
              >
                <option value="HOT">HOT</option>
                <option value="WARM">WARM</option>
                <option value="COLD">COLD</option>
              </Select>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={config.callStatuses.length <= 1}
                onClick={() => setConfig({ ...config, callStatuses: config.callStatuses.filter((x) => x.id !== s.id) })}
                aria-label="Delete status"
              >
                <Trash2 size={14} className="text-coral" />
              </Button>
            </div>
          ))}
        </div>

        <form onSubmit={addCallStatus} className="flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-line-soft bg-sunk/40 p-3">
          <Input
            value={newStatusEn}
            onChange={(e) => setNewStatusEn(e.target.value)}
            placeholder={isBn ? "নতুন স্ট্যাটাস (English, যেমন Demo Booked)" : "New status (English, e.g. Demo Booked)"}
            className="h-8 flex-1 min-w-[160px] text-xs"
          />
          <Input
            value={newStatusBn}
            onChange={(e) => setNewStatusBn(e.target.value)}
            placeholder={isBn ? "বাংলা নাম" : "Bengali label"}
            className="h-8 flex-1 min-w-[140px] text-xs"
          />
          <Select value={newStatusTone} onChange={(e) => setNewStatusTone(e.target.value as CallStatusTone)} className="h-8 w-24 text-xs">
            {tones.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
          <Select value={newStatusTemp} onChange={(e) => setNewStatusTemp(e.target.value as "HOT" | "WARM" | "COLD")} className="h-8 w-24 text-xs">
            <option value="HOT">HOT</option>
            <option value="WARM">WARM</option>
            <option value="COLD">COLD</option>
          </Select>
          <Button type="submit" size="sm" variant="secondary" disabled={!newStatusEn.trim()}>
            <Plus size={14} /> {isBn ? "যোগ করুন" : "Add Status"}
          </Button>
        </form>
      </div>

      <div className="flex items-center gap-3 pt-3 border-t border-line-soft">
        <Button variant="primary" disabled={pending} onClick={handleSave}>
          {pending ? (isBn ? "সংরক্ষণ হচ্ছে…" : "Saving…") : isBn ? "ড্রপডাউন অপশন সেভ করুন" : "Save Dropdown Options"}
        </Button>
        <Msg s={msg} />
      </div>
    </div>
  );
}

