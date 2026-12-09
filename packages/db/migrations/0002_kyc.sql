CREATE TABLE "kyc_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" text NOT NULL,
	"method" text NOT NULL,
	"provider" text NOT NULL,
	"id_number_masked" text NOT NULL,
	"id_number_hash" text NOT NULL,
	"id_number_encrypted" text NOT NULL,
	"name_matched" boolean,
	"selfie_attempts" integer DEFAULT 0 NOT NULL,
	"selfie_confidence" real,
	"status" text NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "country" text;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "phone_number" text;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "kyc_status" text DEFAULT 'not_started' NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "kyc_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "kyc_checks" ADD CONSTRAINT "kyc_checks_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "kyc_checks_member" ON "kyc_checks" USING btree ("member_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "kyc_checks_one_approval_per_id" ON "kyc_checks" USING btree ("id_number_hash") WHERE "kyc_checks"."status" = 'approved';--> statement-breakpoint
-- Status values are enforced by Postgres too, not only by the application.
ALTER TABLE "members" ADD CONSTRAINT "members_kyc_status_valid" CHECK ("kyc_status" in ('not_started', 'in_progress', 'pending_review', 'action_required', 'approved', 'rejected', 'reverification_required'));--> statement-breakpoint
ALTER TABLE "kyc_checks" ADD CONSTRAINT "kyc_checks_status_valid" CHECK ("status" in ('not_started', 'in_progress', 'pending_review', 'action_required', 'approved', 'rejected', 'reverification_required'));--> statement-breakpoint
ALTER TABLE "kyc_checks" ADD CONSTRAINT "kyc_checks_method_valid" CHECK ("method" in ('bvn', 'nin'));--> statement-breakpoint
ALTER TABLE "kyc_checks" ADD CONSTRAINT "kyc_checks_masked_shape" CHECK ("id_number_masked" ~ '^[0-9]{3}\*{4}[0-9]{4}$');
