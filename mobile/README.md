# Doorway for Android

A Flutter app that opens the "Auditorium and outer area" venue of the live site
(https://namma-space-three.vercel.app) in five ways: Walk, AR guide, VR walk, Arena and Intro.

The venue itself is the live site, shown full-screen inside the app, so the app always has the
current version and needs an internet connection. The app adds what a browser tab does not:

- a home screen with one button for each way in;
- the camera (AR guide) and the microphone (voice chat), asked for when a page needs them;
- the screen kept on, and the system bars out of the way;
- the back button going back within the venue first, then to the home screen;
- only this venue: the site's switch to its other venues is blocked.

The app wears the "Ember" colours (warm coral on charcoal), set as constants at the top of
`lib/main.dart`, and asks the site for the same skin (`&skin=ember`, see `src/index.css`), so the
pages inside it match its home screen.

All of the app is in `lib/main.dart`. The venue, the site's address and the list of modes are
constants at the top of that file.

## Building

Needs Flutter 3.50 or later, the Android SDK (platform 37) and JDK 21. JDK 17 compiles the app
but the Android build's final check fails on it.

```
flutter pub get
flutter analyze
flutter test
flutter build apk --release
```

The APK is written to `build/app/outputs/flutter-apk/app-release.apk`. As set up here, the
release build is signed with the debug key: it installs on any phone that allows apps from
outside the Play Store, and it cannot be uploaded to the Play Store. For that, add a signing
key of your own (https://flutter.dev/to/reference-keystore).

If Gradle's own download is slow (it comes from GitHub's file servers), download
`gradle-9.5.0-all.zip` from a mirror, check it against the `distributionSha256Sum` in
`android/gradle/wrapper/gradle-wrapper.properties`, and point `distributionUrl` at the file.

## What has and has not been tried

The app builds, analyses clean and passes its tests. It has not yet been run on a phone.
On Android the AR guide inside the app uses the camera with the phone's sensors; the phone's
full AR tracking is only offered by the Chrome browser.
