export { RequestError } from './client';
export { useGeneralClinic } from './clinicType';
export type { BookedProcedure, PatientRef } from './day';
export { amend, api, arrive, checkInTimes, closeVisit, visitForAppointment } from './day';
export type { QueryResult } from './hooks';
export { useLocalMutation, useLocalQuery } from './hooks';
export type {
    Appointment,
    AppointmentProcedure,
    Branch,
    ClinicDay,
    EmbeddedPatient,
    FollowUp,
    FollowUpItem,
    Patient,
    PatientRequirement,
    PendingReminder,
    ProcedureCategory,
    ProcedureRow,
    Requirement,
    RequirementChoice,
    RequirementName,
    Visit,
    VisitPayment,
} from './types';
