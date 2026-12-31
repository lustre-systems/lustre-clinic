ALTER TABLE "role_grants" ADD COLUMN IF NOT EXISTS "tailnet_key_id" text;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "tailnet_node_id" text UNIQUE;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "tunnel_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "tunnel_report" jsonb;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "tunnel_reported_at" timestamp with time zone;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tailnet_removals" (
	"node_id" text PRIMARY KEY NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL
);
