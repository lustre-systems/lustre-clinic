ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "tunnel_rolled_back_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "tunnel_rollback" text;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tunnel_days" (
	"device_id" uuid NOT NULL REFERENCES "devices"("id") ON DELETE CASCADE,
	"day" date NOT NULL,
	"worked" integer DEFAULT 0 NOT NULL,
	"failed" integer DEFAULT 0 NOT NULL,
	"offline" integer DEFAULT 0 NOT NULL,
	"fallbacks" integer DEFAULT 0 NOT NULL,
	"slowest_ms" integer DEFAULT 0 NOT NULL,
	"rollbacks" integer DEFAULT 0 NOT NULL,
	PRIMARY KEY ("device_id", "day")
);
