import { describe, expect, it } from 'bun:test';
import { COPY_AR, DECIDUOUS_TEETH, PERMANENT_TEETH, TEETH } from '@lustre/shared';
import { CHART_HEIGHT, CHART_TEETH, CHART_WIDTH, nearestTooth } from './toothChart';
import { quadrantName, toothKindName } from './toothNames';

const ALL = [...CHART_TEETH.adult, ...CHART_TEETH.baby];

describe('tooth chart', () => {
    it('lays out every tooth exactly once', () => {
        const adult: string[] = CHART_TEETH.adult.map((tooth) => tooth.code);
        const baby: string[] = CHART_TEETH.baby.map((tooth) => tooth.code);

        expect(adult.sort()).toEqual([...PERMANENT_TEETH].sort());
        expect(baby.sort()).toEqual([...DECIDUOUS_TEETH].sort());
    });

    it("puts the patient's right on the left of the screen, and the upper jaw on top", () => {
        for (const tooth of ALL) {
            const onScreenLeft = tooth.x < CHART_WIDTH / 2;
            const onTop = tooth.y < CHART_HEIGHT / 2;
            expect(onScreenLeft).toBe(tooth.code[1] === 'R');
            expect(onTop).toBe(tooth.code[0] === 'U');
        }
    });

    it('writes every number outside its arch and inside the chart', () => {
        const middleX = CHART_WIDTH / 2;
        const middleY = CHART_HEIGHT / 2;
        for (const tooth of ALL) {
            const toothDistance = Math.hypot(tooth.x - middleX, tooth.y - middleY);
            const numberDistance = Math.hypot(tooth.numberX - middleX, tooth.numberY - middleY);
            expect(numberDistance).toBeGreaterThan(toothDistance);
            expect(tooth.numberX).toBeGreaterThan(0);
            expect(tooth.numberX).toBeLessThan(CHART_WIDTH);
            expect(tooth.numberY).toBeGreaterThan(0);
            expect(tooth.numberY).toBeLessThan(CHART_HEIGHT);
        }
    });

    it('resolves a touch on a tooth to that tooth', () => {
        for (const teeth of [CHART_TEETH.adult, CHART_TEETH.baby]) {
            for (const tooth of teeth) {
                expect(nearestTooth(teeth, tooth.x, tooth.y)).toBe(tooth.code);
            }
        }
    });

    it('resolves a near miss to the closest tooth, and a touch far away to none', () => {
        const first = CHART_TEETH.adult.find((tooth) => tooth.code === 'UL8');
        if (!first) throw new Error('UL8 is not on the chart');

        expect(nearestTooth(CHART_TEETH.adult, first.x + 40, first.y)).toBe('UL8');
        expect(nearestTooth(CHART_TEETH.adult, first.x + 47, first.y)).toBeNull();
        expect(nearestTooth(CHART_TEETH.adult, CHART_WIDTH / 2, CHART_HEIGHT / 2)).toBeNull();
        expect(nearestTooth(CHART_TEETH.baby, CHART_WIDTH / 2, CHART_HEIGHT / 2)).toBeNull();
    });

    it('names every tooth in both languages', () => {
        for (const tooth of TEETH) {
            expect(quadrantName(tooth) in COPY_AR).toBe(true);
            expect(toothKindName(tooth) in COPY_AR).toBe(true);
        }
        expect(`${quadrantName('UL6')} ${toothKindName('UL6')}`).toBe('Upper left first molar');
        expect(`${quadrantName('LRE')} ${toothKindName('LRE')}`).toBe('Lower right baby second molar');
    });
});
