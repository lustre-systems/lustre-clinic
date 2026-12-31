import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ago } from '../format.ts';
import { trpc } from '../trpc.ts';
import type { ClinicOverview } from './ClinicCard.tsx';
import { historyNote, isOnlyWayIn, type Phone, phoneState } from './phoneTunnel.ts';
import { Switch } from './Switch.tsx';
import { Badge, Button, ErrorNote } from './ui.tsx';

function PhoneRow({
    phone,
    busy,
    onSwitch,
}: {
    phone: Phone;
    busy: boolean;
    onSwitch: (on: boolean) => void;
}) {
    const [confirming, setConfirming] = useState(false);
    const state = phoneState(phone);
    const history = historyNote(phone);

    function change(on: boolean) {
        if (busy) return;
        if (!on && isOnlyWayIn(phone)) {
            setConfirming(true);
            return;
        }
        onSwitch(on);
    }

    function cutOff() {
        setConfirming(false);
        onSwitch(false);
    }

    return (
        <li>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Switch
                    label={`${phone.label} (${phone.role})`}
                    note={state.note}
                    on={phone.enabled}
                    onChange={change}
                />
                <Badge tone={state.tone}>{state.label}</Badge>
            </div>
            {history && <p className="mt-1 pl-13 text-muted text-xs">{history}</p>}
            {confirming && (
                <div role="alert" className="mt-3 rounded-2xl bg-danger-soft px-4 py-3 text-danger-text">
                    <p className="mb-3">
                        This phone has no Tailscale app, so this cuts it off. You can’t switch it back on from
                        here: it needs the Tailscale app, or a new role code.
                    </p>
                    <div className="flex flex-wrap gap-2">
                        <Button onClick={() => setConfirming(false)}>Keep it on</Button>
                        <Button onClick={cutOff}>Cut it off</Button>
                    </div>
                </div>
            )}
        </li>
    );
}

/** Which phones reach the clinic through Lustre itself instead of the Tailscale app. */
export function TunnelSection({ clinic }: { clinic: ClinicOverview }) {
    const cache = useQueryClient();
    const refresh = { onSuccess: () => cache.invalidateQueries(trpc.clinics.list.queryFilter()) };
    const read = useMutation(trpc.clinics.readPhones.mutationOptions(refresh));
    const flip = useMutation(trpc.clinics.switchTunnel.mutationOptions(refresh));
    const busy = read.isPending || flip.isPending;
    const error = flip.error ?? read.error;
    const phones = clinic.phones?.phones ?? [];
    const waiting = phones.filter((phone) => phone.report?.works && !phone.enabled && !phone.rollback);

    return (
        <section aria-label={`Tunnel of ${clinic.id}`} className="border-line border-t px-6 py-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="font-medium">Built-in tunnel</h3>
                    <p className="text-muted">
                        Phones reach the clinic without the Tailscale app. They follow a switch within a
                        minute of being open.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    {waiting.length > 1 && (
                        <Button
                            onClick={() => flip.mutate({ id: clinic.id, deviceId: 'all', on: true })}
                            disabled={busy}
                        >
                            Turn on for all ready phones
                        </Button>
                    )}
                    <Button onClick={() => read.mutate({ id: clinic.id })} disabled={busy}>
                        {busy ? 'Working…' : clinic.phones ? 'Refresh' : 'Load phones'}
                    </Button>
                </div>
            </div>
            <ul className="space-y-4">
                {phones.map((phone) => (
                    <PhoneRow
                        key={phone.deviceId}
                        phone={phone}
                        busy={busy}
                        onSwitch={(on) => flip.mutate({ id: clinic.id, deviceId: phone.deviceId, on })}
                    />
                ))}
            </ul>
            {clinic.phones && phones.length === 0 && (
                <p className="text-muted">No phone at this clinic has a role code yet.</p>
            )}
            <p className="mt-4 text-muted text-xs">
                {clinic.phones ? `Read ${ago(clinic.phones.readAt)}. ` : ''}
                Uses SSH, so it posts a login alert to Discord.
            </p>
            {error && <ErrorNote message={error.message} />}
        </section>
    );
}
