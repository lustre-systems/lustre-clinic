import { currentFoldCover, uncoverFold } from '../../modules/lustre-fold';
import { onScreenSettled } from '../theme';

/** Every label is drawn again once the screen settles, and that takes a few frames to show. */
const REDRAW_MS = 150;

/** Lifts the native cover over a fold once the new layout is on the screen. */
export function liftFoldCover(): () => void {
    return onScreenSettled(() => {
        const cover = currentFoldCover();
        const uncover = () => uncoverFold(cover);
        requestAnimationFrame(() => setTimeout(uncover, REDRAW_MS));
    });
}
