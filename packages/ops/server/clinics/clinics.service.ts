import { DATABASE_PATH } from '../config.ts';
import { type ClinicDetails, readDetails } from './details.ts';
import { checkHealth, type HealthCheck } from './health.ts';
import { type Clinic, findClinic, listClinics } from './inventory.ts';
import { describeMigration, type MigrationState, readMigrations, readNewestRelease } from './release.ts';
import { ClinicStore } from './store.ts';

const CHECK_EVERY_MS = 5 * 60_000;
const RECENT_CHECKS = 48;

const store = new ClinicStore(DATABASE_PATH);

interface ClinicOverview {
    id: string;
    latest: HealthCheck | null;
    serverVersion: string | null;
    migration: MigrationState;
    recent: HealthCheck[];
    details: ClinicDetails | null;
}

async function check(clinic: Clinic): Promise<void> {
    const result = await checkHealth(clinic);
    store.addCheck(clinic.id, result);
}

export const clinicsService = {
    async list(): Promise<{ newestRelease: string | null; clinics: ClinicOverview[] }> {
        const [clinics, migrations, newestRelease] = await Promise.all([
            listClinics(),
            readMigrations(),
            readNewestRelease(),
        ]);

        const overviews: ClinicOverview[] = [];
        for (const { id } of clinics) {
            const recent = store.recentChecks(id, RECENT_CHECKS);
            const answer = store.lastAnswer(id);
            overviews.push({
                id,
                latest: recent[0] ?? null,
                serverVersion: answer?.serverVersion ?? null,
                migration: describeMigration(answer?.migration ?? null, migrations),
                recent,
                details: store.details(id),
            });
        }
        return { newestRelease, clinics: overviews };
    },

    async checkAll(): Promise<void> {
        const clinics = await listClinics();
        await Promise.all(clinics.map(check));
    },

    async readDetails(id: string): Promise<void> {
        const clinic = await findClinic(id);
        const details = await readDetails(clinic);
        store.saveDetails(id, details);
    },
};

// HTTP only. The clinic server posts every SSH login to Discord, so SSH reads wait for a click.
export async function watchClinics(): Promise<never> {
    while (true) {
        try {
            await clinicsService.checkAll();
        } catch (error) {
            console.error('clinic check failed', error);
        }
        await Bun.sleep(CHECK_EVERY_MS);
    }
}
