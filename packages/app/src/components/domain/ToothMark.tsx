import Svg, { Path } from 'react-native-svg';
import type { IconProps } from './icons';

const OUTLINE =
    'M7 1.5c2 0 3 1 5 1s3-1 5-1c3.3 0 5 2.600 5 5.800 0 3.200-1.500 5-2.200 8-.6 2.700-.7 7.200-2.800 7.200-2 0-1.700-6.500-5-6.500s-3 6.500-5 6.500c-2.100 0-2.200-4.500-2.800-7.200C3.500 12.300 2 10.500 2 7.300 2 4.100 3.700 1.500 7 1.500Z';

export function ToothMark({ size = 24, stroke }: IconProps) {
    return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
            <Path d={OUTLINE} fill={stroke} />
        </Svg>
    );
}
