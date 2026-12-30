import { size, space } from './tokens';

const LIST_MAX = 430;
const TWO_COLUMNS = 720;
const NEAR_SQUARE = 1.3;
const HELD_OPEN = 720;
const HELD_SQUARE = 900;

/** Where the floating tabs sit on a wide screen: by the thumb on an open foldable, along the bottom on a tablet. */
export type BarPlace = 'side' | 'bottom';

export type Panes = {
    wide: boolean;
    /** Width of the list pane; 0 on a phone, where a page covers the whole screen. */
    list: number;
    bar: BarPlace | null;
    /** The card beside the list is wide enough for two columns, as on a tablet lying down. */
    roomy: boolean;
};

export function panesFor(width: number, height: number): Panes {
    if (width < size.wide) return { wide: false, list: 0, bar: null, roomy: false };
    const short = Math.min(width, height);
    const square = Math.max(width, height) / short < NEAR_SQUARE;
    const held = short < HELD_OPEN || (square && short < HELD_SQUARE);
    const list = Math.round(Math.min(width / 2, LIST_MAX));
    return {
        wide: true,
        list,
        bar: held ? 'side' : 'bottom',
        roomy: width - list >= TWO_COLUMNS,
    };
}

/** The floating tabs, measured from the edges of the screen they float over. */
export const float = {
    item: 54,
    dot: 42,
    side: 18,
    lift: 96,
    gap: 10,
    tab: 84,
    bar: 64,
    rise: 14,
} as const;

/** Room a row beside the side tabs gives up, counted from the edge of the screen. */
export const SIDE_ROOM = float.side + float.item + space[2.5];

/** Room under the last row when the tabs run along the bottom. */
export const BOTTOM_ROOM = float.rise + float.bar + space[2.5];
