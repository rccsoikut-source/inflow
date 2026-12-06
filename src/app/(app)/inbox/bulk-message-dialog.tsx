"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, Loader2, Megaphone, Send, Users } from "lucide-react";
import { Dialog } from "@/components/dialog";
import { Avatar, ChannelGlyph, cx } from "@/components/ui";
import type { Platform } from "@/db/schema";
import { type Language, translations } from "@/lib/i18n";
import { getBulkEligibleRecipients, sendBulkAnnouncement } from "./actions";

type ChannelOption = {
  id: string;
  name: string;
  platform: Platform;
  handle: string | null;
};

type Recipient = {
  id: string;
  channelId: string;
  channelName: string;
  platform: Platform;
  contactId: string;
  contactName: string;
  avatarUrl: string | null;
  tags: string[];
  lastMessageAt: Date;
};

export function BulkMessageDialog({
  channels,
  lang = "en",
}: {
  channels: ChannelOption[];
  lang?: Language;
}) {
  const [open, setOpen] = useState(false);
  const [selectedChannel, setSelectedChannel] = useState<string>("ALL");
  const [selectedTag, setSelectedTag] = useState<string>("ALL");
  const [excludeSpam, setExcludeSpam] = useState(true);

  const [loadingRecipients, setLoadingRecipients] = useState(false);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [messageBody, setMessageBody] = useState("");

  const [isSending, startSending] = useTransition();
  const [resultMessage, setResultMessage] = useState<{ success?: boolean; text: string } | null>(null);

  const t = translations[lang];

  // Fetch recipients when modal opens or filter changes
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoadingRecipients(true);
    setResultMessage(null);

    getBulkEligibleRecipients({
      channelId: selectedChannel,
      tag: selectedTag,
      excludeSpam,
    })
      .then((data) => {
        if (!active) return;
        setRecipients(data as Recipient[]);
        setSelectedIds(data.map((r) => r.id));
        setLoadingRecipients(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadingRecipients(false);
        setResultMessage({ success: false, text: err.message });
      });

    return () => {
      active = false;
    };
  }, [open, selectedChannel, selectedTag, excludeSpam]);

  const toggleSelectAll = () => {
    if (selectedIds.length === recipients.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(recipients.map((r) => r.id));
    }
  };

  const toggleRecipient = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSend = () => {
    if (!messageBody.trim() || selectedIds.length === 0) return;
    setResultMessage(null);

    startSending(async () => {
      try {
        const res = await sendBulkAnnouncement({
          conversationIds: selectedIds,
          body: messageBody,
        });
        const successTemplate = t.bulk_success.replace("{count}", String(res.sentCount));
        setResultMessage({
          success: true,
          text: `${successTemplate}${res.failedCount > 0 ? ` (${res.failedCount} failed)` : ""}`,
        });
        setMessageBody("");
      } catch (err) {
        setResultMessage({ success: false, text: (err as Error).message });
      }
    });
  };

  const quickTemplates = [
    {
      title: t.tpl_offer_title,
      text: t.tpl_offer_text,
    },
    {
      title: t.tpl_new_title,
      text: t.tpl_new_text,
    },
    {
      title: t.tpl_followup_title,
      text: t.tpl_followup_text,
    },
  ];

  return (
    <>
      <button
        onClick={() => {
          setOpen(true);
          setResultMessage(null);
        }}
        className="inline-flex items-center gap-1.5 rounded-full border border-jade/30 bg-jade/10 px-2.5 py-1 text-xs font-semibold text-jade hover:bg-jade/20 transition-colors"
        title="Send announcement or bulk message to multiple customers"
      >
        <Megaphone size={13} />
        <span>{t.bulk_message}</span>
      </button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t.bulk_title}
      >
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-[10px] bg-sunk/60 p-3 border border-line-soft">
            <div>
              <label className="block text-[11px] font-semibold text-ink-2 mb-1">
                {t.select_page_channel}
              </label>
              <select
                value={selectedChannel}
                onChange={(e) => setSelectedChannel(e.target.value)}
                className="w-full h-8 rounded border border-line bg-surface px-2 text-xs focus:border-jade focus:outline-none"
              >
                <option value="ALL">{t.all_pages_channels}</option>
                {channels.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.name} ({ch.platform === "FACEBOOK" ? "FB Page" : ch.platform})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-ink-2 mb-1">
                {t.customer_segment_filter}
              </label>
              <select
                value={selectedTag}
                onChange={(e) => setSelectedTag(e.target.value)}
                className="w-full h-8 rounded border border-line bg-surface px-2 text-xs focus:border-jade focus:outline-none"
              >
                <option value="ALL">{t.all_customers}</option>
                <option value="Potential">⭐ {lang === "bn" ? "পটেনশিয়াল (Potential)" : "Potential"}</option>
                <option value="Interested">🔥 {lang === "bn" ? "আগ্রহী (Interested)" : "Interested"}</option>
                <option value="Customer">🛒 {lang === "bn" ? "কাস্টমার (Customer)" : "Customer"}</option>
                <option value="Spam">🚫 {lang === "bn" ? "স্প্যাম (Spam)" : "Spam"}</option>
              </select>
            </div>

            <div className="sm:col-span-2 flex items-center justify-between pt-1">
              <label className="flex items-center gap-1.5 text-xs text-muted cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={excludeSpam}
                  onChange={(e) => setExcludeSpam(e.target.checked)}
                  className="rounded text-jade focus:ring-jade/20"
                />
                <span>{t.exclude_spam}</span>
              </label>

              <span className="text-xs font-medium text-ink-2">
                {t.customers_found}{" "}
                <span className="font-bold text-jade">{recipients.length}</span>
              </span>
            </div>
          </div>

          {/* Recipients List */}
          <div className="rounded-[10px] border border-line-soft bg-surface">
            <div className="flex items-center justify-between border-b border-line-soft px-3 py-2 bg-canvas/40">
              <label className="flex items-center gap-2 text-xs font-semibold text-ink-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={recipients.length > 0 && selectedIds.length === recipients.length}
                  onChange={toggleSelectAll}
                  disabled={recipients.length === 0}
                  className="rounded text-jade focus:ring-jade/20"
                />
                <span>{t.select_all} ({selectedIds.length}/{recipients.length})</span>
              </label>

              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-[11px] text-muted hover:text-ink underline"
                >
                  {t.uncheck_all}
                </button>
              )}
            </div>

            <div className="max-h-36 overflow-y-auto divide-y divide-line-soft/60 px-2">
              {loadingRecipients ? (
                <div className="flex items-center justify-center py-6 text-xs text-muted gap-2">
                  <Loader2 size={16} className="animate-spin text-jade" />
                  <span>Loading recipients…</span>
                </div>
              ) : recipients.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted">
                  {t.no_recipients_found}
                </p>
              ) : (
                recipients.map((r) => {
                  const isChecked = selectedIds.includes(r.id);
                  return (
                    <div
                      key={r.id}
                      onClick={() => toggleRecipient(r.id)}
                      className={cx(
                        "flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer transition-colors text-xs select-none",
                        isChecked ? "bg-jade/5" : "hover:bg-canvas/60"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}} // handled by parent onClick
                        className="rounded text-jade focus:ring-jade/20"
                      />
                      <Avatar name={r.contactName} src={r.avatarUrl} size={24} />
                      <div className="min-w-0 flex-1">
                        <span className="font-semibold text-ink truncate block">
                          {r.contactName}
                        </span>
                        <span className="text-[10px] text-muted flex items-center gap-1">
                          <ChannelGlyph platform={r.platform} size={11} className="ring-0" />
                          <span>{r.channelName}</span>
                        </span>
                      </div>

                      <div className="flex gap-1 shrink-0">
                        {r.tags?.map((tag) => (
                          <span
                            key={tag}
                            className={cx(
                              "rounded px-1.5 py-0.2 text-[10px] font-medium",
                              tag === "Potential"
                                ? "bg-jade/15 text-jade-deep font-semibold"
                                : tag === "Interested"
                                ? "bg-amber/15 text-amber-deep font-semibold"
                                : tag === "Spam"
                                ? "bg-coral/15 text-coral font-semibold"
                                : "bg-sunk text-ink-2"
                            )}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Quick templates */}
          <div>
            <span className="block text-[11px] font-semibold text-muted mb-1">
              {t.quick_templates}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {quickTemplates.map((tpl) => (
                <button
                  key={tpl.title}
                  type="button"
                  onClick={() => setMessageBody(tpl.text)}
                  className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] font-medium text-ink-2 hover:bg-canvas transition"
                >
                  {tpl.title}
                </button>
              ))}
            </div>
          </div>

          {/* Message Textarea */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-ink-2">
                {t.write_message_label}
              </label>
              <span className="text-[11px] text-muted">
                {messageBody.length} / 4096 {t.chars_count}
              </span>
            </div>
            <textarea
              rows={3}
              value={messageBody}
              onChange={(e) => setMessageBody(e.target.value)}
              placeholder={t.message_placeholder}
              className="w-full rounded-[var(--radius-control)] border border-line bg-surface p-2.5 text-xs text-ink placeholder:text-faint focus:border-jade focus:outline-none focus:ring-2 focus:ring-jade/15 leading-relaxed"
            />
          </div>

          {/* Result Alert */}
          {resultMessage && (
            <div
              className={cx(
                "rounded-[8px] p-2.5 text-xs flex items-center gap-2",
                resultMessage.success
                  ? "bg-jade/10 text-jade-deep border border-jade/30"
                  : "bg-coral/10 text-coral border border-coral/30"
              )}
            >
              {resultMessage.success ? <Check size={14} /> : null}
              <span>{resultMessage.text}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-muted flex items-center gap-1">
              <Users size={13} />
              <span>
                {t.target_customers} <strong>{selectedIds.length}</strong>
              </span>
            </span>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-8 rounded-[var(--radius-control)] border border-line px-3 text-xs font-medium text-ink-2 hover:bg-canvas"
              >
                {t.cancel}
              </button>

              <button
                type="button"
                disabled={isSending || selectedIds.length === 0 || !messageBody.trim()}
                onClick={handleSend}
                className="inline-flex items-center gap-1.5 h-8 rounded-[var(--radius-control)] bg-jade px-4 text-xs font-semibold text-white shadow hover:bg-jade-deep disabled:opacity-50 disabled:pointer-events-none transition"
              >
                {isSending ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>{t.sending}</span>
                  </>
                ) : (
                  <>
                    <Send size={13} />
                    <span>{t.send_now} ({selectedIds.length})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </Dialog>
    </>
  );
}
