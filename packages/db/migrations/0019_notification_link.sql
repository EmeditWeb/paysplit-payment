ALTER TABLE "notifications" ADD COLUMN "link" text DEFAULT '/dashboard' NOT NULL;--> statement-breakpoint
-- Notifications sent before links existed open the closest page to what they were about.
UPDATE "notifications" SET "link" = CASE
  WHEN "kind" <> 'account' THEN '/transactions'
  WHEN "title" = 'Wallet created' THEN '/destinations'
  WHEN "title" = 'Beneficiary added' THEN '/destinations?tab=beneficiaries'
  WHEN "title" LIKE 'Split rule %' THEN '/split-rules'
  WHEN "title" = 'Identity verified' THEN '/dashboard'
  ELSE '/settings?tab=security'
END;
