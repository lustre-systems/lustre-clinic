import type { ReactNode } from 'react';

export type Tone = 'neutral' | 'success' | 'due' | 'danger' | 'accent';

const TONES: Record<Tone, string> = {
    neutral: 'bg-surface2 text-ink2',
    success: 'bg-success-soft text-success-text',
    due: 'bg-due-soft text-due-text',
    danger: 'bg-danger-soft text-danger-text',
    accent: 'bg-accent-soft text-accent-text',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
    return (
        <span className={`whitespace-nowrap rounded-md px-2 py-0.5 font-medium text-xs ${TONES[tone]}`}>
            {children}
        </span>
    );
}

interface ButtonProps {
    onClick: () => void;
    disabled?: boolean;
    children: ReactNode;
}

export function Button({ onClick, disabled, children }: ButtonProps) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            className="cursor-pointer whitespace-nowrap rounded-lg border border-line bg-surface px-3 py-1.5 font-medium hover:bg-surface2 disabled:cursor-default disabled:text-muted disabled:hover:bg-surface"
        >
            {children}
        </button>
    );
}

export function Collapsed({ title, children }: { title: string; children: ReactNode }) {
    return (
        <details className="mb-3 overflow-hidden rounded-xl border border-line bg-surface">
            <summary className="cursor-pointer px-4 py-3 font-medium">{title}</summary>
            <div className="border-line border-t">{children}</div>
        </details>
    );
}

interface SectionProps {
    title: string;
    aside?: ReactNode;
    children: ReactNode;
}

export function Section({ title, aside, children }: SectionProps) {
    return (
        <section className="mb-8">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-base">{title}</h2>
                {aside}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-surface">{children}</div>
        </section>
    );
}

export function Note({ children }: { children: ReactNode }) {
    return (
        <p role="status" className="px-4 py-5 text-muted">
            {children}
        </p>
    );
}

export function ErrorNote({ message }: { message: string }) {
    return (
        <p role="alert" className="break-words bg-danger-soft px-4 py-3 text-danger-text">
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
            className="text-accent-text underline-offset-2 hover:underline"
        >
            {children}
        </a>
    );
}
