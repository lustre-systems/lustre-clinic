import type { Tooth } from '@lustre/shared';

const QUADRANT_NAMES: Record<string, string> = {
    UR: 'Upper right',
    UL: 'Upper left',
    LL: 'Lower left',
    LR: 'Lower right',
};

const KIND_NAMES: Record<string, string> = {
    1: 'central incisor',
    2: 'lateral incisor',
    3: 'canine',
    4: 'first premolar',
    5: 'second premolar',
    6: 'first molar',
    7: 'second molar',
    8: 'wisdom tooth',
    A: 'baby central incisor',
    B: 'baby lateral incisor',
    C: 'baby canine',
    D: 'baby first molar',
    E: 'baby second molar',
};

export function quadrantName(tooth: Tooth): string {
    return QUADRANT_NAMES[tooth.slice(0, 2)] ?? '';
}

export function toothKindName(tooth: Tooth): string {
    return KIND_NAMES[tooth.slice(2)] ?? '';
}
