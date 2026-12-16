import { z } from 'zod';

export const LICENSE_STATES = ['missing', 'active', 'ending', 'expired'] as const;
export const licenseStateSchema = z.enum(LICENSE_STATES);
export type LicenseState = z.infer<typeof licenseStateSchema>;

export const LICENSE_HISTORY_KINDS = ['activated', 'extended'] as const;
export const licenseHistoryKindSchema = z.enum(LICENSE_HISTORY_KINDS);
export type LicenseHistoryKind = z.infer<typeof licenseHistoryKindSchema>;

export const LICENSE_ENDING_DAYS = 30;

// `until` is a clinic-calendar date and the license covers that whole day. daysLeft counts today,
// so it is 1 on the last day, 0 once expired, and null while there is no license.
// `enforced` is false while licensing is switched off on this server: nothing is refused then.
export const licenseStatusSchema = z.object({
    state: licenseStateSchema,
    until: z.iso.date().nullable(),
    clinicId: z.string(),
    clinicName: z.string(),
    daysLeft: z.number().int().nonnegative().nullable(),
    enforced: z.boolean(),
    history: z.array(
        z.object({
            at: z.iso.datetime(),
            until: z.iso.date(),
            kind: licenseHistoryKindSchema,
        }),
    ),
});
export type LicenseStatus = z.infer<typeof licenseStatusSchema>;

export const MAX_LICENSE_CODE_LENGTH = 512;

export const licenseApplyInputSchema = z.object({
    code: z.string().trim().min(1).max(MAX_LICENSE_CODE_LENGTH),
});
export type LicenseApplyInput = z.infer<typeof licenseApplyInputSchema>;

export const versionInfoSchema = z.object({
    server: z.string(),
    minApp: z.string(),
});
export type VersionInfo = z.infer<typeof versionInfoSchema>;

export const LICENSE_CODE_PREFIX = 'LUST';

export const LICENSE_CODE_GROUP = 4;

// Crockford base32: no I, L, O or U, so a typed key survives the usual misreadings.
export const LICENSE_CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const MISREAD: Record<string, string> = { I: '1', L: '1', O: '0' };

const BODY = /^[0-9A-HJKMNP-TV-Z]+$/;

export function normalizeLicenseCode(text: string): string | null {
    let body = text.toUpperCase().replace(/[\s-]+/g, '');
    if (body.startsWith(LICENSE_CODE_PREFIX)) body = body.slice(LICENSE_CODE_PREFIX.length);
    body = body.replace(/[ILO]/g, (char) => MISREAD[char] ?? char);
    return body.length > 0 && BODY.test(body) ? body : null;
}

export function groupLicenseCode(body: string): string {
    const groups = body.match(new RegExp(`.{1,${LICENSE_CODE_GROUP}}`, 'g')) ?? [];
    return [LICENSE_CODE_PREFIX, ...groups].join('-');
}
