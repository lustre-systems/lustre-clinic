import { ago, fileSize } from '../format.ts';
import type { ClinicOverview } from './ClinicCard.tsx';
import type { Tone } from './ui.tsx';

// BACKUP_STALE_AFTER_HOURS' default on the clinic server.
const STALE_BACKUP_MS = 48 * 3_600_000;
const DISK_WARNING_PERCENT = 85;
const NOT_READ = 'Not read yet';

export interface Fact {
    label: string;
    value: string;
    badge?: { label: string; tone: Tone };
}

type Details = NonNullable<ClinicOverview['details']>;

function runningFact(version: string | null, latestRelease: string | null): Fact {
    const label = 'Running version';
    if (!version) return { label, value: 'Unknown' };
    if (!latestRelease) return { label, value: version };
    if (version === latestRelease) {
        return { label, value: version, badge: { label: 'Up to date', tone: 'success' } };
    }
    return { label, value: version, badge: { label: 'Not the latest', tone: 'due' } };
}

function latestFact(latestRelease: string | null): Fact {
    return { label: 'Latest version', value: latestRelease ?? 'Could not reach GitHub' };
}

function migrationFact(migration: ClinicOverview['migration']): Fact {
    const label = 'Last migration';
    if (migration.name === null || migration.behind === null) return { label, value: 'Not in this checkout' };
    if (migration.behind === 0) return { label, value: migration.name };
    return { label, value: migration.name, badge: { label: `${migration.behind} behind`, tone: 'due' } };
}

function backupFact(details: Details | null): Fact {
    const label = 'Last backup';
    if (!details) return { label, value: NOT_READ };
    if (!details.lastBackup) return { label, value: 'None', badge: { label: 'No backup', tone: 'danger' } };

    const at = Date.parse(details.lastBackup.at);
    const value = `${ago(at)}, ${fileSize(details.lastBackup.bytes)}`;
    // Judged at the moment it was read: an old reading says nothing about backups made since.
    const wasStale = details.readAt - at > STALE_BACKUP_MS;
    if (wasStale) return { label, value, badge: { label: 'Stale', tone: 'danger' } };
    return { label, value };
}

function driveFact(details: Details | null): Fact {
    const label = 'Google Drive copy';
    if (!details) return { label, value: NOT_READ };
    if (!details.driveSignInNeededSince) return { label, value: 'No sign-in problem' };
    const since = ago(Date.parse(details.driveSignInNeededSince));
    return { label, value: `Failing since ${since}`, badge: { label: 'Sign in again', tone: 'danger' } };
}

const LICENSE_TONE: Record<NonNullable<Details['license']>['state'], Tone> = {
    active: 'success',
    ending: 'due',
    expired: 'danger',
    missing: 'neutral',
};

function licenseFact(details: Details | null): Fact {
    const label = 'License';
    if (!details) return { label, value: NOT_READ };
    const { license } = details;
    if (!license) return { label, value: 'Could not be read' };

    const until = license.until ? `, until ${license.until}` : '';
    const value = `${license.clinicId}${until}`;
    if (!license.enforced) return { label, value, badge: { label: 'Licensing off', tone: 'neutral' } };
    return { label, value, badge: { label: license.state, tone: LICENSE_TONE[license.state] } };
}

function diskFact(details: Details | null): Fact {
    const label = 'Disk used';
    if (!details) return { label, value: NOT_READ };
    if (details.diskUsedPercent === null) return { label, value: 'Could not be read' };
    const value = `${details.diskUsedPercent}%`;
    if (details.diskUsedPercent < DISK_WARNING_PERCENT) return { label, value };
    return { label, value, badge: { label: 'Nearly full', tone: 'danger' } };
}

export function clinicFacts(clinic: ClinicOverview, latestRelease: string | null): Fact[] {
    const { details } = clinic;
    return [
        runningFact(clinic.serverVersion, latestRelease),
        latestFact(latestRelease),
        migrationFact(clinic.migration),
        backupFact(details),
        driveFact(details),
        licenseFact(details),
        diskFact(details),
    ];
}
