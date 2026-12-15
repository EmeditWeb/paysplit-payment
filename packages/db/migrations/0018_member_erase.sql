ALTER TABLE "members" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
-- Rows can still never be changed. A row can be deleted once it is 90 days old (never a staff action), or when the
-- transaction erasing that member names them with set_config('paysplit.erase_member', <id>, true). Only the code
-- that deletes a member who has no money history does that, after their sign-in was deleted.
CREATE OR REPLACE FUNCTION audit_log_guard() RETURNS trigger AS $$
DECLARE
  erasing text := nullif(current_setting('paysplit.erase_member', true), '');
BEGIN
  IF TG_OP = 'DELETE' AND erasing IS NOT NULL AND (OLD.member_id = erasing OR OLD.actor_id = erasing) THEN
    RETURN OLD;
  END IF;
  IF TG_OP = 'DELETE' AND OLD.category <> 'staff' AND OLD.created_at < now() - interval '90 days' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'audit_log rows can not be changed, and only non-staff rows older than 90 days can be deleted';
END;
$$ LANGUAGE plpgsql;
