import { sql } from '../src/db/index.ts';
import { isAppError } from '../src/errors/AppError.ts';
import { logger } from '../src/logger.ts';
import { tunnelService } from '../src/modules/tunnel/tunnel.service.ts';

const [command, deviceId] = process.argv.slice(2);

async function run(): Promise<boolean> {
    if (command === 'status') return true;
    if ((command === 'on' || command === 'off') && deviceId) {
        const on = command === 'on';
        if (deviceId === 'all') await tunnelService.setAllEnabled(on);
        else await tunnelService.setEnabled(deviceId, on);
        return true;
    }
    logger.error('usage: tunnel status | tunnel on <deviceId|all> | tunnel off <deviceId|all>');
    return false;
}

// Prints JSON, because the ops dashboard is what reads it.
try {
    if (await run()) {
        const phones = await tunnelService.phones();
        process.stdout.write(`${JSON.stringify(phones)}\n`);
    } else {
        process.exitCode = 1;
    }
} catch (err) {
    if (isAppError(err)) logger.error({ appCode: err.code }, 'tunnel not switched');
    else logger.error({ err }, 'tunnel command failed');
    process.exitCode = 1;
}

await sql.end();
