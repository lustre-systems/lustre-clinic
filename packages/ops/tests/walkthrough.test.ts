import { expect, test } from 'bun:test';
import { findElement } from '../server/walkthrough/screen.ts';
import { readWalkthrough, slidesKey } from '../server/walkthrough/slides.ts';

test('findElement gives the middle of the element with the testID', () => {
    const dump =
        '<hierarchy><node resource-id="a" bounds="[0,0][10,10]"><node resource-id="b" bounds="[100,200][300,240]" /></node></hierarchy>';
    expect(findElement(dump, 'b')).toEqual({ x: 200, y: 220 });
    expect(findElement(dump, 'c')).toBeNull();
});

test('a phone updating to 1.13.0 gets its slides, by role', async () => {
    const walkthrough = await readWalkthrough('1.12.0', '1.13.0');
    expect(walkthrough.isNew).toBe(true);
    expect(walkthrough.versions).toEqual(['1.13.0']);
    expect(walkthrough.slides.secretary.map((slide) => slide.id)).toEqual(['self-fill', 'faq']);
    expect(walkthrough.slides.doctor.map((slide) => slide.id)).toEqual(['stats-expenses', 'faq']);
});

test('a release without slides falls back to the newest ones and says so', async () => {
    const walkthrough = await readWalkthrough('2.0.0', '2.0.1');
    expect(walkthrough.isNew).toBe(false);
    expect(walkthrough.versions.length).toBe(1);
});

test('the fallback is the newest release, not the last one listed', async () => {
    const walkthrough = await readWalkthrough('2.0.0', '2.1.0');
    expect(walkthrough.versions).toEqual(['2.0.0']);
});

test('2.0.0 shows the desk only the requirements, and every slide says 2.0.0', async () => {
    const { slides, versions } = await readWalkthrough('1.13.1', '2.0.0');
    expect(versions).toEqual(['2.0.0']);
    expect(slides.secretary.map((slide) => slide.id)).toEqual(['requirements']);
    expect(slides.doctor.map((slide) => slide.id)).toEqual([
        'requirements',
        'requirements-setup',
        'tooth-chart',
        'day-touches',
        'foldables',
    ]);
});

test('slides waiting for another version are refused, not shown under the wrong one', async () => {
    await expect(readWalkthrough('1.13.1', '1.14.0')).rejects.toThrow('written for 2.0.0, not 1.14.0');
    await expect(readWalkthrough('1.13.1', '3.0.0')).rejects.toThrow('written for 2.0.0, not 3.0.0');
});

test('slidesKey changes with the picture on a slide', async () => {
    const walkthrough = await readWalkthrough('1.12.0', '1.13.0');
    const edited = structuredClone(walkthrough);
    const slide = edited.slides.doctor[0];
    if (slide) slide.art = 'other';
    expect(slidesKey(edited)).not.toBe(slidesKey(walkthrough));
});
