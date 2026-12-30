import { watchClinics } from './clinics/clinics.service.ts';
import { PORT } from './config.ts';
import { deployService } from './deploy/deploy.service.ts';
import { createServer } from './http.ts';

createServer();
await deployService.removeLeftoverPassword();
console.log(`Lustre Ops: http://localhost:${PORT}`);
await watchClinics();
