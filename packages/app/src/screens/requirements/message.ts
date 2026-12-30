import {
    DEFAULT_REQUIREMENT_TEMPLATE,
    dateKey,
    keyParts,
    type Locale,
    localizeCopy,
    renderRequirementMessage,
    requirementMessageLocale,
} from '@lustre/shared';
import { formatTime12 } from '../day/time';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

const BIDI_ISOLATES = /[\u2068\u2069]/g;

/** The message goes to the patient, so its date is in the message's language and not the phone's. */
function visitWords(startsAt: string | null, locale: Locale): string {
    if (startsAt === null) return localizeCopy(locale, 'your next appointment');
    const date = keyParts(dateKey(startsAt));
    const weekday = localizeCopy(locale, WEEKDAYS[date.weekday] ?? '');
    const month = localizeCopy(locale, MONTHS[date.month - 1] ?? '');
    const day = `${weekday} ${date.day} ${month}`;
    const time = formatTime12(startsAt, locale);
    const words = localizeCopy(locale, 'your appointment on {day} at {time}', { day, time });
    return words.replace(BIDI_ISOLATES, '');
}

export interface RequirementMessage {
    name: string;
    clinic: string;
    startsAt: string | null;
    requirements: readonly string[];
}

export function requirementMessage(template: string | undefined, message: RequirementMessage): string {
    const wording = template ?? DEFAULT_REQUIREMENT_TEMPLATE;
    const locale = requirementMessageLocale(wording);
    return renderRequirementMessage(wording, {
        name: message.name,
        clinic: message.clinic,
        visit: visitWords(message.startsAt, locale),
        requirements: message.requirements,
    });
}

export function whatsAppUrl(phone: string, message: string): string {
    return `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
}
