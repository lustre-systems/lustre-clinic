import { licenseApplyInputSchema } from '@lustre/shared';
import { deviceProcedure, router } from '../../trpc/init.ts';
import { deviceService } from '../device/device.service.ts';
import { licenseService } from './license.service.ts';

export const licenseRouter = router({
    status: deviceProcedure.query(() => licenseService.status()),

    applyCode: deviceProcedure
        .input(licenseApplyInputSchema)
        .use(({ ctx, next }) => {
            deviceService.assertAppliesLicense(ctx.caller);
            return next();
        })
        .mutation(({ input }) => licenseService.apply(input.code)),
});
