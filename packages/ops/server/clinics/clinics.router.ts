import { z } from 'zod';
import { procedure, router } from '../trpc.ts';
import { clinicsService } from './clinics.service.ts';
import { switchTunnelInput } from './phones.ts';

const clinicInput = z.object({ id: z.string() });

export const clinicsRouter = router({
    list: procedure.query(() => clinicsService.list()),
    checkAll: procedure.mutation(() => clinicsService.checkAll()),
    readDetails: procedure.input(clinicInput).mutation(({ input }) => clinicsService.readDetails(input.id)),
    readPhones: procedure.input(clinicInput).mutation(({ input }) => clinicsService.readPhones(input.id)),
    switchTunnel: procedure
        .input(switchTunnelInput)
        .mutation(({ input }) => clinicsService.switchTunnel(input.id, input.deviceId, input.on)),
});
