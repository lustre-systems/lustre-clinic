-- Hand-written, like 0027. Every patient belongs to a branch. Existing patients
-- take the branch of their latest visit; a synthetic opening-balance or
-- undated import only counts when the patient has no real visit. A patient who
-- never visited takes the branch of their latest booking, preferring one that
-- was not cancelled or missed. Patients with no appointments at all stay null.
ALTER TABLE "patients" ADD COLUMN IF NOT EXISTS "branch_id" uuid REFERENCES "branches"("id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "patients_branch_id_idx" ON "patients" ("branch_id");--> statement-breakpoint
UPDATE "patients" SET "branch_id" = "latest"."branch_id"
FROM (
    SELECT DISTINCT ON ("appointments"."patient_id") "appointments"."patient_id", "appointments"."branch_id"
    FROM "appointments"
    LEFT JOIN "visits" ON "visits"."appointment_id" = "appointments"."id"
    ORDER BY "appointments"."patient_id",
        "visits"."id" IS NULL,
        "appointments"."status" IN ('cancelled', 'no_show'),
        "appointments"."is_opening_balance",
        "appointments"."date_unknown",
        "appointments"."starts_at" DESC,
        "visits"."checked_in_at" DESC NULLS LAST
) AS "latest"
WHERE "patients"."id" = "latest"."patient_id" AND "patients"."branch_id" IS NULL;
