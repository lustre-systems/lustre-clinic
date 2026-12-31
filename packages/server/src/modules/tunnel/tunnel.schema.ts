import { z } from 'zod';

export const joinedInput = z.object({
    nodeId: z.string().min(1).max(64),
    /** The phone has no Tailscale app, so the tunnel goes on without waiting for the operator. */
    onlyWay: z.boolean(),
});
