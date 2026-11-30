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

### Nugget details, reader and full player

The cream detail/reader/player surfaces use the existing teaching API, enforce the current free-preview and Premium-reader gates, and require an explicit open for a new allowance selection. Notes, saving, sharing and playlist add/create use existing endpoints. Full player shares the in-app audio instance and exposes speed, seek, skip, repeat and an accessible-track queue. Download is intentionally unavailable until offline authorization and caching are implemented. Native background/lock-screen audio and device validation remain pending. The backend uses one history progress field for both reading and listening, matching its existing contract.

### Collection, topic and challenge details

Library and Home discovery links open the new detail routes. Collections preserve published unit order and show a total only when all duration labels can be parsed. Play All queues currently accessible commentary and refreshes the feed before automatic advancement; it does not spend new selections. Topic follows use the account API; collection and challenge follows are device-local (as on the website) and do not sync across devices. Topic subtopics and related challenges are derived from the actual archive. Native testing, lint and TypeScript validation remain pending.

### Onboarding, queue and notifications

Registration opens the same category and five-Nugget preference selection used on the web, followed by the confirmation screen. Login still opens Home. Both preference arrays are saved via /users/me/preferences; the ranking weights match the web helper. The queue is shared with the audio provider and supports search/add, accessible up/down reordering, removal and clear without stopping the current track. Automatic progression rechecks access. The notification inbox uses the existing API with read/unread, mark-all-read, refresh and supported native destinations; unsupported destinations display the message. Native push delivery is separate. Native runtime and TypeScript checks remain pending.

### Notes, playlists and following

My Notes is accessible from Saved, My Playlists from Library, and Following from Profile. Notes and playlists use the existing authenticated CRUD APIs; playlist sharing uses the existing share token. Playlist playback queues accessible commentary only. Topic follows synchronize with the account; collection and challenge follows read the existing device-local SecureStore keys. No fabricated new-content badges or duration totals are shown. Native testing and TypeScript validation remain pending; playlist API requires the existing database metadata migration to be applied.
