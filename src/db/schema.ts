import { relations } from "drizzle-orm";
import type { WorkspaceConfig } from "@/lib/workspace-types";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => ts("created_at").notNull().defaultNow();

// ─── Enums ─────────────────────────────────────────────────────────────

export const roleEnum = pgEnum("role", ["ADMIN", "MANAGER", "AGENT"]);
export const platformEnum = pgEnum("platform", ["FACEBOOK", "INSTAGRAM", "WHATSAPP"]);
export const channelStatusEnum = pgEnum("channel_status", ["CONNECTED", "ERROR", "DISCONNECTED"]);
export const stageKindEnum = pgEnum("stage_kind", ["OPEN", "WON", "LOST"]);
export const leadSourceEnum = pgEnum("lead_source", [
  "FACEBOOK",
  "INSTAGRAM",
  "WHATSAPP",
  "FACEBOOK_LEAD_AD",
  "WEBSITE",
  "REFERRAL",
  "MANUAL",
]);
export const temperatureEnum = pgEnum("temperature", ["HOT", "WARM", "COLD"]);
export const priorityEnum = pgEnum("priority", ["LOW", "MEDIUM", "HIGH"]);
export const activityTypeEnum = pgEnum("activity_type", [
  "CREATED",
  "NOTE",
  "CALL",
  "MEETING",
  "STAGE_CHANGE",
  "ASSIGNED",
  "FOLLOW_UP",
]);
export const conversationKindEnum = pgEnum("conversation_kind", ["MESSAGE", "COMMENT"]);
export const conversationStatusEnum = pgEnum("conversation_status", ["OPEN", "PENDING", "CLOSED"]);
export const directionEnum = pgEnum("direction", ["INBOUND", "OUTBOUND"]);
export const messageStatusEnum = pgEnum("message_status", [
  "RECEIVED",
  "QUEUED",
  "SENT",
  "DELIVERED",
  "READ",
  "FAILED",
]);
export const postStatusEnum = pgEnum("post_status", [
  "DRAFT",
  "SCHEDULED",
  "PUBLISHING",
  "PUBLISHED",
  "PARTIAL",
  "FAILED",
]);
export const targetStatusEnum = pgEnum("target_status", ["PENDING", "PUBLISHED", "FAILED"]);

export type Role = (typeof roleEnum.enumValues)[number];
export type Platform = (typeof platformEnum.enumValues)[number];
export type LeadSource = (typeof leadSourceEnum.enumValues)[number];
export type Temperature = (typeof temperatureEnum.enumValues)[number];
export type Priority = (typeof priorityEnum.enumValues)[number];
export type ConversationStatus = (typeof conversationStatusEnum.enumValues)[number];
export type PostStatus = (typeof postStatusEnum.enumValues)[number];
export type ActivityType = (typeof activityTypeEnum.enumValues)[number];

// ─── Team ──────────────────────────────────────────────────────────────

export const users = pgTable("users", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  phone: text("phone"),
  jobTitle: text("job_title"),
  avatarUrl: text("avatar_url"),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("AGENT"),
  active: boolean("active").notNull().default(true),
  /// Bumped on password change / deactivation → invalidates existing sessions
  sessionVersion: integer("session_version").notNull().default(1),
  lastSeenAt: ts("last_seen_at"),
  createdAt: createdAt(),
});

