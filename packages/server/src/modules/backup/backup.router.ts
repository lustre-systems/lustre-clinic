import { backupProcedure, backupSetupProcedure, router } from '../../trpc/init.ts';
import { linkDriveInput } from './backup.schema.ts';
import { backupService } from './backup.service.ts';

export const backupRouter = router({
    status: backupProcedure.query(() => backupService.status()),
    signInConfig: backupProcedure.query(() => backupService.signInConfig()),
    linkDrive: backupSetupProcedure
        .input(linkDriveInput)
        .mutation(({ input }) => backupService.linkDrive(input)),
});
