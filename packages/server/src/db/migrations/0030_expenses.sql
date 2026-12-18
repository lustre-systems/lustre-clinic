-- Hand-written, like 0029. Monthly costs the clinic pays outside procedures (the
-- lab bill first). Lab is seeded with the fixed ID the app and the phone-only
-- clinic file also use.
CREATE TABLE IF NOT EXISTS "expense_categories" (
    "id" uuid PRIMARY KEY NOT NULL,
    "name" text NOT NULL,
    "active" boolean DEFAULT true NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "expense_categories_name_unique" ON "expense_categories" (lower("name"));--> statement-breakpoint
INSERT INTO "expense_categories" ("id", "name") VALUES ('00000000-0000-7000-8000-000000000001', 'Lab')
ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "expenses" (
    "id" uuid PRIMARY KEY NOT NULL,
    "category_id" uuid NOT NULL REFERENCES "expense_categories"("id"),
    "month" date NOT NULL,
    "amount" integer NOT NULL,
    "branch_id" uuid REFERENCES "branches"("id"),
    "note" text,
    "active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "expenses_month_first_day" CHECK (EXTRACT(DAY FROM "expenses"."month") = 1),
    CONSTRAINT "expenses_amount_positive" CHECK ("expenses"."amount" > 0)
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "expenses_month_idx" ON "expenses" ("month");
