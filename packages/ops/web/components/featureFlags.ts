export interface FeatureFlag {
    key: string;
    name: string;
    note: string;
}

/** What the Clinics page offers. The example goes once there is a real flag. */
export const FEATURE_FLAGS: FeatureFlag[] = [
    { key: 'example', name: 'Example feature', note: 'What the clinic gets when this is on.' },
];
