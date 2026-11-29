# AeroSentry - React Native (Android, and iOS for the simulator)

The same app as the iOS (SwiftUI) and Flutter versions, in JavaScript. The screens and steps follow the iOS app; the buttons and fields are Material 3.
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
| `expo-camera` | the face capture of an authorized person (pictures from the front camera) |
| `expo-file-system` | deletes face pictures from the phone after use (came with `expo` already; now listed by name) |
| `expo-video` | the backup video player (HLS), and the alarm siren (`assets/siren.wav`) |
| `react-native-webview` | low-delay (WebRTC) video from the media server, and MJPEG video from a phone camera |
| `react-native-svg` | lines on the wall pictures |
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

Phone on a USB cable, with the backend and media server on the Mac: build with
`EXPO_PUBLIC_API_BASE=http://127.0.0.1:5078`, then run `06-flutter-app/phone-usb.sh` (it lets the phone reach the Mac
through the cable).

iOS simulator (`ios/` is also generated, so it is not in git):

```bash
npx expo prebuild --platform ios --no-install
cd ios && pod install                          # first time only (needs internet)
EXPO_PUBLIC_API_BASE=http://127.0.0.1:5078 xcodebuild -workspace AeroSentry.xcworkspace -scheme AeroSentry \
  -configuration Release -destination 'platform=iOS Simulator,name=iPhone 16' build
```

The backend address can also be changed in the app: the server button at the bottom of the sign-in screen.

## Tests

```bash
npm test                                      # the app's own rules
API_BASE=http://127.0.0.1:5078 FRAMES_DIR=... WALL_FILE=... FACES_DIR=... npm test   # against the real backend
```

These tests run the domain and data code in Node. They do not draw screens or use the phone's camera.

`e2e/` is a development-only screen test for the iOS simulator: building with `ENTRY_FILE=e2e/index.js` presses the
app's own buttons. It also needs a program on the computer that makes alerts and takes screenshots (not part of this
project). The normal app never includes this folder.

## What the app cannot do
The alarm (pop-up, siren, vibration) works only while the app is open. Face capture does not check that a live person is
in front of the camera. There is no map (it needs the internet) and no password reset or change (the server has none).

## Demo (not real) features
Drones, notification choices and storage figures are kept on the phone, because the server has no such features yet.
The screens say so.
