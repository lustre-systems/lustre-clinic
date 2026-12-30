export type CrownKind = 'incisor' | 'canine' | 'premolar' | 'upperMolar' | 'lowerMolar';

type Crown = { width: number; depth: number; kind: CrownKind };

export type Spot = { x: number; y: number; rx: number; ry: number };

export type Anatomy = {
    squareness: number;
    taper: number;
    cusps: readonly Spot[];
    pits: readonly Spot[];
    grooves: string;
};

export type ToothSet = 'adult' | 'baby';
export type Jaw = 'U' | 'L';

// Average crown sizes in mm, midline to back. Width runs along the arch, depth from cheek to tongue.
export const CROWNS: Record<ToothSet, Record<Jaw, readonly Crown[]>> = {
    adult: {
        U: [
            { width: 8.6, depth: 7, kind: 'incisor' },
            { width: 6.7, depth: 6.2, kind: 'incisor' },
            { width: 7.6, depth: 8, kind: 'canine' },
            { width: 7, depth: 9, kind: 'premolar' },
            { width: 6.8, depth: 9, kind: 'premolar' },
            { width: 10.2, depth: 11, kind: 'upperMolar' },
            { width: 9.6, depth: 10.8, kind: 'upperMolar' },
            { width: 8.6, depth: 9.8, kind: 'upperMolar' },
        ],
        L: [
            { width: 5.6, depth: 6, kind: 'incisor' },
            { width: 6.1, depth: 6.3, kind: 'incisor' },
            { width: 7, depth: 7.6, kind: 'canine' },
            { width: 7, depth: 7.8, kind: 'premolar' },
            { width: 7.2, depth: 8.4, kind: 'premolar' },
            { width: 11, depth: 10.3, kind: 'lowerMolar' },
            { width: 10.5, depth: 10, kind: 'lowerMolar' },
            { width: 9.8, depth: 9.4, kind: 'lowerMolar' },
        ],
    },
    baby: {
        U: [
            { width: 6.5, depth: 5.4, kind: 'incisor' },
            { width: 5.3, depth: 4.9, kind: 'incisor' },
            { width: 6.8, depth: 6.8, kind: 'canine' },
            { width: 7.3, depth: 8.6, kind: 'premolar' },
            { width: 8.6, depth: 9.8, kind: 'upperMolar' },
        ],
        L: [
            { width: 4.6, depth: 4.4, kind: 'incisor' },
            { width: 5, depth: 4.8, kind: 'incisor' },
            { width: 5.9, depth: 5.6, kind: 'canine' },
            { width: 7.9, depth: 7.2, kind: 'lowerMolar' },
            { width: 9.7, depth: 8.7, kind: 'lowerMolar' },
        ],
    },
};

// Drawn on a -1..1 grid: x runs midline to back, y runs cheek (-1) to tongue (1).
export const ANATOMY: Record<CrownKind, Anatomy> = {
    incisor: {
        squareness: 2.7,
        taper: 0.24,
        cusps: [
            { x: 0, y: -0.5, rx: 0.85, ry: 0.3 },
            { x: 0, y: 0.62, rx: 0.4, ry: 0.28 },
        ],
        pits: [{ x: 0, y: 0.12, rx: 0.6, ry: 0.42 }],
        grooves: 'M-.62 -.3Q0 -.44 .62 -.28',
    },
    canine: {
        squareness: 2.15,
        taper: 0.2,
        cusps: [
            { x: 0, y: -0.42, rx: 0.55, ry: 0.5 },
            { x: 0, y: 0.6, rx: 0.4, ry: 0.28 },
        ],
        pits: [
            { x: -0.38, y: 0.2, rx: 0.32, ry: 0.4 },
            { x: 0.4, y: 0.2, rx: 0.32, ry: 0.4 },
        ],
        grooves: 'M-.62 -.06Q-.25 -.2 0 -.3Q.28 -.18 .64 0M0 -.3L0 .4',
    },
    premolar: {
        squareness: 2.4,
        taper: 0.1,
        cusps: [
            { x: 0, y: -0.48, rx: 0.62, ry: 0.42 },
            { x: 0, y: 0.52, rx: 0.55, ry: 0.38 },
        ],
        pits: [{ x: 0, y: 0.04, rx: 0.75, ry: 0.3 }],
        grooves: 'M-.5 .02Q0 .12 .5 .02M-.5 .02L-.66 -.2M-.5 .02L-.64 .22M.5 .02L.66 -.2M.5 .02L.64 .22',
    },
    upperMolar: {
        squareness: 3.1,
        taper: 0.07,
        cusps: [
            { x: -0.45, y: -0.46, rx: 0.42, ry: 0.42 },
            { x: 0.43, y: -0.44, rx: 0.4, ry: 0.4 },
            { x: -0.36, y: 0.42, rx: 0.5, ry: 0.46 },
            { x: 0.52, y: 0.52, rx: 0.32, ry: 0.34 },
        ],
        pits: [
            { x: -0.08, y: -0.05, rx: 0.55, ry: 0.4 },
            { x: 0.5, y: 0.1, rx: 0.3, ry: 0.3 },
        ],
        grooves:
            'M-.64 -.04Q-.3 .04 -.02 -.06L.02 -.76M-.64 -.04L-.76 -.24M-.64 -.04L-.74 .16M.66 -.02Q.4 .1 .28 .34L.2 .8M-.02 -.06L.2 .06',
    },
    lowerMolar: {
        squareness: 3.3,
        taper: 0.05,
        cusps: [
            { x: -0.52, y: -0.44, rx: 0.36, ry: 0.4 },
            { x: 0.1, y: -0.46, rx: 0.32, ry: 0.38 },
            { x: 0.64, y: -0.3, rx: 0.26, ry: 0.32 },
            { x: -0.42, y: 0.48, rx: 0.42, ry: 0.4 },
            { x: 0.38, y: 0.48, rx: 0.42, ry: 0.4 },
        ],
        pits: [{ x: 0, y: 0, rx: 0.8, ry: 0.36 }],
        grooves:
            'M-.7 .02L-.2 -.06L.04 .1L.36 -.04L.7 .06M-.2 -.06L-.22 -.76M.36 -.04L.42 -.72M.04 .1L.02 .78M-.7 .02L-.8 -.16M-.7 .02L-.8 .2',
    },
};
