import { z } from 'zod';

/** How a phone's requests reach the clinic: Lustre's own tunnel, or the separate Tailscale app. */
export const TUNNEL_ROUTES = ['tunnel', 'app'] as const;

export const tunnelReportSchema = z.object({
    /** Whether the server answered through the tunnel the last time the phone tried. */
    works: z.boolean(),
    route: z.enum(TUNNEL_ROUTES),
    /** False means switching the tunnel off would cut this phone off. */
    tailscaleApp: z.boolean(),
});

export type TunnelReport = z.infer<typeof tunnelReportSchema>;

/** Why a phone switched its own tunnel off: Tailscale got through and it did not, or the app kept crashing. */
export const TUNNEL_ROLLBACKS = ['unreachable', 'crashed'] as const;

export type TunnelRollback = (typeof TUNNEL_ROLLBACKS)[number];

const count = z.number().int().min(0).max(100_000);

/** What a phone's own checks of the tunnel found since it last said. */
export const tunnelCountsSchema = z.object({
    worked: count,
    /** The tunnel did not answer and the Tailscale app did. */
    failed: count,
    /** Nothing answered: the phone's internet or the clinic, so it says little about the tunnel. */
    offline: count,
    /** Requests of the app itself that the Tailscale app had to take over. */
    fallbacks: count,
    slowestMs: count,
});

export type TunnelCounts = z.infer<typeof tunnelCountsSchema>;
