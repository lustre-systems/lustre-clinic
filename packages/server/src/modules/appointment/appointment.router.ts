import { clinicProcedure, router } from '../../trpc/init.ts';
import {
    awaitPaymentInput,
    byDateInput,
    byIdInput,
    cancelAppointmentInput,
    createAppointmentInput,
    markLabReadyInput,
    missedInput,
    updateAppointmentInput,
    walkInInput,
} from './appointment.schema.ts';
import { appointmentService } from './appointment.service.ts';

export const appointmentRouter = router({
    byDate: clinicProcedure.input(byDateInput).query(({ input }) => appointmentService.byDate(input)),

    byId: clinicProcedure.input(byIdInput).query(({ input }) => appointmentService.byId(input.id)),

    missed: clinicProcedure.input(missedInput).query(({ input }) => appointmentService.missed(input)),

    create: clinicProcedure
        .input(createAppointmentInput)
        .mutation(({ input, ctx }) => appointmentService.create(input, ctx.caller.label)),

    walkIn: clinicProcedure
        .input(walkInInput)
        .mutation(({ input, ctx }) => appointmentService.walkIn(input, ctx.caller.label)),

    update: clinicProcedure
        .input(updateAppointmentInput)
        .mutation(({ input, ctx }) => appointmentService.update(input, ctx.caller.label)),

    markLabReady: clinicProcedure
        .input(markLabReadyInput)
        .mutation(({ input }) => appointmentService.markLabReady(input.id)),

    cancel: clinicProcedure
        .input(cancelAppointmentInput)
        .mutation(({ input }) => appointmentService.cancel(input.id)),

    awaitPayment: clinicProcedure
        .input(awaitPaymentInput)
        .mutation(({ input }) => appointmentService.awaitPayment(input.id, input.offsetMinutes)),
});
