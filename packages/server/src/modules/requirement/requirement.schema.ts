import { MAX_REQUIREMENT_NAME, MAX_REQUIREMENT_NOTE, toldViaSchema } from '@lustre/shared';
import { z } from 'zod';

const MAX_AT_ONCE = 50;

const requirementName = z.string().trim().min(1).max(MAX_REQUIREMENT_NAME);

/** A name from the clinic's list by its ID, or a new one as it was typed. */
export const requirementChoice = z.union([z.object({ id: z.uuid() }), z.object({ name: requirementName })]);

export const requirementChoices = z.array(requirementChoice).max(MAX_AT_ONCE);

const note = z
    .string()
    .trim()
    .max(MAX_REQUIREMENT_NOTE)
    .nullish()
    .transform((value) => (value === undefined ? undefined : value || null));

const ids = z.array(z.uuid()).min(1).max(MAX_AT_ONCE);

export const setNameActiveInput = z.object({ id: z.uuid(), active: z.boolean() });

export const byPatientInput = z.object({ patientId: z.uuid() });

export const addRequirementsInput = z.object({
    patientId: z.uuid(),
    requirements: requirementChoices.min(1),
});

export const markRequestedInput = z.object({ ids, via: toldViaSchema });

export const markDoneInput = z.object({ ids, note });

export const requirementIdsInput = z.object({ ids });

export const requirementIdInput = z.object({ id: z.uuid() });

export type RequirementChoice = z.infer<typeof requirementChoice>;
export type AddRequirementsInput = z.infer<typeof addRequirementsInput>;
export type MarkRequestedInput = z.infer<typeof markRequestedInput>;
export type MarkDoneInput = z.input<typeof markDoneInput>;
