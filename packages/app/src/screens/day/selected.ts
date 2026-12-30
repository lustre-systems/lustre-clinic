import { createContext, useContext } from 'react';

/** The appointment open in the pane beside the list; null on a phone, where nothing shows next to it. */
export const SelectedAppointmentContext = createContext<string | null>(null);

export function useIsSelected(appointmentId: string): boolean {
    return useContext(SelectedAppointmentContext) === appointmentId;
}
