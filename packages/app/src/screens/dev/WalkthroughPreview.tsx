import type { ClientRole } from '@lustre/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '../../components/ui';
import { color, space } from '../../theme';
import { slidesFor, WhatsNew } from '../settings';

const PHONES: readonly { role: ClientRole; label: string }[] = [
    { role: 'secretary', label: 'Front desk' },
    { role: 'doctor', label: 'Doctor' },
];

/** Plays the real What's new for either role. packages/ops opens it by testID to record the video. */
export function WalkthroughPreview({ versions }: { versions: string }) {
    const [role, setRole] = useState<ClientRole>('secretary');
    const [open, setOpen] = useState(false);
    const slides = slidesFor(versions.split(','), role);

    function show(next: ClientRole) {
        setRole(next);
        setOpen(true);
    }

    return (
        <View style={styles.root}>
            {PHONES.map((phone) => (
                <Button
                    key={phone.role}
                    label={phone.label}
                    variant="secondary"
                    onPress={() => show(phone.role)}
                    testID={`walkthrough-${phone.role}`}
                />
            ))}
            <WhatsNew slides={slides} visible={open} onDone={() => setOpen(false)} autoplay />
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, gap: space[3], padding: space[5], backgroundColor: color.canvas },
});
