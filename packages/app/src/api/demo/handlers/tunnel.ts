import { ERROR_CODE } from '@lustre/shared';
import type { RouterOutput } from '../../types';
import { DemoError } from '../rules';
import type { Dated } from '../wire';

/** The demo has no server to reach, so there is never a tunnel to it. */
export const tunnelHandlers = {
    state(): Dated<RouterOutput['tunnel']['state']> {
        return { invites: false, nodeId: null, enabled: false };
    },

    invite(): Dated<RouterOutput['tunnel']['invite']> {
        throw new DemoError(ERROR_CODE.TUNNEL_UNAVAILABLE, 'the demo has no clinic server', 422);
    },

    joined(): Dated<RouterOutput['tunnel']['joined']> {
        return false;
    },

    report(): void {},

    count(): void {},

    rolledBack(): void {},
};
