import { type Clinics, clinics, stackDir } from '../../../../scripts/clinicServer';
import { NotFoundError } from '../errors.ts';

const STACK = 'prod';

export interface Clinic {
    /** The inventory host name. Every stored row is keyed by it. */
    id: string;
    apiUrl: string;
    sshHost: string;
    stackDir: string;
}

export function toClinics(inventory: Clinics | undefined): Clinic[] {
    const user = inventory?.vars?.ansible_user;
    const stack = inventory?.vars?.lustre_stacks?.find((entry) => entry.name === STACK);
    if (!user || !stack?.api_port) throw new Error('the inventory has no ansible_user or prod api_port');

    const found: Clinic[] = [];
    for (const [id, host] of Object.entries(inventory?.hosts ?? {})) {
        if (!host.ansible_host) throw new Error(`the inventory has no ansible_host for ${id}`);
        found.push({
            id,
            apiUrl: `http://${host.ansible_host}:${stack.api_port}`,
            sshHost: `${user}@${host.ansible_host}`,
            stackDir: stackDir(STACK),
        });
    }
    return found;
}

export async function listClinics(): Promise<Clinic[]> {
    const inventory = await clinics();
    return toClinics(inventory);
}

export async function findClinic(id: string): Promise<Clinic> {
    const all = await listClinics();
    const clinic = all.find((entry) => entry.id === id);
    if (!clinic) throw new NotFoundError(`No clinic called ${id} in the inventory`);
    return clinic;
}
