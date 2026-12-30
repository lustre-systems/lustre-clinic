import type {
    AppointmentChannel,
    AppointmentStatus,
    ClinicType,
    LabStatus,
    PaymentMethod,
    RequirementStatus,
    ToldVia,
    Tooth,
    WhatsAppApp,
} from '@lustre/shared';

export interface EmbeddedPatient {
    id: string;
    ref: string;
    name: string;
    phone: string;
}

export interface AppointmentProcedure {
    id: string;
    procedureId: string;
    name: string;
    quantity: number;
    tooth: Tooth | null;
    note: string | null;
    quotedPrice: number | null;
}

export interface Appointment {
    id: string;
    ref: string;
    patientId: string;
    branchId: string;
    startsAt: string;
    durationMinutes: number;
    procedures: AppointmentProcedure[];
    note: string | null;
    status: AppointmentStatus;
    channel: AppointmentChannel;
    labStatus: LabStatus | null;
    createdAt: string;
    updatedAt: string;
    patient: EmbeddedPatient;
    /** Missing from a server older than this app. */
    requirements?: Requirement[];
}

export interface Requirement {
    id: string;
    requirementId: string;
    name: string;
    status: RequirementStatus;
    byHand: boolean;
    note: string | null;
    addedAt: string;
    addedBy: string | null;
    requestedAt: string | null;
    requestedBy: string | null;
    requestedVia: ToldVia | null;
    doneAt: string | null;
    doneBy: string | null;
}

export interface RequirementVisitRef {
    id: string;
    startsAt: string;
}

export interface PatientRequirement extends Requirement {
    procedureId: string | null;
    procedureName: string | null;
    visit: RequirementVisitRef | null;
    current: boolean;
}

export interface FollowUpItem {
    id: string;
    name: string;
    status: RequirementStatus;
    addedAt: string;
    requestedAt: string | null;
}

export interface FollowUp {
    key: string;
    patient: { id: string; name: string; phone: string };
    visit: RequirementVisitRef | null;
    procedures: string[];
    whatsappApp: WhatsAppApp;
    items: FollowUpItem[];
}

export interface RequirementName {
    id: string;
    name: string;
    active: boolean;
    procedures: string[];
}

/** One from the clinic's list, or a new name as it was typed. */
export type RequirementChoice = { id: string } | { name: string };

export type AppointmentRow = Omit<Appointment, 'patient'>;

export interface MovedAppointment {
    id: string;
    from: string;
    to: string;
}

export interface WalkInResult {
    appointment: AppointmentRow;
    visitId: string;
    moved: MovedAppointment[];
}

export interface VisitLine {
    id: string;
    procedureId: string;
    name: string;
    quantity: number;
    unitPrice: number | null;
    isCheckup: boolean;
    tooth: Tooth | null;
    note: string | null;
    lineTotal: number | null;
}

export interface VisitPayment {
    id: string;
    amount: number;
    method: PaymentMethod;
    methodNote: string | null;
    paidAt: string;
}

export interface Visit {
    id: string;
    appointmentId: string;
    checkedInAt: string;
    inChairAt: string | null;
    pricedAt: string | null;
    completedAt: string | null;
    computedTotal: number | null;
    chargedTotal: number | null;
    createdAt: string;
    procedures: VisitLine[];
    nextProcedures: NextProcedure[];
    nextAppointmentId: string | null;
    payments: VisitPayment[] | null;
    paidTotal: number | null;
    balance: number | null;
}

export interface NextProcedure {
    procedureId: string;
    name: string;
    tooth: Tooth | null;
}

export interface VisitRow {
    id: string;
    appointmentId: string;
    checkedInAt: string;
    inChairAt: string | null;
    computedTotal: number;
    chargedTotal: number;
}

export interface ClinicDay {
    weekday: number;
    branchId: string;
    opensAt: string;
    closesAt: string;
}

export interface Branch {
    id: string;
    name: string;
    address: string | null;
    active: boolean;
    whatsappApp: WhatsAppApp;
}

export interface Patient {
    id: string;
    name: string;
    phone: string;
}

export interface ProcedureType {
    id: string;
    name: string;
    defaultPrice: number;
}

export interface ProcedureRow {
    id: string;
    parentId: string | null;
    name: string;
    defaultPrice: number;
    hasQuantity: boolean;
    isToothSpecific: boolean;
    isCheckup: boolean;
    active: boolean;
    sortOrder: number;
}

export interface ProcedureCategory extends ProcedureRow {
    children: ProcedureRow[];
    selectable: boolean;
}

export interface PendingReminder {
    id: string;
    appointmentId: string;
    dueAt: string;
    startsAt: string;
    ref: string;
    patient: EmbeddedPatient;
    whatsAppUrl: string;
    whatsappApp: WhatsAppApp;
    message: string;
    labStatus: LabStatus | null;
}

export interface ClinicSettings {
    clinicName: string;
    durationOptions: number[];
    defaultDuration: number;
    askToEditOnFinish: boolean;
    requirementTemplate?: string;
    clinicType: ClinicType;
}
