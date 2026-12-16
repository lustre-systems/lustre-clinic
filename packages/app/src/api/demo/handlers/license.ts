import { ERROR_CODE } from '@lustre/shared';
import type { RouterOutput } from '../../types';
import { getDb } from '../db';
import { DemoError } from '../rules';
import type { Dated } from '../wire';

// The demo and this-phone-only clinics never enforce a license, so the app shows nothing for them.
export const licenseHandlers = {
    status(): Dated<RouterOutput['license']['status']> {
        return {
            state: 'missing',
            until: null,
            clinicId: 'DEMO',
            clinicName: getDb().settings.clinicName,
            daysLeft: null,
            enforced: false,
            history: [],
        };
    },

    applyCode(): Dated<RouterOutput['license']['applyCode']> {
        throw new DemoError(ERROR_CODE.LICENSE_MALFORMED, 'there is no license in demo mode', 400);
    },
};
