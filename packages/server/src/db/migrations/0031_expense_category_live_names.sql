-- Hand-written, like 0030. A deleted (inactive) category keeps its name on old
-- expenses, so only live categories need distinct names; the clinic can make a
-- new one with the name of a deleted one.
DROP INDEX IF EXISTS "expense_categories_name_unique";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "expense_categories_live_name_unique" ON "expense_categories" (lower("name")) WHERE "active";
