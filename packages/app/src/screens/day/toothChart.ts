import type { Tooth } from '@lustre/shared';
import { ANATOMY, type Anatomy, CROWNS, type Jaw, type Spot, type ToothSet } from './toothCrowns';

export const CHART_WIDTH = 390;
export const CHART_HEIGHT = 476;

const CENTER_X = CHART_WIDTH / 2;
const TOUCH_REACH = 46;
const CURVE_STEPS = 400;
const OUTLINE_STEPS = 48;
const TOOTH_GAP = 1.4;
const NUMBER_GAP = 14;
const NUMBER_BASELINE = 4;
const BABY_LETTERS = ['A', 'B', 'C', 'D', 'E'];

type Arch = { halfWidth: number; height: number; frontY: number };
type CurvePoint = { x: number; y: number; length: number };
type CurveSpot = { x: number; y: number; dx: number; dy: number };

// A tooth's place on the patient's left; the right side is its mirror image.
type Seat = { x: number; y: number; numberX: number; numberY: number; transform: string };
type Drawing = { outline: string; grooves: string; cusps: Spot[]; pits: Spot[] };

export type ChartTooth = Drawing & {
    code: Tooth;
    mark: string;
    x: number;
    y: number;
    numberX: number;
    numberY: number;
    transform: string;
};

const ARCHES: Record<ToothSet, Record<Jaw, Arch>> = {
    adult: {
        U: { halfWidth: 142, height: 178, frontY: 44 },
        L: { halfWidth: 138, height: 178, frontY: 436 },
    },
    baby: {
        U: { halfWidth: 118, height: 146, frontY: 58 },
        L: { halfWidth: 114, height: 146, frontY: 420 },
    },
};

function curvePoints(arch: Arch, jaw: Jaw): CurvePoint[] {
    const down = jaw === 'U' ? 1 : -1;
    const points: CurvePoint[] = [{ x: 0, y: arch.frontY, length: 0 }];
    let last = { x: 0, y: arch.frontY, length: 0 };
    for (let step = 1; step <= CURVE_STEPS; step++) {
        const angle = (step / CURVE_STEPS) * (Math.PI / 2);
        const x = arch.halfWidth * Math.sin(angle);
        const y = arch.frontY + down * arch.height * (1 - Math.cos(angle));
        const length = last.length + Math.hypot(x - last.x, y - last.y);
        last = { x, y, length };
        points.push(last);
    }
    return points;
}

function pointAt(points: readonly CurvePoint[], length: number): CurveSpot {
    let from = { x: 0, y: 0, length: 0 };
    let to = from;
    for (const point of points) {
        from = to;
        to = point;
        if (point.length >= length) break;
    }
    return { x: to.x, y: to.y, dx: to.x - from.x, dy: to.y - from.y };
}

function superellipse(value: number, squareness: number): number {
    return Math.sign(value) * Math.abs(value) ** (2 / squareness);
}

function outlinePath(anatomy: Anatomy, halfWidth: number, halfDepth: number): string {
    const corners: string[] = [];
    for (let step = 0; step < OUTLINE_STEPS; step++) {
        const angle = (step / OUTLINE_STEPS) * Math.PI * 2;
        const y = superellipse(Math.sin(angle), anatomy.squareness);
        const narrowing = 1 - anatomy.taper * y;
        const x = superellipse(Math.cos(angle), anatomy.squareness) * narrowing;
        corners.push(`${(x * halfWidth).toFixed(2)} ${(y * halfDepth).toFixed(2)}`);
    }
    return `M${corners.join('L')}Z`;
}

function scaledPath(path: string, halfWidth: number, halfDepth: number): string {
    let isX = true;
    return path.replace(/-?\d*\.?\d+/g, (value) => {
        const scaled = Number(value) * (isX ? halfWidth : halfDepth);
        isX = !isX;
        return scaled.toFixed(2);
    });
}

