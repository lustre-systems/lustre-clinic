import { type Ref, useRef, useState } from 'react';
import { Pressable, type View as RNView, StyleSheet, View } from 'react-native';
import { Chevron, DropdownMenu, type MenuAnchor, Sheet } from '../../../components/ui';
import { useT } from '../../../i18n';
import { border, color, radius, size, space, Text } from '../../../theme';
import type { Branch, ProcedureCategory } from '../../day/data/types';
import { type BranchFilter, hasBranches, NO_BRANCH } from '../branches';

const MENU_GAP = 8;
const ALL = '__all__';
const NONE = '__none__';

export type PatientFiltersProps = {
    branches: readonly Branch[];
    procedures: readonly ProcedureCategory[];
    branch: BranchFilter;
    procedureId: string | null;
    onBranch: (filter: BranchFilter) => void;
    onProcedure: (procedureId: string | null) => void;
};

export function PatientFilters({
    branches,
    procedures,
    branch,
    procedureId,
    onBranch,
    onProcedure,
}: PatientFiltersProps) {
    const t = useT();
    const button = useRef<RNView>(null);
    const [anchor, setAnchor] = useState<MenuAnchor | null>(null);
    const [picking, setPicking] = useState(false);

    const branchValue = branch.kind === 'all' ? ALL : branch.kind === 'none' ? NONE : branch.id;
    const branchOptions = [
        { value: ALL, label: 'All branches' },
        ...branches.map((row) => ({ value: row.id, label: row.name })),
        { value: NONE, label: NO_BRANCH },
    ];
    const branchLabel = branchOptions.find((option) => option.value === branchValue)?.label ?? 'All branches';
    const procedureName = procedureId === null ? null : nameOf(procedures, procedureId);

    function openBranches() {
        button.current?.measureInWindow((_x, y, _width, height) =>
            setAnchor({ top: y + height + MENU_GAP, start: size.gutter }),
        );
    }

    return (
        <View style={styles.row}>
            {hasBranches(branches) || branch.kind !== 'all' ? (
                <FilterChip
                    ref={button}
                    label={t(branchLabel)}
                    active={branch.kind !== 'all'}
                    open={anchor !== null}
                    accessibilityLabel={`${t('Filter by branch')} — ${t(branchLabel)}`}
                    onPress={openBranches}
                    testID="patients-branch-filter"
                />
            ) : null}

            <FilterChip
                label={procedureName ?? t('Any procedure')}
                active={procedureId !== null}
                open={picking}
                accessibilityLabel={`${t('Filter by procedure')} — ${procedureName ?? t('Any procedure')}`}
                onPress={() => setPicking(true)}
                testID="patients-procedure-filter"
            />

            <DropdownMenu
                visible={anchor !== null}
                onClose={() => setAnchor(null)}
                options={branchOptions}
                value={branchValue}
                onChange={(value) =>
                    onBranch(
                        value === ALL
                            ? { kind: 'all' }
                            : value === NONE
                              ? { kind: 'none' }
                              : { kind: 'branch', id: value },
                    )
                }
                anchor={anchor ?? undefined}
                accessibilityLabel="Filter by branch"
            />

            <Sheet
                visible={picking}
                onClose={() => setPicking(false)}
                title="Patients with this procedure"
                scrollBody
                maxHeightRatio={0.8}
            >
                <ProcedureChoice
                    label={t('Any procedure')}
                    selected={procedureId === null}
                    onPress={() => {
                        setPicking(false);
                        onProcedure(null);
                    }}
                />
                {procedures.map((category) => (
                    <View key={category.id}>
                        <ProcedureChoice
                            label={category.name}
                            inactive={!category.active}
                            selected={procedureId === category.id}
                            onPress={() => {
                                setPicking(false);
                                onProcedure(category.id);
                            }}
                        />
                        {category.children.map((child) => (
                            <ProcedureChoice
                                key={child.id}
                                label={child.name}
                                inactive={!child.active}
                                nested
                                selected={procedureId === child.id}
                                onPress={() => {
                                    setPicking(false);
                                    onProcedure(child.id);
                                }}
                            />
                        ))}
                    </View>
                ))}
            </Sheet>
        </View>
    );
}

function nameOf(procedures: readonly ProcedureCategory[], id: string): string | null {
    for (const category of procedures) {
        if (category.id === id) return category.name;
        const child = category.children.find((row) => row.id === id);
        if (child) return child.name;
    }
    return null;
}

function FilterChip({
    ref,
    label,
    active,
    open,
    accessibilityLabel,
    onPress,
    testID,
}: {
    ref?: Ref<RNView>;
    label: string;
    active: boolean;
    open: boolean;
    accessibilityLabel: string;
    onPress: () => void;
    testID: string;
}) {
    return (
        <Pressable
            ref={ref}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            accessibilityState={{ expanded: open, selected: active }}
            onPress={onPress}
            hitSlop={6}
            style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}
            testID={testID}
        >
            <Text
                variant="footnote"
                weight={active ? 'semibold' : 'medium'}
                tone={active ? 'inverse' : 'ink'}
                numberOfLines={1}
                style={styles.chipLabel}
            >
                {label}
            </Text>
            <Chevron direction={open ? 'up' : 'down'} size={6} tone={active ? 'inverse' : 'ink'} />
        </Pressable>
    );
}

function ProcedureChoice({
    label,
    selected,
    inactive = false,
    nested = false,
    onPress,
}: {
    label: string;
    selected: boolean;
    inactive?: boolean;
    nested?: boolean;
    onPress: () => void;
}) {
    const t = useT();
    return (
        <Pressable
            accessibilityRole="menuitem"
            accessibilityState={{ selected }}
            onPress={onPress}
            style={({ pressed }) => [styles.choice, nested && styles.nested, pressed && styles.choicePressed]}
        >
            <Text
                variant="body"
                weight={selected ? 'semibold' : 'regular'}
                tone={inactive ? 'muted' : 'ink'}
                style={styles.choiceLabel}
            >
                {inactive ? t('{name} (retired)', { name: label }) : label}
            </Text>
            {selected ? (
                <Text variant="body" tone="accent">
                    {'✓'}
                </Text>
            ) : null}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: space[2],
        paddingHorizontal: size.gutter,
        paddingBottom: space[3],
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[1.5],
        maxWidth: '100%',
        paddingHorizontal: space[3],
        paddingVertical: space[1.5],
        borderRadius: radius.full,
        backgroundColor: color.surface,
        borderWidth: border.hair,
        borderColor: color.line,
    },
    chipActive: { backgroundColor: color.ink, borderColor: color.ink },
    chipLabel: { flexShrink: 1 },
    pressed: { opacity: 0.72 },
    choice: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        minHeight: size.row,
        paddingHorizontal: space[4],
    },
    nested: { paddingStart: space[8] },
    choiceLabel: { flex: 1 },
    choicePressed: { backgroundColor: color.surface2 },
});
