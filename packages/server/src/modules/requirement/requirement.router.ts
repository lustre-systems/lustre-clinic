import { clinicProcedure, router, setupProcedure } from '../../trpc/init.ts';
import {
    addRequirementsInput,
    byPatientInput,
    markDoneInput,
    markRequestedInput,
    requirementIdInput,
    requirementIdsInput,
    setNameActiveInput,
} from './requirement.schema.ts';
import { requirementService } from './requirement.service.ts';

export const requirementRouter = router({
    names: clinicProcedure.query(() => requirementService.names()),

    setNameActive: setupProcedure
        .input(setNameActiveInput)
        .mutation(({ input }) => requirementService.setNameActive(input.id, input.active)),

    byPatient: clinicProcedure
        .input(byPatientInput)
        .query(({ input }) => requirementService.byPatient(input.patientId)),

    followUp: clinicProcedure.query(() => requirementService.followUp()),

    add: clinicProcedure
        .input(addRequirementsInput)
        .mutation(({ input, ctx }) => requirementService.add(input, ctx.caller.label)),

    markRequested: clinicProcedure
        .input(markRequestedInput)
        .mutation(({ input, ctx }) => requirementService.markRequested(input, ctx.caller.label)),

    undoRequested: clinicProcedure
        .input(requirementIdsInput)
        .mutation(({ input }) => requirementService.undoRequested(input.ids)),

    markDone: clinicProcedure
        .input(markDoneInput)
        .mutation(({ input, ctx }) => requirementService.markDone(input, ctx.caller.label)),

    undoDone: clinicProcedure
        .input(requirementIdsInput)
        .mutation(({ input }) => requirementService.undoDone(input.ids)),

    remove: clinicProcedure
        .input(requirementIdInput)
        .mutation(({ input, ctx }) => requirementService.remove(input.id, ctx.caller.label)),
});
