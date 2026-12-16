import { sql } from '../src/db/index.ts';
import { isAppError } from '../src/errors/AppError.ts';
import { logger } from '../src/logger.ts';
import { licenseService } from '../src/modules/license/license.service.ts';

const code = process.argv.slice(2).join('');

if (!code) {
    logger.error('usage: license-set <code>');
    process.exitCode = 1;
} else {
    try {
        const status = await licenseService.apply(code);
        process.stdout.write(
            `License for ${status.clinicId}: ${status.state}, until ${status.until}` +
                `${status.enforced ? '' : ' (licensing is switched off on this server)'}.\n`,
        );
    } catch (err) {
        if (isAppError(err)) logger.error({ appCode: err.code }, 'license not applied');
        else logger.error({ err }, 'license not applied');
        process.exitCode = 1;
    }
}

await sql.end();
