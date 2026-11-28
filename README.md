# AeroSentry - React Native (Android)

The same app as the iOS (SwiftUI) and Flutter versions, in JavaScript with an Android (Material 3) look.
It talks only to the AeroSentry ASP.NET Core backend.

## Folders (a request travels top to bottom)

| Folder | What is in it |
|---|---|
| `App.js` | theme, splash, and which part to show: sign-in, onboarding or the tabs |
| `src/presentation/` | the screens. State is only `useState` and `useEffect` (Flutter's `setState` / `initState`) |
| `src/presentation/session.js` | creates the services; keeps who is signed in and the selected property |
| `src/domain/` | the rules and error messages (no React, no network) |
| `src/data/` | `networkLayer.js` (the only place that sends requests), one repository per feature, `alertLive.js` (SignalR) |
| `src/ui/` | theme, shared components, and `navigation.js` (a small push / pop screen stack) |

Example, "Sign In": `SignInScreen` -> `Session.signIn` -> `AuthService.signIn` (checks the email) ->
`ApiAuthRepository.signIn` -> `network.send('/auth/login')` -> backend.

## Packages and why

| Package | Used for |
|---|---|
| `react-native-paper`, `@expo/vector-icons`, `expo-font` | Material 3 buttons, fields, app bar, bottom bar, icons |
| `react-native-safe-area-context` | keeps content clear of the status and navigation bars |
| `expo-camera`, `expo-speech` | the liveness video and the spoken prompts |
| `expo-video` | live video from the media server (HLS) |
| `react-native-webview` | live MJPEG video straight from a phone camera |
| `react-native-svg` | lines on the wall pictures and the face oval |
| `expo-location` | "Use my location" on the property form (GPS, works offline) |
| `expo-secure-store` | the login token, encrypted |
| `@react-native-async-storage/async-storage` | server address, appearance, demo drones and settings |
| `expo-build-properties` | allows plain `http://` on the local network |
| `expo-status-bar`, `expo-system-ui` | status bar and window colour |

## Build and install (offline once packages and Gradle are downloaded)

Needs Node, JDK 21 and the Android SDK.

```bash
npm install                                   # first time only (needs internet)
npx expo prebuild --platform android          # creates android/ (again after changing app.json)
echo "sdk.dir=$HOME/Library/Android/sdk" > android/local.properties
cd android
JAVA_HOME=$(/usr/libexec/java_home -v 21) EXPO_PUBLIC_API_BASE=http://<mac-ip>:5080 \
  ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
adb install -r app/build/outputs/apk/release/app-release.apk
```

React Native asks for NDK 27.1 (about 1 GB). To use an NDK you already have, add this line to
`android/build.gradle`, above `apply plugin: "expo-root-project"` (`prebuild` removes it again):
`ext.ndkVersion = "28.2.13676358"`

The JavaScript is inside the release APK, so no development server is needed.
The release APK is signed with the debug key: fine for a demo, not for a store.

The backend address can also be changed in the app: the server button at the bottom of the sign-in screen.

## Tests

```bash
npm test                                      # the app's own rules
API_BASE=http://127.0.0.1:5080 FRAMES_DIR=... VIDEO=... STILL_VIDEO=... npm test   # against the real backend
```

These tests run the domain and data code in Node. They do not draw screens or use the phone's camera.

## Demo (not real) features
Drones, notification choices and storage figures are kept on the phone, because the server has no such features yet.
The screens say so.
