import { StyleSheet, View } from 'react-native';
import { GLYPH, ToothMark } from '../../../components/domain';
import { useT } from '../../../i18n';
import { color, radius, space, Text } from '../../../theme';
import { type AppointmentProcedure, useGeneralClinic } from '../data';
import { toothGroupsOf, toothPosition } from '../procedures';

const TILE = 46;

export type PlanTilesProps = {
    procedures: readonly AppointmentProcedure[];
    minutes: number;
};

/** What the visit is for, one tile a tooth. */
export function PlanTiles({ procedures, minutes }: PlanTilesProps) {
    const t = useT();
    const general = useGeneralClinic();
    const groups = toothGroupsOf(procedures);
    const length = t('{minutes} min', { minutes });

    if (groups.length === 0) {
        return <Tile name={t('Nothing planned — it will be decided in the chair.')} detail={length} />;
    }

    return (
        <View style={styles.tiles} testID="plan-tiles">
            {groups.map((group) => (
                <Tile
                    key={group.tooth ?? 'none'}
                    tooth={group.tooth !== null && !general}
                    name={group.items.map(nameOf).join(', ')}
                    detail={group.tooth ? toothPosition(group.tooth, general) : length}
                    note={group.items
                        .map((item) => item.note)
                        .filter(Boolean)
                        .join(' · ')}
                />
            ))}
        </View>
    );
}

function nameOf(procedure: AppointmentProcedure): string {
    return procedure.quantity > 1 ? `${procedure.name} × ${procedure.quantity}` : procedure.name;
}

function Tile({
    name,
    detail,
    note,
    tooth = false,
}: {
    name: string;
    detail: string;
    note?: string;
    tooth?: boolean;
}) {
    return (
        <View style={styles.tile}>
            <View style={styles.mark}>
                {tooth ? (
                    <ToothMark size={24} stroke={color.inverse} />
                ) : (
                    <GLYPH.procedure size={22} color={color.inverse} strokeWidth={2} />
                )}
            </View>
            <View style={styles.text}>
                <Text variant="headline" weight="semibold">
                    {name}
                </Text>
                <Text variant="subhead" style={styles.detail}>
                    {detail}
                </Text>
                {note ? (
                    <Text variant="subhead" tone="ink2">
                        {note}
                    </Text>
                ) : null}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    tiles: { gap: space[2] },
    tile: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        padding: space[3],
        borderRadius: radius.xl2,
        backgroundColor: color.accentSoft,
    },
    mark: {
        width: TILE,
        height: TILE,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.xl,
        backgroundColor: color.accent,
    },
    text: { flex: 1, minWidth: 0, gap: 1 },
    detail: { color: color.accentText },
});
