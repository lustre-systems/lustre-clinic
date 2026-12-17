-- Hand-written, like 0028. One license row per server; the clinic ID is made
-- by the server on first read, so a restore keeps the ID the codes were issued for.
CREATE TABLE IF NOT EXISTS "license" (
    "id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
    "clinic_id" text NOT NULL,
    "code" text,
    "until" date,
    "issued_at" timestamp with time zone,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "license_single_row" CHECK ("license"."id" = 1)
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "license_history" (
    "id" uuid PRIMARY KEY NOT NULL,
    "at" timestamp with time zone DEFAULT now() NOT NULL,
    "until" date NOT NULL,
    "kind" text NOT NULL,
    "issued_at" timestamp with time zone NOT NULL,
    CONSTRAINT "license_history_kind_valid" CHECK ("license_history"."kind" IN ('activated', 'extended'))
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "license_history_at_idx" ON "license_history" ("at");
