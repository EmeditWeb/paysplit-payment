ALTER TABLE "kyc_checks" ADD COLUMN "liveness_challenge" text;--> statement-breakpoint
ALTER TABLE "kyc_checks" ADD COLUMN "liveness_challenge_expires_at" timestamp with time zone;