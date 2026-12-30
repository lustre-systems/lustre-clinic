import { watchClinics } from './clinics/clinics.service.ts';
import { PORT } from './config.ts';
import { createServer } from './http.ts';

createServer();
console.log(`Lustre Ops: http://localhost:${PORT}`);
await watchClinics();
