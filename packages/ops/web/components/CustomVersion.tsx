interface CustomVersionProps {
    selected: boolean;
    disabled: boolean;
    typed: string;
    refusal: string | null;
    onSelect: () => void;
    onType: (typed: string) => void;
}

export function CustomVersion({ selected, disabled, typed, refusal, onSelect, onType }: CustomVersionProps) {
    const note = selected && typed && refusal ? refusal : 'Any number above the last release.';
    return (
        <div className={`flex gap-3 ${disabled ? 'opacity-60' : ''}`}>
            <input
                id="custom"
                type="radio"
                name="bump"
                checked={selected}
                disabled={disabled}
                onChange={onSelect}
                className="mt-1"
            />
            <div>
                <label htmlFor="custom" className="font-medium">
                    Custom
                </label>
                <input
                    aria-label="Custom version"
                    aria-describedby="custom-note"
                    autoComplete="off"
                    inputMode="decimal"
                    placeholder="1.20.0"
                    value={typed}
                    disabled={disabled}
                    onFocus={onSelect}
                    onChange={(event) => onType(event.target.value.trim())}
                    className="ml-3 h-8 w-28 rounded-full bg-surface2 px-3 tabular-nums ring-1 ring-line ring-inset"
                />
                <p id="custom-note" className="mt-1 text-muted">
                    {note}
                </p>
            </div>
        </div>
    );
}
