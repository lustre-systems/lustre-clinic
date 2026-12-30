-- Hand-written, like 0030. What a patient has to do before a procedure: the clinic's own
-- names, the names a procedure adds by itself, and the rows on each patient. Everything is
-- new, so there is nothing to backfill and a phone on the version before never sees it.
CREATE TABLE IF NOT EXISTS "requirements" (
    "id" uuid PRIMARY KEY NOT NULL,
    "name" text NOT NULL,
    "active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "requirements_name_unique" ON "requirements" (lower("name"));--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "procedure_requirements" (
    "id" uuid PRIMARY KEY NOT NULL,
    "procedure_id" uuid NOT NULL REFERENCES "procedure_types"("id"),
    "requirement_id" uuid NOT NULL REFERENCES "requirements"("id"),
    "sort_order" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "procedure_requirements_once" UNIQUE ("procedure_id", "requirement_id")
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "patient_requirements" (
    "id" uuid PRIMARY KEY NOT NULL,
    "patient_id" uuid NOT NULL REFERENCES "patients"("id") ON DELETE CASCADE,
    "requirement_id" uuid NOT NULL REFERENCES "requirements"("id"),
    "procedure_id" uuid REFERENCES "procedure_types"("id"),
    "appointment_id" uuid REFERENCES "appointments"("id") ON DELETE SET NULL,
    "plan_visit_id" uuid REFERENCES "visits"("id") ON DELETE SET NULL,
    "status" text DEFAULT 'pending' NOT NULL,
    "note" text,
    "added_at" timestamp with time zone DEFAULT now() NOT NULL,
    "added_by" text,
    "requested_at" timestamp with time zone,
    "requested_by" text,
    "requested_via" text,
    "done_at" timestamp with time zone,
    "done_by" text,
    "removed_at" timestamp with time zone,
    "removed_by" text,
    CONSTRAINT "patient_requirements_status_valid" CHECK ("status" IN ('pending', 'requested', 'done')),
    CONSTRAINT "patient_requirements_requested_via_valid" CHECK ("requested_via" IN ('whatsapp', 'in_person'))
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "patient_requirements_patient_id_idx" ON "patient_requirements" ("patient_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "patient_requirements_appointment_id_idx" ON "patient_requirements" ("appointment_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "patient_requirements_open_idx" ON "patient_requirements" ("status") WHERE "removed_at" IS NULL AND "status" <> 'done';--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "requirement_template" text DEFAULT 'Hello {{name}}, please do the following before {{visit}}: {{requirements}}. Thank you, {{clinic}}.' NOT NULL;