export const workspaceSettings = pgTable("workspace_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<WorkspaceConfig>().notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

// ─── Channels ──────────────────────────────────────────────────────────

export const channels = pgTable(
  "channels",
  {
    id: id(),
    platform: platformEnum("platform").notNull(),
    /** FB: page id · IG: instagram business account id · WA: phone_number_id */
    externalId: text("external_id").notNull(),
    name: text("name").notNull(),
    handle: text("handle"),
    avatarUrl: text("avatar_url"),
    /** AES-256-GCM encrypted. FB/IG: page token · WA: system-user token */
    accessTokenEnc: text("access_token_enc").notNull(),
    tokenExpiresAt: ts("token_expires_at"),
    /** IG: linked Facebook Page id (messaging goes through the page) */
    pageId: text("page_id"),
    /** WA: WhatsApp Business Account id */
    wabaId: text("waba_id"),
    status: channelStatusEnum("status").notNull().default("CONNECTED"),
    lastError: text("last_error"),
    lastSyncedAt: ts("last_synced_at"),
    connectedById: text("connected_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("channels_platform_external_uq").on(t.platform, t.externalId)],
);

// ─── Contacts & leads ──────────────────────────────────────────────────

export const contacts = pgTable(
  "contacts",
  {
    id: id(),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    normalizedPhone: text("normalized_phone"),
    company: text("company"),
    avatarUrl: text("avatar_url"),
    tags: text("tags").array().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("contacts_phone_idx").on(t.phone),
    index("contacts_normalized_phone_idx").on(t.normalizedPhone),
    index("contacts_email_idx").on(t.email),
  ],
);

/** One person can reach you on several channels (PSID, IGSID, wa_id). */
export const contactIdentities = pgTable(
  "contact_identities",
  {
    id: id(),
    contactId: text("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    channelId: text("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    platform: platformEnum("platform").notNull(),
    externalId: text("external_id").notNull(),
    username: text("username"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("identity_channel_external_uq").on(t.channelId, t.externalId)],
);

export const pipelineStages = pgTable("pipeline_stages", {
  id: id(),
  name: text("name").notNull(),
  position: integer("position").notNull(),
  color: text("color").notNull().default("#64748B"),
  kind: stageKindEnum("kind").notNull().default("OPEN"),
});

export const leads = pgTable(
  "leads",
  {
    id: id(),
    title: text("title").notNull(),
    contactId: text("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    stageId: text("stage_id")
      .notNull()
      .references(() => pipelineStages.id),
    ownerId: text("owner_id").references(() => users.id, { onDelete: "set null" }),
    source: leadSourceEnum("source").notNull().default("MANUAL"),
    temperature: temperatureEnum("temperature").notNull().default("WARM"),
    priority: priorityEnum("priority").notNull().default("MEDIUM"),
    /** Whole currency units */
    value: integer("value"),
    currency: text("currency").notNull().default("BDT"),
    position: real("position").notNull().default(0),
    nextFollowUpAt: ts("next_follow_up_at"),
    lastContactAt: ts("last_contact_at"),
    closedAt: ts("closed_at"),
    lostReason: text("lost_reason"),
    /** Facebook Lead Ads leadgen_id – prevents duplicate imports */
    externalLeadId: text("external_lead_id").unique(),
    formName: text("form_name"),
    formAnswers: jsonb("form_answers").$type<Record<string, string>>(),
    /** Selected need / requirement from call dropdown */
    need: text("need"),
    /** Call / interest outcome status (e.g. INTERESTED, THINKING, CALLBACK, CONFIRMED, NOT_INTERESTED, NO_ANSWER) */
    callStatus: text("call_status"),
    /** Canonical digits phone (`8801XXXXXXXXX`) enforced unique across leads */
    normalizedPhone: text("normalized_phone"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("leads_stage_pos_idx").on(t.stageId, t.position),
    index("leads_owner_idx").on(t.ownerId),
    index("leads_followup_idx").on(t.nextFollowUpAt),
    index("leads_priority_idx").on(t.priority),
    uniqueIndex("leads_normalized_phone_uq").on(t.normalizedPhone),
  ],
);

export const activities = pgTable(
  "activities",
  {
    id: id(),
    leadId: text("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    type: activityTypeEnum("type").notNull(),
    body: text("body").notNull(),
    meta: jsonb("meta").$type<Record<string, string>>(),
    createdAt: createdAt(),
  },
  (t) => [index("activities_lead_idx").on(t.leadId, t.createdAt)],
);

// ─── Unified inbox ─────────────────────────────────────────────────────

export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    channelId: text("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    contactId: text("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    kind: conversationKindEnum("kind").notNull(),
    /** MESSAGE: customer's platform id · COMMENT: top-level comment id */
    externalId: text("external_id").notNull(),
    postExternalId: text("post_external_id"),
    subject: text("subject"),
    status: conversationStatusEnum("status").notNull().default("OPEN"),
    assigneeId: text("assignee_id").references(() => users.id, { onDelete: "set null" }),
    unread: integer("unread").notNull().default(0),
    lastMessageAt: ts("last_message_at").notNull().defaultNow(),
    /** Oldest unanswered inbound message – drives the response clock */
    waitingSince: ts("waiting_since"),
    /** Drives Meta's 24-hour customer-service window */
    lastInboundAt: ts("last_inbound_at"),
    firstResponseAt: ts("first_response_at"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("conv_channel_kind_external_uq").on(t.channelId, t.kind, t.externalId),
    index("conv_status_last_idx").on(t.status, t.lastMessageAt),
    index("conv_assignee_idx").on(t.assigneeId),
  ],
);

export type Attachment = { type: "image" | "video" | "audio" | "file"; url: string };

export const messages = pgTable(
  "messages",
  {
    id: id(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    direction: directionEnum("direction").notNull(),
    body: text("body").notNull(),
    attachments: jsonb("attachments").$type<Attachment[]>(),
    externalId: text("external_id").unique(),
    status: messageStatusEnum("status").notNull().default("RECEIVED"),
    error: text("error"),
    /** Team-only note, never sent to the customer */
    internal: boolean("internal").notNull().default(false),
    authorId: text("author_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("messages_conv_idx").on(t.conversationId, t.createdAt)],
);

export const quickReplies = pgTable("quick_replies", {
  id: id(),
  shortcut: text("shortcut").notNull().unique(),
  body: text("body").notNull(),
  createdAt: createdAt(),
});

// ─── Content calendar ──────────────────────────────────────────────────

export const posts = pgTable(
  "posts",
  {
    id: id(),
    body: text("body").notNull(),
    mediaUrls: text("media_urls").array().notNull().default([]),
    link: text("link"),
    scheduledAt: ts("scheduled_at"),
    publishedAt: ts("published_at"),
    status: postStatusEnum("status").notNull().default("DRAFT"),
    authorId: text("author_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("posts_status_sched_idx").on(t.status, t.scheduledAt)],
);

export const postTargets = pgTable(
  "post_targets",
  {
    id: id(),
    postId: text("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    channelId: text("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    status: targetStatusEnum("status").notNull().default("PENDING"),
    externalId: text("external_id"),
    permalink: text("permalink"),
    error: text("error"),
    publishedAt: ts("published_at"),
  },
  (t) => [uniqueIndex("post_target_uq").on(t.postId, t.channelId)],
);

// ─── Analytics ─────────────────────────────────────────────────────────

export const insightsDaily = pgTable(
  "insights_daily",
  {
    id: id(),
    channelId: text("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    followers: integer("followers"),
    views: integer("views"),
    reach: integer("reach"),
    engagements: integer("engagements"),
  },
  (t) => [uniqueIndex("insight_channel_date_uq").on(t.channelId, t.date)],
);

// ─── Audit ─────────────────────────────────────────────────────────────

export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: id(),
    object: text("object").notNull(),
    payload: jsonb("payload").notNull(),
    processedAt: ts("processed_at"),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [index("webhook_created_idx").on(t.createdAt)],
);

// ─── Relations (for db.query.*) ────────────────────────────────────────

export const usersRelations = relations(users, ({ many }) => ({
  leads: many(leads),
  conversations: many(conversations),
}));

export const channelsRelations = relations(channels, ({ many }) => ({
  conversations: many(conversations),
  identities: many(contactIdentities),
  postTargets: many(postTargets),
  insights: many(insightsDaily),
}));

export const contactsRelations = relations(contacts, ({ many }) => ({
  identities: many(contactIdentities),
  leads: many(leads),
  conversations: many(conversations),
}));

export const contactIdentitiesRelations = relations(contactIdentities, ({ one }) => ({
  contact: one(contacts, { fields: [contactIdentities.contactId], references: [contacts.id] }),
  channel: one(channels, { fields: [contactIdentities.channelId], references: [channels.id] }),
}));

export const pipelineStagesRelations = relations(pipelineStages, ({ many }) => ({
  leads: many(leads),
}));

export const leadsRelations = relations(leads, ({ one, many }) => ({
  contact: one(contacts, { fields: [leads.contactId], references: [contacts.id] }),
  stage: one(pipelineStages, { fields: [leads.stageId], references: [pipelineStages.id] }),
  owner: one(users, { fields: [leads.ownerId], references: [users.id] }),
  activities: many(activities),
}));

export const activitiesRelations = relations(activities, ({ one }) => ({
  lead: one(leads, { fields: [activities.leadId], references: [leads.id] }),
  user: one(users, { fields: [activities.userId], references: [users.id] }),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  channel: one(channels, { fields: [conversations.channelId], references: [channels.id] }),
  contact: one(contacts, { fields: [conversations.contactId], references: [contacts.id] }),
  assignee: one(users, { fields: [conversations.assigneeId], references: [users.id] }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
  author: one(users, { fields: [messages.authorId], references: [users.id] }),
}));

export const postsRelations = relations(posts, ({ one, many }) => ({
  author: one(users, { fields: [posts.authorId], references: [users.id] }),
  targets: many(postTargets),
}));

export const postTargetsRelations = relations(postTargets, ({ one }) => ({
  post: one(posts, { fields: [postTargets.postId], references: [posts.id] }),
  channel: one(channels, { fields: [postTargets.channelId], references: [channels.id] }),
}));

export const insightsDailyRelations = relations(insightsDaily, ({ one }) => ({
  channel: one(channels, { fields: [insightsDaily.channelId], references: [channels.id] }),
}));
