import { appointmentRouter } from '../modules/appointment/appointment.router.ts';
import { backupRouter } from '../modules/backup/backup.router.ts';
import { balanceRouter } from '../modules/balance/balance.router.ts';
import { branchRouter } from '../modules/branch/branch.router.ts';
import { customQuestionRouter } from '../modules/customQuestion/customQuestion.router.ts';
import { deviceRouter } from '../modules/device/device.router.ts';
import { expenseRouter } from '../modules/expense/expense.router.ts';
import { healthRouter } from '../modules/health/health.router.ts';
import { licenseRouter } from '../modules/license/license.router.ts';
import { migrationRouter } from '../modules/migration/migration.router.ts';
import { patientRouter } from '../modules/patient/patient.router.ts';
import { procedureRouter } from '../modules/procedure/procedure.router.ts';
import { releaseRouter } from '../modules/release/release.router.ts';
import { reminderRouter } from '../modules/reminder/reminder.router.ts';
import { requirementRouter } from '../modules/requirement/requirement.router.ts';
import { settingsRouter } from '../modules/settings/settings.router.ts';
import { statsRouter } from '../modules/stats/stats.router.ts';
import { tunnelRouter } from '../modules/tunnel/tunnel.router.ts';
import { versionProcedure } from '../modules/version/version.router.ts';
import { visitRouter } from '../modules/visit/visit.router.ts';
import { router } from './init.ts';

export const appRouter = router({
    health: healthRouter,
    settings: settingsRouter,
    branch: branchRouter,
    procedure: procedureRouter,
    patient: patientRouter,
    customQuestion: customQuestionRouter,
    appointment: appointmentRouter,
    visit: visitRouter,
    balance: balanceRouter,
    reminder: reminderRouter,
    requirement: requirementRouter,
    stats: statsRouter,
    expense: expenseRouter,
    backup: backupRouter,
    migration: migrationRouter,
    release: releaseRouter,
    device: deviceRouter,
    license: licenseRouter,
    tunnel: tunnelRouter,
    version: versionProcedure,
});

export type AppRouter = typeof appRouter;
