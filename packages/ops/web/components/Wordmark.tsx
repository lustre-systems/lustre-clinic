// The approved files keep empty space to the right of the letters, which the crop leaves out.
const CROP = 'h-[78px] w-[166px] object-cover object-left';

interface WordmarkProps {
    name: string;
    light: string;
    dark: string;
}

export function Wordmark({ name, light, dark }: WordmarkProps) {
    return (
        <>
            <img src={light} alt={name} className={`theme-light ${CROP}`} />
            <img src={dark} alt={name} className={`theme-dark ${CROP}`} />
        </>
    );
}
