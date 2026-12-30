import { expect, test } from 'bun:test';
import { run } from '../server/run.ts';

test('a timeout also ends a grandchild that holds the output open', async () => {
    const started = performance.now();
    const result = await run(['bash', '-c', 'sleep 20 & echo started; wait'], { timeoutMs: 200 });
    expect(performance.now() - started).toBeLessThan(5_000);
    expect(result.exitCode).toBe(124);
    expect(result.stdout).toBe('started\n');
});

test('a timeout is a failure even when the command itself had already succeeded', async () => {
    const result = await run(['bash', '-c', 'sleep 20 & exit 0'], { timeoutMs: 200 });
    expect(result.exitCode).toBe(124);
});

test('stdin and the exit code pass through', async () => {
    const result = await run(['bash', '-c', 'cat; exit 3'], { stdin: 'hello' });
    expect(result).toEqual({ exitCode: 3, stdout: 'hello', stderr: '' });
});
