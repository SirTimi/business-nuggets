# Business Nuggets mobile

Expo SDK 58 / React Native. The mobile app uses the existing Business Nuggets API and is independent of the Next.js web build.

## Run on Android / iOS

From `mobile/`:

```sh
npm ci
npx expo-doctor
npx tsc --noEmit
npx expo start
```

Use an SDK-compatible Expo Go or development build. The public production API URL is the default; to use a test backend, set `EXPO_PUBLIC_API_URL` in `.env.local` (no secrets in EXPO_PUBLIC variables). Native login uses bearer authentication and SecureStore. The web preview is not the target: its token is in memory only and the backend may reject browser CORS requests.

## Implemented

- Dark sign-in and account creation matching the supplied reference with the current brand orange.
- Password visibility, registration confirmation and legal-policy links.
- Real login, registration, password reset request and logout API integration.
- Secure native session restoration; expired sessions are cleared and temporary network failures allow retry.
- Cream password recovery screen and minimal authenticated home shell.

The home feed, onboarding, full reset flow (reset email opens the existing web flow), native admin 2FA, app icon and production release settings are future work. Do not use a real customer account for development testing without authorization.
