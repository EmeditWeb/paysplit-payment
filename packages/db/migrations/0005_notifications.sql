CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notifications_member" ON "notifications" USING btree ("member_id","created_at");--> statement-breakpoint
-- Setup that was done before the bell existed shows up in it too, already read.
INSERT INTO "notifications" ("member_id", "kind", "title", "body", "read_at", "created_at")
SELECT "member_id", 'account', 'Wallet created', "name" || ' is ready for your salary splits.', now(), "created_at" FROM "wallets"
UNION ALL
SELECT "member_id", 'account', 'Beneficiary added', "resolved_account_name" || ', ' || "bank_name" || '.', now(), "created_at" FROM "beneficiaries"
UNION ALL
SELECT "member_id", 'account', 'Split rule added', "name", now(), "created_at" FROM "split_rules";
