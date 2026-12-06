/**
 * npm run db:seed             → admin user, pipeline stages, quick replies
 * npm run db:seed -- --demo   → plus sample channels, leads, conversations, posts and insights
 *
 * Admin login: SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD (defaults: admin@inflow.local / change-me-now)
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { createCipheriv, randomBytes } from "node:crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as s from "../src/db/schema";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool, { schema: s });
const demo = process.argv.includes("--demo");

function encrypt(plain: string) {
  const key = Buffer.from(process.env.ENCRYPTION_KEY!, "base64");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64");
}

const min = (n: number) => new Date(Date.now() - n * 60_000);
const days = (n: number) => new Date(Date.now() + n * 86_400_000);

async function main() {
  const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@inflow.local").toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? "change-me-now";

  const [admin] = await db
    .insert(s.users)
    .values({ name: "Farhana Rahman", email, passwordHash: await bcrypt.hash(password, 12), role: "ADMIN" })
    .onConflictDoNothing()
    .returning();

  const existingStages = await db.select().from(s.pipelineStages);
  const stages = existingStages.length
    ? existingStages.sort((a, b) => a.position - b.position)
    : await db
        .insert(s.pipelineStages)
        .values([
          { name: "New", position: 0, color: "#5E6B65" },
          { name: "Contacted", position: 1, color: "#3B5BDB" },
          { name: "Qualified", position: 2, color: "#C98A00" },
          { name: "Proposal sent", position: 3, color: "#A6418C" },
          { name: "Won", position: 4, color: "#0B6E4F", kind: "WON" },
          { name: "Lost", position: 5, color: "#E4572E", kind: "LOST" },
        ])
        .returning();

  await db
    .insert(s.quickReplies)
    .values([
      { shortcut: "price", body: "Thanks for asking! Could you tell me which package you're interested in? I'll share the latest price list right away." },
      { shortcut: "hours", body: "We're open Saturday to Thursday, 10am to 8pm. You can message us here anytime and we'll reply as soon as we're in." },
      { shortcut: "phone", body: "Could you share a phone number? One of our team will call you within the hour." },
      { shortcut: "thanks", body: "Thank you! We've noted your details and will be in touch shortly." },
    ])
    .onConflictDoNothing();

  console.log(`✓ admin: ${email}${admin ? ` / ${password}` : " (already existed)"}`);
  if (!demo) return;

  // ─── Demo data ──────────────────────────────────────────────────────
  const team = await db
    .insert(s.users)
    .values([
      { name: "Tanvir Hasan", email: "tanvir@inflow.local", passwordHash: await bcrypt.hash(password, 12), role: "MANAGER" },
      { name: "Nadia Islam", email: "nadia@inflow.local", passwordHash: await bcrypt.hash(password, 12), role: "AGENT" },
      { name: "Rakib Ahmed", email: "rakib@inflow.local", passwordHash: await bcrypt.hash(password, 12), role: "AGENT" },
    ])
    .onConflictDoNothing()
    .returning();
  const people = [admin, ...team].filter(Boolean) as (typeof s.users.$inferSelect)[];
  const pick = (i: number) => people[i % people.length]!.id;

  const token = encrypt("demo-token");
  const [fb, ig, wa] = await db
    .insert(s.channels)
    .values([
      { platform: "FACEBOOK", externalId: "demo-page-1", name: "Kantha & Co.", accessTokenEnc: token },
      { platform: "INSTAGRAM", externalId: "demo-ig-1", name: "Kantha & Co.", handle: "@kanthaandco", accessTokenEnc: token, pageId: "demo-page-1" },
      { platform: "WHATSAPP", externalId: "demo-wa-1", name: "Kantha & Co. Sales", handle: "+880 1711-000000", accessTokenEnc: token, wabaId: "demo-waba" },
    ])
    .onConflictDoNothing()
    .returning();
  if (!fb || !ig || !wa) {
    console.log("Demo data already present.");
    return;
  }

  type Seed = {
    name: string; ch: typeof fb; kind?: "MESSAGE" | "COMMENT"; waited?: number; msgs: [("in" | "out"), string, number][];
    lead?: { title: string; stage: number; value?: number; temp?: "HOT" | "WARM" | "COLD"; follow?: number };
    phone?: string;
  };
  const seeds: Seed[] = [
    { name: "Sadia Chowdhury", ch: wa, waited: 22, phone: "+8801712345678", msgs: [["in", "Assalamu alaikum, is the indigo nakshi kantha bedspread still available in king size?", 22]], lead: { title: "King bedspread, indigo", stage: 0, value: 8500, temp: "HOT" } },
    { name: "Imran Kabir", ch: fb, waited: 9, msgs: [["in", "Do you deliver to Chattogram? How long does it take?", 9]], lead: { title: "Delivery to Chattogram", stage: 0, value: 3200 } },
    { name: "@mehjabin.designs", ch: ig, kind: "COMMENT", waited: 4, msgs: [["in", "Price please 😍 the mustard one", 4]] },
    { name: "Shafiq Uddin", ch: wa, waited: 41, phone: "+8801812345678", msgs: [["in", "We need 40 cushion covers for our hotel lobby. Can you do bulk pricing?", 55], ["out", "Absolutely! Which sizes and colours are you thinking of?", 50], ["in", "18x18, mixed earth tones. Delivery by 20 December.", 41]], lead: { title: "Hotel lobby, 40 cushion covers", stage: 2, value: 64000, temp: "HOT", follow: 0.1 } },
    { name: "Ayesha Siddiqua", ch: ig, msgs: [["in", "Loved the new collection! Do you have a shop in Dhanmondi?", 180], ["out", "Thank you! Our studio is on Road 27, open 10am to 8pm.", 170]], lead: { title: "Store visit", stage: 1, value: 0, temp: "COLD" } },
    { name: "Mahmud Hossain", ch: fb, msgs: [["in", "Can I get a custom name embroidered on a baby quilt?", 300], ["out", "Yes, custom embroidery is ৳600 extra and takes 5 days.", 290], ["in", "Perfect. I'll confirm tomorrow.", 285]], lead: { title: "Custom baby quilt", stage: 3, value: 4600, follow: -0.2 } },
    { name: "Rumana Akter", ch: wa, phone: "+8801912345678", msgs: [["in", "Payment sent via bKash for order #2231", 1440], ["out", "Received, thank you! Shipping tomorrow.", 1400]], lead: { title: "Order #2231", stage: 4, value: 5200 } },
  ];

  const now = Date.now();
  for (const [i, sd] of seeds.entries()) {
    const [contact] = await db.insert(s.contacts).values({ name: sd.name, phone: sd.phone }).returning();
    await db.insert(s.contactIdentities).values({ contactId: contact!.id, channelId: sd.ch.id, platform: sd.ch.platform, externalId: `ext-${i}` });
    const lastIn = sd.msgs.filter((m) => m[0] === "in").at(-1)!;
    const firstOut = sd.msgs.find((m) => m[0] === "out");
    const [conv] = await db
      .insert(s.conversations)
      .values({
        channelId: sd.ch.id,
        contactId: contact!.id,
        kind: sd.kind ?? "MESSAGE",
        externalId: `thread-${i}`,
        subject: sd.kind === "COMMENT" ? "New Eid collection: hand-stitched in Jessore" : null,
        assigneeId: i % 3 === 0 ? null : pick(i),
        unread: sd.waited ? 1 : 0,
        lastMessageAt: min(sd.msgs.at(-1)![2]),
        lastInboundAt: min(lastIn[2]),
        waitingSince: sd.waited ? min(sd.waited) : null,
        firstResponseAt: firstOut ? min(firstOut[2]) : null,
        createdAt: min(sd.msgs[0]![2]),
      })
      .returning();
    await db.insert(s.messages).values(
      sd.msgs.map(([dir, body, ago], j) => ({
        conversationId: conv!.id,
        direction: dir === "in" ? ("INBOUND" as const) : ("OUTBOUND" as const),
        body,
        externalId: `m-${i}-${j}`,
        status: dir === "in" ? ("RECEIVED" as const) : ("READ" as const),
        authorId: dir === "out" ? pick(i) : null,
        createdAt: min(ago),
      })),
    );
    if (sd.lead) {
      const stage = stages[sd.lead.stage]!;
      const [lead] = await db
        .insert(s.leads)
        .values({
          title: sd.lead.title,
          contactId: contact!.id,
          stageId: stage.id,
          ownerId: pick(i + 1),
          source: sd.ch.platform,
          temperature: sd.lead.temp ?? "WARM",
          value: sd.lead.value,
          position: i * 1024,
          nextFollowUpAt: sd.lead.follow != null ? days(sd.lead.follow) : null,
          lastContactAt: min(lastIn[2]),
          closedAt: stage.kind !== "OPEN" ? min(1300) : null,
          createdAt: min(sd.msgs[0]![2]),
        })
        .returning();
      await db.insert(s.activities).values({ leadId: lead!.id, type: "CREATED", body: `Started a conversation: “${sd.msgs[0]![1].slice(0, 80)}”`, createdAt: min(sd.msgs[0]![2]) });
    }
  }

  // Lead-ad leads without conversations
  const adLeads = [
    { name: "Kamrul Islam", email: "kamrul@example.com", phone: "+8801612345678", form: "Wholesale enquiry form", value: 120000, stage: 1 },
    { name: "Tahmina Begum", email: "tahmina@example.com", phone: "+8801512345678", form: "Wholesale enquiry form", value: 45000, stage: 0 },
    { name: "Zahid Hasan", email: "zahid@example.com", phone: "+8801312345678", form: "Corporate gifting", value: 90000, stage: 2 },
    { name: "Lubna Yasmin", email: "lubna@example.com", phone: "+8801412345678", form: "Corporate gifting", value: 30000, stage: 5 },
  ];
  for (const [i, a] of adLeads.entries()) {
    const [c] = await db.insert(s.contacts).values({ name: a.name, email: a.email, phone: a.phone }).returning();
    const stage = stages[a.stage]!;
    const [l] = await db
      .insert(s.leads)
      .values({
        title: a.form, contactId: c!.id, stageId: stage.id, ownerId: pick(i + 2), source: "FACEBOOK_LEAD_AD", temperature: "HOT",
        value: a.value, position: (i + 10) * 1024, formName: a.form, externalLeadId: `demo-leadgen-${i}`,
        formAnswers: { full_name: a.name, email: a.email, phone_number: a.phone, "how_many_pieces?": String(20 + i * 15) },
        nextFollowUpAt: i === 0 ? days(0.05) : null, closedAt: stage.kind !== "OPEN" ? min(2000) : null, createdAt: min(60 * 24 * (i + 1)),
      })
      .returning();
    await db.insert(s.activities).values({ leadId: l!.id, type: "CREATED", body: `Submitted lead form “${a.form}”`, createdAt: min(60 * 24 * (i + 1)) });
  }

  // Calendar
  const postSeeds = [
    { body: "New arrivals: hand-stitched kantha throws in monsoon greens. Each one takes our artisans 3 weeks. 🌿", d: 0.12, st: "SCHEDULED" as const, ch: [fb, ig], media: ["https://images.unsplash.com/photo-1528458909336-e7a0adfed0a5?w=1080"] },
    { body: "Winter sale starts Friday: 20% off all bedspreads. Message us on WhatsApp to reserve yours.", d: 2.3, st: "SCHEDULED" as const, ch: [fb], media: [] },
    { body: "Meet Rokeya, who has been stitching with us for 12 years. Her story in the caption 👇", d: 4.1, st: "DRAFT" as const, ch: [ig], media: ["https://images.unsplash.com/photo-1606744888344-493238951221?w=1080"] },
    { body: "Behind the scenes at our Jessore workshop.", d: -1.5, st: "PUBLISHED" as const, ch: [fb, ig], media: ["https://images.unsplash.com/photo-1556905055-8f358a7a47b2?w=1080"] },
    { body: "Customer favourite: the indigo cushion set is back in stock.", d: -4, st: "PUBLISHED" as const, ch: [ig], media: ["https://images.unsplash.com/photo-1584100936595-c0654b55a2e2?w=1080"] },
    { body: "Eid gifting guide: 6 handmade pieces under ৳3,000.", d: 8, st: "SCHEDULED" as const, ch: [fb, ig], media: ["https://images.unsplash.com/photo-1513519245088-0e12902e5a38?w=1080"] },
  ];
  for (const p of postSeeds) {
    const [post] = await db
      .insert(s.posts)
      .values({ body: p.body, mediaUrls: p.media, scheduledAt: days(p.d), status: p.st, authorId: pick(1), publishedAt: p.st === "PUBLISHED" ? days(p.d) : null })
      .returning();
    await db.insert(s.postTargets).values(p.ch.map((c) => ({ postId: post!.id, channelId: c.id, status: p.st === "PUBLISHED" ? ("PUBLISHED" as const) : ("PENDING" as const) })));
  }

  // 30 days of insights
  const rows: (typeof s.insightsDaily.$inferInsert)[] = [];
  for (let d = 29; d >= 0; d--) {
    const date = new Date(now - d * 86_400_000).toISOString().slice(0, 10);
    const wave = Math.sin(d / 3) * 0.25 + 1;
    rows.push({ channelId: fb.id, date, followers: 18200 + (29 - d) * 21, views: Math.round(5200 * wave), reach: Math.round(3100 * wave), engagements: Math.round(410 * wave) });
    rows.push({ channelId: ig.id, date, followers: 24100 + (29 - d) * 38, views: Math.round(8900 * wave * 1.1), reach: Math.round(4700 * wave), engagements: Math.round(760 * wave) });
  }
  await db.insert(s.insightsDaily).values(rows);
  console.log("✓ demo data loaded");
}

main()
  .then(() => pool.end())
  .catch(async (e) => {
    console.error(e);
    await pool.end();
    process.exit(1);
  });
