import { sql } from '../src/db/index.ts';
import { isAppError } from '../src/errors/AppError.ts';
import { logger } from '../src/logger.ts';
import { licenseService } from '../src/modules/license/license.service.ts';

const [command, ...words] = process.argv.slice(2);
const code = words.join('');

async function run(): Promise<boolean> {
    if (command === 'status') return true;
    if (command === 'set' && code) {
        await licenseService.apply(code);
        return true;
    }
    logger.error('usage: license status | license set <code>');
    return false;
}

try {
    if (await run()) {
        const status = await licenseService.status();
        process.stdout.write(
            `Clinic ${status.clinicId}: ${status.state}${status.until ? `, until ${status.until}` : ''}` +
                `${status.enforced ? '' : ' (licensing is switched off on this server)'}.\n`,
        );
    } else {
        process.exitCode = 1;
    }
} catch (err) {
    if (isAppError(err)) logger.error({ appCode: err.code }, 'license not applied');
    else logger.error({ err }, 'license command failed');
    process.exitCode = 1;
}

await sql.end();
