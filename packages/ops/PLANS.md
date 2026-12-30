# What is coming up

The dependency dashboard gives this to Claude when it asks which updates are worth doing. Keep it short and current.

- The wide-screen layout is on `main` (PR #159) but not shipped yet. It ships first, on Expo SDK 57.
- iOS work starts soon after that. The app is Android-only today, and its four native modules (alarm, listener, whatsapp, fold) are too.
- Go to Expo SDK 58 before iOS work starts, on its own branch, so the iOS app is not built on 57 and then migrated. Skip 59 until it is stable.
- Known risks in SDK 58: `@gorhom/bottom-sheet` with gesture handler 3 (every sheet uses it, test it first), `File.write()` becoming async where clinic data is sealed, Sentry 7 to 8, and R8 on by default in release builds.
- Postgres stays on 17. Moving it is a planned migration.
