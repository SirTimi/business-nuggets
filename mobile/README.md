# Business Nuggets mobile

Expo SDK 58 / React Native. Existing Business Nuggets API; independent of the Next.js web build.

## Run on Android / iOS

From mobile/:

```sh
npm ci
npx expo-doctor
npx tsc --noEmit
npx expo start --clear
```

Use an SDK-compatible Expo Go or development build. Set EXPO_PUBLIC_API_URL in .env.local for a test backend (never store secrets in EXPO_PUBLIC variables). Native authentication uses bearer tokens and SecureStore; browser previews are memory-only and may be affected by backend CORS.

## Implemented in this phase

- Dark login and sign up, cream password recovery.
- Visitor Home, signed-in Home and Library, using the published archive and actual member history/preferences.
- Home / Library / Search / Saved / Profile navigation.
- Topic, challenge, scripture and collection filtering.
- Basic Nugget preview/explicit open action, saved Nuggets and an in-app shared commentary/musical mini-player.
- No fake listening progress, no automatic teaching opens and the same three-preview gating as the web app for non-premium members.

Native build, lint, typecheck, authentication, real-data and audio tests must be run on the development device before release. Full reader and detail design, advanced settings, onboarding, membership payments, native background/lock-screen audio and app store configuration remain separate work.

### Search, Saved and Profile

Search suggestions and suggested terms use published catalog data (not measured search popularity). Saved Nuggets show real save dates and filter by topic. Profile reads account and photo details, links to personal details, interests, following topics, playback speed, download and notification settings. Personal details, interests, following and bookmark removal use existing APIs. Playback speed is stored on the native device; offline downloads, automatic next track, native push preferences, and following authors are not implemented. The backend currently supports following topics. Test these flows on a native device before release.
