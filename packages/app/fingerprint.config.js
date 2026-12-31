module.exports = {
    sourceSkips: ['ExpoConfigVersions', 'PackageJsonAndroidAndIosScriptsIfNotContainRun'],
    // Compiled into the APK, but outside the android/ folder Expo looks at.
    extraSources: [
        { type: 'dir', filePath: 'modules/lustre-tunnel/go', reasons: ['tunnel'] },
        { type: 'file', filePath: 'modules/lustre-tunnel/build-native.sh', reasons: ['tunnel'] },
    ],
};
