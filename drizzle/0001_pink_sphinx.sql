ALTER TABLE "activities" ADD COLUMN "meta" jsonb;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "need" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "call_status" text;