import { fail, option, remote, shellQuote, sshHost, stackDir } from './clinicServer';

const SCRIPT = 'grant';
const ROLES = ['admin', 'doctor', 'secretary'];

const stack = option('stack') ?? 'prod';
if (stack !== 'prod' && stack !== 'dev') fail(SCRIPT, '--stack takes prod or dev');

const [role, ...label] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
if (!role || !ROLES.includes(role)) {
    fail(
        SCRIPT,
        'usage: bun grant <admin|doctor|secretary> [label] [--stack=prod|dev] [--host=user@address]',
    );
}

const host = await sshHost(SCRIPT);
const words = label.map(shellQuote).join(' ');
const command = `cd ${stackDir(stack)} && docker compose run --rm -T server grant ${role} ${words}`;

try {
    process.stdout.write(await remote(host, command));
} catch (error) {
    fail(SCRIPT, error instanceof Error ? error.message : String(error));
}
