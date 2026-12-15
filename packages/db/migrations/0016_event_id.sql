ALTER TABLE "audit_log" ADD COLUMN "event_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "audit_log_event" ON "audit_log" USING btree ("event_id");