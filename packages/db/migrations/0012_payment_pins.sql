CREATE TABLE "payment_pins" (
	"member_id" text PRIMARY KEY NOT NULL,
	"pin_hash" text NOT NULL,
	"failed_tries" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_pins_failed_tries_range" CHECK ("payment_pins"."failed_tries" between 0 and 4)
);
--> statement-breakpoint
ALTER TABLE "payment_pins" ADD CONSTRAINT "payment_pins_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;