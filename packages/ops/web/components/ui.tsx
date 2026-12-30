import type { ReactNode } from 'react';

export type Tone = 'neutral' | 'success' | 'due' | 'danger';

const TONES: Record<Tone, string> = {
    neutral: 'bg-surface2 text-ink2',
    success: 'bg-success-soft text-success-text',
    due: 'bg-due-soft text-due-text',
    danger: 'bg-danger-soft text-danger-text',
};

const DOTS: Record<Tone, string> = {
    neutral: 'bg-muted',
    success: 'bg-success',
    due: 'bg-due',
    danger: 'bg-danger',
};

export const CARD = 'overflow-hidden rounded-3xl bg-surface ring-1 ring-line';

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
    return (
        <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 font-medium text-xs ${TONES[tone]}`}>
            {children}
        </span>
    );
}

const BUTTONS = {
    secondary: 'bg-surface2 text-ink ring-1 ring-line ring-inset hover:bg-line',
    brand: 'bg-brand text-on-brand hover:brightness-95',
};

interface ButtonProps {
    type?: 'button' | 'submit';
    onClick?: () => void;
    disabled?: boolean;
    variant?: keyof typeof BUTTONS;
    children: ReactNode;
}

export function Button({ type = 'button', onClick, disabled, variant = 'secondary', children }: ButtonProps) {
    return (
        <button
            type={type}
            onClick={onClick}
            disabled={disabled}
            className={`h-10 cursor-pointer whitespace-nowrap rounded-full px-5 font-medium transition-all duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 ${BUTTONS[variant]}`}
        >
            {children}
        </button>
    );
}

interface SectionProps {
    title: string;
    tone?: Tone;
    aside?: ReactNode;
    children: ReactNode;
}

export function Section({ title, tone, aside, children }: SectionProps) {
    return (
        <section className="mb-8 animate-rise">
            <div className="mb-3 flex min-h-10 flex-wrap items-center justify-between gap-2 px-1">
                <h2 className="flex items-center gap-2.5 font-semibold text-lg tracking-tight">
                    {tone && <span aria-hidden="true" className={`size-2.5 rounded-full ${DOTS[tone]}`} />}
                    {title}
                </h2>
                {aside}
            </div>
            <div className={CARD}>{children}</div>
        </section>
    );
}

export function Note({ children }: { children: ReactNode }) {
    return (
        <p role="status" className="px-5 py-5 text-muted">
            {children}
        </p>
    );
}

export function ErrorNote({ message }: { message: string }) {
    return (
        <p role="alert" className="my-3 break-words rounded-2xl bg-danger-soft px-4 py-3 text-danger-text">
            {message}
        </p>
    );
}

export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
    return (
        <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="text-link underline decoration-line underline-offset-4 hover:decoration-current"
        >
            {children}
        </a>
    );
}
