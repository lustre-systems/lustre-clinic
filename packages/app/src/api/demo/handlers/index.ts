import type { RouterInput } from '../../types';
import { appointmentHandlers } from './appointment';
import { backupHandlers } from './backup';
import { balanceHandlers } from './balance';
import { branchHandlers } from './branch';
import { customQuestionHandlers } from './customQuestion';
import { type DemoCaller, deviceHandlers } from './device';
import { expenseHandlers } from './expense';
import { healthHandlers } from './health';
import { licenseHandlers } from './license';
import { migrationHandlers } from './migration';
import { patientHandlers } from './patient';
import { procedureHandlers } from './procedure';
import { releaseHandlers } from './release';
import { reminderHandlers } from './reminder';
import { requirementHandlers } from './requirement';
import { settingsHandlers } from './settings';
import { statsHandlers } from './stats';
import { tunnelHandlers } from './tunnel';
import { visitHandlers } from './visit';

type Handler = (input: never, caller: DemoCaller) => unknown;

type Path = {
    [M in keyof RouterInput]: `${M & string}.${keyof RouterInput[M] & string}`;
}[keyof RouterInput];

const handlers = {
    'health.check': healthHandlers.check,
    'health.clock': healthHandlers.clock,

    'release.latestApk': releaseHandlers.latestApk,

    'license.status': licenseHandlers.status,
    'license.applyCode': licenseHandlers.applyCode,

    'settings.get': settingsHandlers.get,
    'settings.update': settingsHandlers.update,
    'settings.schedule': settingsHandlers.schedule,
    'settings.setDay': settingsHandlers.setDay,
    'settings.clearDay': settingsHandlers.clearDay,

    'branch.list': branchHandlers.list,
    'branch.create': branchHandlers.create,
    'branch.update': branchHandlers.update,

    'procedure.tree': procedureHandlers.tree,
    'procedure.list': procedureHandlers.list,
    'procedure.create': procedureHandlers.create,
    'procedure.createCategory': procedureHandlers.createCategory,
    'procedure.update': procedureHandlers.update,
    'procedure.reorder': procedureHandlers.reorder,
    'procedure.addOldVisit': procedureHandlers.addOldVisit,

    'patient.search': patientHandlers.search,
    'patient.recent': patientHandlers.recent,
    'patient.byId': patientHandlers.byId,
    'patient.byPhone': patientHandlers.byPhone,
    'patient.updateRef': patientHandlers.updateRef,
    'patient.refHistory': patientHandlers.refHistory,
    'patient.create': patientHandlers.create,
    'patient.update': patientHandlers.update,
    'patient.delete': patientHandlers.delete,

    'customQuestion.list': customQuestionHandlers.list,
    'customQuestion.create': customQuestionHandlers.create,
    'customQuestion.update': customQuestionHandlers.update,
    'customQuestion.reorder': customQuestionHandlers.reorder,

    'appointment.byDate': appointmentHandlers.byDate,
    'appointment.byId': appointmentHandlers.byId,
    'appointment.missed': appointmentHandlers.missed,
    'appointment.create': appointmentHandlers.create,
    'appointment.walkIn': appointmentHandlers.walkIn,
    'appointment.update': appointmentHandlers.update,
    'appointment.markLabReady': appointmentHandlers.markLabReady,
    'appointment.cancel': appointmentHandlers.cancel,
    'appointment.awaitPayment': appointmentHandlers.awaitPayment,

    'visit.byId': visitHandlers.byId,
    'visit.byAppointment': visitHandlers.byAppointment,
    'visit.pendingNextProcedures': visitHandlers.pendingNextProcedures,
    'visit.pendingNext': visitHandlers.pendingNext,
    'visit.checkIn': visitHandlers.checkIn,
    'visit.setProcedures': visitHandlers.setProcedures,
    'visit.setPrice': visitHandlers.setPrice,
    'visit.checkOut': visitHandlers.checkOut,
    'visit.recordPayment': visitHandlers.recordPayment,
    'visit.reopen': visitHandlers.reopen,
    'visit.setPaid': visitHandlers.setPaid,
    'visit.setPaidMethod': visitHandlers.setPaidMethod,
    'visit.delete': visitHandlers.delete,
    'visit.deletePayment': visitHandlers.deletePayment,

    'balance.outstanding': balanceHandlers.outstanding,
    'balance.byPatient': balanceHandlers.byPatient,
    'balance.settle': balanceHandlers.settle,
    'balance.summary': balanceHandlers.summary,
    'balance.takings': balanceHandlers.takings,

    'reminder.pending': reminderHandlers.pending,
    'reminder.markSent': reminderHandlers.markSent,
    'reminder.markSkipped': reminderHandlers.markSkipped,
    'reminder.dismissToday': reminderHandlers.dismissToday,
    'reminder.resumeToday': reminderHandlers.resumeToday,

    'requirement.names': requirementHandlers.names,
    'requirement.setNameActive': requirementHandlers.setNameActive,
    'requirement.byPatient': requirementHandlers.byPatient,
    'requirement.followUp': requirementHandlers.followUp,
    'requirement.add': requirementHandlers.add,
    'requirement.markRequested': requirementHandlers.markRequested,
    'requirement.undoRequested': requirementHandlers.undoRequested,
    'requirement.markDone': requirementHandlers.markDone,
    'requirement.undoDone': requirementHandlers.undoDone,
    'requirement.remove': requirementHandlers.remove,

    'stats.summary': statsHandlers.summary,
    'stats.overview': statsHandlers.overview,
    'stats.trend': statsHandlers.trend,

    'expense.categories': expenseHandlers.categories,
    'expense.createCategory': expenseHandlers.createCategory,
    'expense.updateCategory': expenseHandlers.updateCategory,
    'expense.list': expenseHandlers.list,
    'expense.create': expenseHandlers.create,
    'expense.update': expenseHandlers.update,

    'backup.status': backupHandlers.status,
    'backup.signInConfig': backupHandlers.signInConfig,
    'backup.linkDrive': backupHandlers.linkDrive,

    'migration.progress': migrationHandlers.progress,

    'tunnel.state': tunnelHandlers.state,
    'tunnel.invite': tunnelHandlers.invite,
    'tunnel.joined': tunnelHandlers.joined,
    'tunnel.report': tunnelHandlers.report,
    'tunnel.count': tunnelHandlers.count,
    'tunnel.rolledBack': tunnelHandlers.rolledBack,

    'device.me': deviceHandlers.me,
    'device.redeem': deviceHandlers.redeem,
    'device.devRole': deviceHandlers.devRole,
    'device.grants': deviceHandlers.grants,
    'device.issue': deviceHandlers.issue,
    'device.revoke': deviceHandlers.revoke,
    'device.setRequireProvisioning': settingsHandlers.setRequireProvisioning,
} as const satisfies Record<Path, Handler>;

export function hasHandler(path: string): path is Path {
    return Object.hasOwn(handlers, path);
}

export function resolve(path: Path, input: unknown, caller: DemoCaller): unknown {
    return handlers[path](input as never, caller);
}
