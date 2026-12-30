import { UpstreamError } from './errors.ts';
import { run } from './run.ts';

export async function gh(args: string[], stdin = ''): Promise<string> {
    const result = await run(['gh', ...args], { stdin });
    if (result.exitCode !== 0) {
        throw new UpstreamError(`GitHub request failed: ${result.stderr.trim() || 'timed out'}`);
    }
    return result.stdout;
}
