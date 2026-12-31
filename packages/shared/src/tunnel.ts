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
