import { z } from 'zod';
import { UpstreamError } from '../errors.ts';
import { run } from '../run.ts';

const SCRIPT = 'packages/ops/scripts/walkthrough.ts';

export const PHONES = ['secretary', 'doctor'] as const;
export type Phone = (typeof PHONES)[number];

const slideSchema = z.object({
    id: z.string(),
    audience: z.string(),
    art: z.string(),
    /** How long it stays up before the app turns the page by itself. */
    playMs: z.number(),
    title: z.string(),
    steps: z.array(z.string()),
    faqId: z.string().nullish(),
});
export type Slide = z.infer<typeof slideSchema>;

const walkthroughSchema = z.object({
    /** False when the release brings no slides, and these are the last ones the phones had. */
    isNew: z.boolean(),
    versions: z.array(z.string()),
    slides: z.object({ secretary: z.array(slideSchema), doctor: z.array(slideSchema) }),
});

export type Walkthrough = z.infer<typeof walkthroughSchema>;

export async function readWalkthrough(seen: string, next: string): Promise<Walkthrough> {
    const result = await run(['bun', SCRIPT, seen, next]);
    if (result.exitCode !== 0) {
        throw new UpstreamError(`Could not read the What's new slides: ${result.stderr.trim()}`);
    }
    return walkthroughSchema.parse(JSON.parse(result.stdout));
}

/** Tells a video of older slides from one of these. */
export function slidesKey({ versions, slides }: Walkthrough): string {
    return Bun.hash(JSON.stringify({ versions, slides })).toString(36);
}
