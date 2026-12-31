export type StageSize = { width: number; height: number };

const MOST_OF_WINDOW = 0.45;
const SHORTEST = 240;
// The sheet's height, less the words, the buttons and the navigation bar around the stage.
const SHEET_RATIO = 0.86;
const AROUND = 480;

/** As tall as the sheet allows without scrolling the buttons away. */
export function stageHeight(windowHeight: number): number {
    const left = windowHeight * SHEET_RATIO - AROUND;
    return Math.max(Math.min(windowHeight * MOST_OF_WINDOW, left), SHORTEST);
}
