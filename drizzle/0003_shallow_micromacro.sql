CREATE TYPE "public"."priority" AS ENUM('LOW', 'MEDIUM', 'HIGH');--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "priority" "priority" DEFAULT 'MEDIUM' NOT NULL;--> statement-breakpoint
CREATE INDEX "leads_priority_idx" ON "leads" USING btree ("priority");