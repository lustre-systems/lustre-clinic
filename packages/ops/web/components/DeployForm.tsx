import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { Release } from '../../server/deploy/kinds.ts';
import { trpc } from '../trpc.ts';
import { Button, ErrorNote } from './ui.tsx';

interface DeployFormProps {
    /** Null sends the newest release again. */
    release: Release | null;
    version: string;
    clinics: string[];
    passwordNeeded: boolean;
    disabled: boolean;
}

export function DeployForm({ release, version, clinics, passwordNeeded, disabled }: DeployFormProps) {
    const cache = useQueryClient();
    const [confirming, setConfirming] = useState(false);
    const [password, setPassword] = useState('');
    const start = useMutation(
        trpc.deploy.start.mutationOptions({
            onSuccess: async () => {
                setPassword('');
                setConfirming(false);
                await cache.invalidateQueries(trpc.deploy.current.queryFilter());
            },
        }),
    );
    const locksPhones = release?.apk && release.force;
    const label = !release ? `Send ${version} again` : `Deploy ${version} to all clinics`;

    if (!confirming || disabled) {
        return (
            <Button variant="brand" onClick={() => setConfirming(true)} disabled={disabled}>
                {label}
            </Button>
        );
    }

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                start.mutate({ release, version, password: passwordNeeded ? password : null });
            }}
        >
            <p className="mb-4 max-w-prose">
                {!release
                    ? `This sends ${version} again without tagging or pushing,`
                    : `This tags ${version}, pushes main`}{' '}
                and restarts the live server at {clinics.join(', ')}. The clinic’s server is down for about a
                second.
            </p>
            {locksPhones && (
                <p className="mb-4 max-w-prose text-due-text">
                    Every phone on an older version is locked until someone installs {version} on it.
                </p>
            )}
            {passwordNeeded && (
                <div className="mb-4">
                    <label htmlFor="sudo" className="mb-2 block text-muted">
                        Sudo password of the clinic server
                    </label>
                    <input
                        id="sudo"
                        type="password"
                        autoComplete="off"
                        required
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        className="h-10 w-full max-w-xs rounded-full bg-surface2 px-4 ring-1 ring-line ring-inset"
                    />
                </div>
            )}
            <div className="flex flex-wrap gap-2">
                <Button variant="brand" type="submit" disabled={start.isPending}>
                    {start.isPending ? 'Starting…' : `Yes, ${label.toLowerCase()}`}
                </Button>
                <Button onClick={() => setConfirming(false)} disabled={start.isPending}>
                    Cancel
                </Button>
            </div>
            {start.error && <ErrorNote message={start.error.message} />}
        </form>
    );
}
