import { TRPCError } from '@trpc/server';

// tRPC turns these into responses.
export class UpstreamError extends TRPCError {
    constructor(message: string) {
        super({ code: 'BAD_GATEWAY', message });
    }
}

export class NotFoundError extends TRPCError {
    constructor(message: string) {
        super({ code: 'NOT_FOUND', message });
    }
}

// Thrown outside tRPC, answered by the error handler in http.ts.
export class ForbiddenError extends Error {
    readonly status = 403;
}

export class ConflictError extends TRPCError {
    constructor(message: string) {
        super({ code: 'CONFLICT', message });
    }
}
