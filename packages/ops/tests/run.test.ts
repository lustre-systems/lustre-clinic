import { expect, test } from 'bun:test';
import { run } from '../server/run.ts';

test('a timeout also ends a grandchild that holds the output open', async () => {
    const started = performance.now();
    const result = await run(['bash', '-c', 'sleep 20 & echo started; wait'], { timeoutMs: 200 });
    expect(performance.now() - started).toBeLessThan(5_000);
    expect(result.exitCode).not.toBe(0);
    expect(result.stdout).toBe('started\n');
});

test('stdin and the exit code pass through', async () => {
    const result = await run(['bash', '-c', 'cat; exit 3'], { stdin: 'hello' });
    expect(result).toEqual({ exitCode: 3, stdout: 'hello', stderr: '' });
});
