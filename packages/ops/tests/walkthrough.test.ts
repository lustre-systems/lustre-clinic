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
    const walkthrough = await readWalkthrough('1.13.0', '1.13.1');
    expect(walkthrough.isNew).toBe(false);
    expect(walkthrough.versions.length).toBe(1);
});

test('the fallback is the newest release, not the last one listed', async () => {
    const walkthrough = await readWalkthrough('1.14.0', '1.14.1');
    expect(walkthrough.versions).toEqual(['1.14.0']);
});

test('slidesKey changes with the picture on a slide', async () => {
    const walkthrough = await readWalkthrough('1.12.0', '1.13.0');
    const edited = structuredClone(walkthrough);
    const slide = edited.slides.doctor[0];
    if (slide) slide.art = 'other';
    expect(slidesKey(edited)).not.toBe(slidesKey(walkthrough));
});
