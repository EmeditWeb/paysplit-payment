ALTER TABLE "members" ADD COLUMN "account_id" text DEFAULT (100000000 + floor(random() * 900000000))::bigint::text NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "username" text;--> statement-breakpoint
CREATE UNIQUE INDEX "members_account_id" ON "members" USING btree ("account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "members_username" ON "members" USING btree ("username");--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_account_id_shape" CHECK ("members"."account_id" ~ '^[1-9][0-9]{8}$');--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_username_shape" CHECK ("members"."username" ~ '^[a-z][a-z0-9_]{2,19}$');