ALTER TABLE "contacts" ADD COLUMN "normalized_phone" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "normalized_phone" text;--> statement-breakpoint
UPDATE "contacts"
SET "normalized_phone" = CASE
  WHEN regexp_replace(coalesce("phone", ''), '\D', '', 'g') = '' THEN NULL
  WHEN regexp_replace(coalesce("phone", ''), '\D', '', 'g') ~ '^88001[3-9][0-9]{8}$'
    THEN '880' || substr(regexp_replace("phone", '\D', '', 'g'), 5)
  WHEN regexp_replace(coalesce("phone", ''), '\D', '', 'g') ~ '^8801[0-9]{9}$'
    THEN regexp_replace("phone", '\D', '', 'g')
  WHEN regexp_replace(coalesce("phone", ''), '\D', '', 'g') ~ '^01[0-9]{9}$'
    THEN '88' || regexp_replace("phone", '\D', '', 'g')
  ELSE regexp_replace("phone", '\D', '', 'g')
END;--> statement-breakpoint
UPDATE "leads" l
SET "normalized_phone" = c."normalized_phone"
FROM "contacts" c
WHERE c."id" = l."contact_id";--> statement-breakpoint
DO $$
DECLARE
  rec RECORD;
  keeper_id text;
BEGIN
  FOR rec IN
    SELECT normalized_phone
    FROM leads
    WHERE normalized_phone IS NOT NULL
    GROUP BY normalized_phone
    HAVING COUNT(*) > 1
  LOOP
    SELECT id INTO keeper_id
    FROM leads
    WHERE normalized_phone = rec.normalized_phone
    ORDER BY
      (owner_id IS NOT NULL) DESC,
      (priority = 'HIGH') DESC,
      updated_at DESC,
      created_at ASC,
      id ASC
    LIMIT 1;

    UPDATE activities
    SET lead_id = keeper_id
    WHERE lead_id IN (
      SELECT id FROM leads WHERE normalized_phone = rec.normalized_phone AND id <> keeper_id
    );

    UPDATE leads
    SET updated_at = NOW()
    WHERE id = keeper_id;

    DELETE FROM leads
    WHERE normalized_phone = rec.normalized_phone AND id <> keeper_id;
  END LOOP;
END $$;--> statement-breakpoint
CREATE INDEX "contacts_normalized_phone_idx" ON "contacts" USING btree ("normalized_phone");--> statement-breakpoint
CREATE UNIQUE INDEX "leads_normalized_phone_uq" ON "leads" USING btree ("normalized_phone");
