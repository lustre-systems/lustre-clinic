interface SwitchProps {
    label: string;
    note: string;
    on: boolean;
    onChange: (on: boolean) => void;
}

export function Switch({ label, note, on, onChange }: SwitchProps) {
    return (
        <label className="flex w-fit cursor-pointer items-center gap-3">
            <input
                type="checkbox"
                role="switch"
                aria-checked={on}
                checked={on}
                onChange={() => onChange(!on)}
                className="relative h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full bg-surface2 ring-1 ring-line ring-inset transition-colors duration-200 before:absolute before:top-1 before:left-1 before:size-4 before:rounded-full before:bg-muted before:transition-transform before:duration-200 checked:bg-brand checked:before:translate-x-4 checked:before:bg-on-brand"
            />
            <span>
                <span className="font-medium">{label}</span>
                <span className="block text-muted">{note}</span>
            </span>
        </label>
    );
}