function scaledSpots(spots: readonly Spot[], halfWidth: number, halfDepth: number): Spot[] {
    return spots.map((spot) => ({
        x: spot.x * halfWidth,
        y: spot.y * halfDepth,
        rx: spot.rx * halfWidth,
        ry: spot.ry * halfDepth,
    }));
}

function drawCrown(anatomy: Anatomy, halfWidth: number, halfDepth: number): Drawing {
    return {
        outline: outlinePath(anatomy, halfWidth, halfDepth),
        grooves: scaledPath(anatomy.grooves, halfWidth, halfDepth),
        cusps: scaledSpots(anatomy.cusps, halfWidth, halfDepth),
        pits: scaledSpots(anatomy.pits, halfWidth, halfDepth),
    };
}

function seatOnArch(spot: CurveSpot, jaw: Jaw, halfDepth: number): Seat {
    const cheekward = jaw === 'U' ? 1 : -1;
    const slope = Math.hypot(spot.dx, spot.dy);
    const outX = (cheekward * spot.dy) / slope;
    const outY = (-cheekward * spot.dx) / slope;
    const distance = halfDepth + NUMBER_GAP;
    const turn = (Math.atan2(spot.dy, spot.dx) * 180) / Math.PI;
    return {
        x: spot.x,
        y: spot.y,
        numberX: spot.x + outX * distance,
        numberY: spot.y + outY * distance + NUMBER_BASELINE,
        transform: `rotate(${turn}) scale(1 ${cheekward})`,
    };
}

function placeTooth(side: 'R' | 'L', jaw: Jaw, mark: string, seat: Seat, drawing: Drawing): ChartTooth {
    // The chart faces the patient, so their right is on the screen's left.
    const mirror = side === 'R' ? -1 : 1;
    const x = CENTER_X + mirror * seat.x;
    return {
        ...drawing,
        code: `${jaw}${side}${mark}` as Tooth,
        mark,
        x,
        y: seat.y,
        numberX: CENTER_X + mirror * seat.numberX,
        numberY: seat.numberY,
        transform: `translate(${x} ${seat.y}) scale(${mirror} 1) ${seat.transform}`,
    };
}

function layJaw(set: ToothSet, jaw: Jaw): ChartTooth[] {
    const crowns = CROWNS[set][jaw];
    const points = curvePoints(ARCHES[set][jaw], jaw);
    const curveLength = points.at(-1)?.length ?? 0;
    const crownsLength = crowns.reduce((sum, crown) => sum + crown.width, 0);
    const scale = curveLength / crownsLength;

    const teeth: ChartTooth[] = [];
    let used = 0;
    for (const [index, crown] of crowns.entries()) {
        const width = crown.width * scale;
        const halfWidth = (width - TOOTH_GAP) / 2;
        const halfDepth = (crown.depth * scale) / 2;
        const spot = pointAt(points, used + width / 2);
        used += width;

        const mark = set === 'baby' ? (BABY_LETTERS[index] ?? '') : String(index + 1);
        const seat = seatOnArch(spot, jaw, halfDepth);
        const drawing = drawCrown(ANATOMY[crown.kind], halfWidth, halfDepth);
        teeth.push(placeTooth('R', jaw, mark, seat, drawing));
        teeth.push(placeTooth('L', jaw, mark, seat, drawing));
    }
    return teeth;
}

export const CHART_TEETH: Record<ToothSet, readonly ChartTooth[]> = {
    adult: [...layJaw('adult', 'U'), ...layJaw('adult', 'L')],
    baby: [...layJaw('baby', 'U'), ...layJaw('baby', 'L')],
};

export function nearestTooth(teeth: readonly ChartTooth[], x: number, y: number): Tooth | null {
    let nearest: Tooth | null = null;
    let nearestDistance = TOUCH_REACH;
    for (const tooth of teeth) {
        const distance = Math.hypot(tooth.x - x, tooth.y - y);
        if (distance < nearestDistance) {
            nearest = tooth.code;
            nearestDistance = distance;
        }
    }
    return nearest;
}
