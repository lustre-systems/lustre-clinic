import { DATABASE_PATH } from '../config.ts';
import { type ClinicDetails, readDetails } from './details.ts';
import { checkHealth, type HealthCheck } from './health.ts';
import { type Clinic, findClinic, listClinics } from './inventory.ts';
import { type ClinicPhones, readPhones, switchTunnel } from './phones.ts';
import { describeMigration, type MigrationState, readLatestRelease, readMigrations } from './release.ts';
import { ClinicStore } from './store.ts';

const CHECK_EVERY_MS = 5 * 60_000;
const RECENT_CHECKS = 48;

const store = new ClinicStore(DATABASE_PATH);
let latestRelease: string | null = null;

interface ClinicOverview {
    id: string;
    latest: HealthCheck | null;
    serverVersion: string | null;
    migration: MigrationState;
    recent: HealthCheck[];
    details: ClinicDetails | null;
    phones: ClinicPhones | null;
}

async function check(clinic: Clinic): Promise<void> {
    const result = await checkHealth(clinic);
    store.addCheck(clinic.id, result);
}

async function refreshLatestRelease(): Promise<void> {
    try {
        latestRelease = await readLatestRelease();
    } catch (error) {
        // The clinics are still worth checking while GitHub is not answering.
        console.warn('could not read the latest release', error);
    }
}

export const clinicsService = {
    async list(): Promise<{ latestRelease: string | null; clinics: ClinicOverview[] }> {
        const [clinics, migrations] = await Promise.all([listClinics(), readMigrations()]);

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
                phones: store.phones(id),
            });
        }
        return { latestRelease, clinics: overviews };
    },

    async checkAll(): Promise<void> {
        const clinics = await listClinics();
        await Promise.all([refreshLatestRelease(), ...clinics.map(check)]);
    },

    async readDetails(id: string): Promise<void> {
        const clinic = await findClinic(id);
        const details = await readDetails(clinic);
        store.saveDetails(id, details);
    },

    async readPhones(id: string): Promise<void> {
        const clinic = await findClinic(id);
        const phones = await readPhones(clinic);
        store.savePhones(id, phones);
    },

    async switchTunnel(id: string, deviceId: string, on: boolean): Promise<void> {
        const clinic = await findClinic(id);
        const phones = await switchTunnel(clinic, deviceId, on);
        store.savePhones(id, phones);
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
