import { tmpdir } from 'node:os';
import { z } from 'zod';
import { UpstreamError } from '../errors.ts';
import { run } from '../run.ts';

const TIMEOUT_MS = 10 * 60_000;
const WEB_TOOLS = 'WebSearch,WebFetch';

const itemSchema = z.object({
    branch: z.string(),
    verdict: z.enum(['now', 'later', 'skip']),
    headline: z.string().describe('The advice in one short sentence'),
    reasons: z.array(z.string()).describe('Why, at most 3'),
    checks: z.array(z.string()).describe('What to test or watch for in this app, at most 4'),
    effort: z.enum(['small', 'medium', 'large']),
    needsApk: z.boolean(),
    sources: z.array(z.string()).describe('URLs of the pages that decided this'),
});
export const adviceSchema = z.object({
    summary: z.string().describe('What to do overall, in at most 3 short sentences'),
    items: z.array(itemSchema),
});

export type Advice = z.infer<typeof adviceSchema>;

const replySchema = z.object({
    is_error: z.boolean(),
    result: z.string().optional(),
    structured_output: z.unknown().optional(),
});

export function parseReply(stdout: string): Advice {
    const reply = replySchema.parse(JSON.parse(stdout));
    if (reply.is_error)
        throw new UpstreamError(`Claude could not answer: ${reply.result ?? 'no reason given'}`);
    const answer = reply.structured_output ?? JSON.parse(reply.result ?? '');
    return adviceSchema.parse(answer);
}

// Uses the operator's own Claude Code sign-in. It reads web pages, so it gets no file or shell tools and no
// MCP servers, and runs outside the repo: a hostile page has nothing here to read or change.
export async function askClaude(prompt: string): Promise<Advice> {
    // The CLI rejects the newer draft Zod writes by default.
    const schema = JSON.stringify(z.toJSONSchema(adviceSchema, { target: 'draft-7' }));
    const command = [
        'claude',
        '--print',
        '--safe-mode',
        '--restricted',
        '--strict-mcp-config',
        '--no-chrome',
        '--no-session-persistence',
        '--tools',
        WEB_TOOLS,
        '--allowedTools',
        WEB_TOOLS,
        '--model',
        'opus',
        '--effort',
        'medium',
        '--output-format',
        'json',
        '--json-schema',
        schema,
    ];
    const result = await run(command, { stdin: prompt, timeoutMs: TIMEOUT_MS, cwd: tmpdir() });
    if (!result.stdout.trim()) {
        throw new UpstreamError(`Claude Code failed: ${result.stderr.trim() || 'timed out'}`);
    }
    return parseReply(result.stdout);
}
