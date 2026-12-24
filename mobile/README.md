# Legal Connect mobile app

Flutter app for Android and iPhone. It uses the same Supabase project and AI routes as the website.

## Set up

1. Install [Flutter](https://docs.flutter.dev/get-started/install) (built with 3.50.2) and run `flutter doctor`.
2. Copy `env.example.json` to `env.json` and fill it in. Use the publishable (anon) key, never the `service_role` key. `env.json` is ignored by git.
3. Run `flutter pub get`.

## Run

```
flutter run --dart-define-from-file=env.json
```

## iPhone (needs a Mac with Xcode)

The iPhone version has not been built or tested yet.

1. Run `open ios/Runner.xcworkspace`.
2. In Runner > Signing & Capabilities, choose your Apple ID as the Team. If the bundle identifier is taken, change it to a unique one.
3. Connect the iPhone, trust the Mac, and turn on Settings > Privacy & Security > Developer Mode.
4. Run `flutter run --release --dart-define-from-file=env.json`.

With a free Apple ID the app stops opening after 7 days. Run step 4 again to renew it.

## Android release

```
flutter build apk --release --target-platform android-arm64,android-arm --dart-define-from-file=env.json
```

The signing key is kept outside this repository. Set `LEGAL_CONNECT_SIGNING` to the folder holding `keystore.properties` and the key file. Without it, the debug key is used, and that APK cannot update an app signed with the real key.

## Checks

```
flutter analyze
flutter test
```
