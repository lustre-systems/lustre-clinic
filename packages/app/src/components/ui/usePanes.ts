import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BOTTOM_ROOM, type Panes, panesFor } from '../../theme';

export type ScreenPanes = Panes & {
    /** Room the tabs along the bottom take, the system's gesture strip included; 0 anywhere else. */
    foot: number;
};

export function usePanes(): ScreenPanes {
    const { width, height } = useWindowDimensions();
    const { bottom } = useSafeAreaInsets();
    const panes = panesFor(width, height);
    return { ...panes, foot: panes.bar === 'bottom' ? BOTTOM_ROOM + bottom : 0 };
}
