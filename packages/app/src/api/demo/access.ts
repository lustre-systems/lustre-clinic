import { ERROR_CODE, managesClinic, seesPayments, seesStats, viewOf } from '@lustre/shared';
import { authorizeDemo, type DemoCaller } from './handlers/device';
import { DemoError } from './rules';

const PUBLIC = new Set(['health.check', 'health.clock', 'release.latestApk', 'device.me', 'device.redeem']);

const PAYMENT = new Set([
    'balance.outstanding',
    'balance.byPatient',
    'balance.settle',
    'visit.recordPayment',
    'visit.setPaid',
    'visit.setPaidMethod',
    'visit.deletePayment',
]);

const STATS = new Set([
    'balance.summary',
    'balance.takings',
    'stats.summary',
    'stats.overview',
    'stats.trend',
    'expense.categories',
    'expense.createCategory',
    'expense.updateCategory',
    'expense.list',
    'expense.create',
    'expense.update',
]);

const SETUP = new Set([
    'branch.create',
    'branch.update',
    'settings.setDay',
    'settings.clearDay',
    'procedure.create',
    'procedure.createCategory',
    'procedure.update',
    'procedure.reorder',
    'customQuestion.create',
    'customQuestion.update',
    'customQuestion.reorder',
    'backup.linkDrive',
    'requirement.setNameActive',
]);

const CLINIC_FIELDS = [
    'clinicName',
    'clinicPhone',
    'patientRefNext',
    'requireAge',
    'requireGender',
    'clinicType',
    'requirementTemplate',
];

const ADMIN = new Set(['device.grants', 'device.issue', 'device.revoke', 'device.setRequireProvisioning']);

const VISIT_ANSWERS = new Set([
    'visit.byId',
    'visit.byAppointment',
    'visit.setProcedures',
    'visit.setPrice',
    'visit.checkOut',
    'visit.reopen',
]);

function forbidden(what: string): DemoError {
    return new DemoError(ERROR_CODE.ROLE_FORBIDDEN, `this role may not ${what}`, 403);
}

export function admit(path: string, token: string | null, input?: unknown): DemoCaller {
    if (PUBLIC.has(path)) return { token, deviceId: null, role: null, label: null };
    const caller = authorizeDemo(token);
    if (PAYMENT.has(path) && !seesPayments(caller.role)) throw forbidden('see payments');
    if (STATS.has(path) && !seesStats(caller.role)) throw forbidden("see the clinic's figures");
    if (path === 'visit.reopen' && !seesPayments(caller.role)) throw forbidden('reopen a finished visit');
    if (SETUP.has(path) && !managesClinic(caller.role)) throw forbidden('change how the clinic is set up');
    const fields = input && typeof input === 'object' ? Object.keys(input) : [];
    if (
        path === 'settings.update' &&
        !managesClinic(caller.role) &&
        fields.some((f) => CLINIC_FIELDS.includes(f))
    ) {
        throw forbidden('change how the clinic is set up');
    }
    if (ADMIN.has(path) && caller.role !== 'admin') throw forbidden('manage roles');
    return caller;
}

export function inputFor(path: string, input: unknown, caller: DemoCaller): unknown {
    if (path !== 'patient.updateRef' || !caller.role || !input || typeof input !== 'object') return input;
    return { ...input, editedBy: viewOf(caller.role) };
}

function withheld<T extends object>(row: T, fields: readonly string[]): T {
    return { ...row, ...Object.fromEntries(fields.map((field) => [field, null])) };
}

function withheldVisit(visit: { completedAt: unknown; procedures: object[] }): object {
    const unpaid = withheld(visit, ['payments', 'paidTotal', 'balance']);
    if (visit.completedAt === null) return unpaid;
    return {
        ...withheld(unpaid, ['chargedTotal', 'computedTotal']),
        procedures: visit.procedures.map((line) => withheld(line, ['unitPrice', 'lineTotal'])),
    };
}

interface HistoryEntry {
    completedAt: unknown;
    isImported: boolean;
    isOpeningBalance: boolean;
}

function withheldCost(path: string, output: object): object {
    if (path === 'procedure.list') return (output as object[]).map((row) => withheld(row, ['cost']));
    if (path === 'procedure.tree') {
        return (output as { children: object[] }[]).map((node) => ({
            ...withheld(node, ['cost']),
            children: node.children.map((child) => withheld(child, ['cost'])),
        }));
    }
    return output;
}

export function shownTo(path: string, answer: unknown, caller: DemoCaller): unknown {
    if (!answer || typeof answer !== 'object') return answer;
    const output = seesStats(caller.role) ? answer : withheldCost(path, answer);
    if (seesPayments(caller.role)) return output;
    if (path === 'migration.progress') return withheld(output, ['openingBalanceTotal']);
    if (VISIT_ANSWERS.has(path)) return withheldVisit(output as Parameters<typeof withheldVisit>[0]);
    if (path === 'patient.byId') {
        const detail = output as { history: HistoryEntry[] };
        return {
            ...detail,
            history: detail.history.map((entry) => {
                const past = entry.completedAt !== null || entry.isImported || entry.isOpeningBalance;
                const fields = past
                    ? ['paidTotal', 'balance', 'chargedTotal', 'computedTotal']
                    : ['paidTotal', 'balance'];
                return withheld(entry, fields);
            }),
        };
    }
    return output;
}
