# Orbital Mobile (`apps/mobile`)

React Native + Expo (Expo Router) companion app for Orbital, sharing the monorepo's single root `package-lock.json` and talking directly to `/api/v1` with Supabase bearer auth.

## Local Development

From the repo root:

```bash
npm ci
cp apps/mobile/.env.example apps/mobile/.env
# Fill in EXPO_PUBLIC_API_URL, EXPO_PUBLIC_SUPABASE_URL,
# EXPO_PUBLIC_SUPABASE_ANON_KEY, and EXPO_PUBLIC_PASSWORD_RESET_URL.
npm start -w apps/mobile
```

- For a physical phone on the same Wi-Fi, set `EXPO_PUBLIC_API_URL` to `http://<your-lan-ip>:5000/api/v1` (Android emulator: `http://10.0.2.2:5000/api/v1`).
- `apps/mobile/scripts/expo.mjs` resolves `expo/package.json` dynamically and prepends its `node_modules` directory to `NODE_PATH` so hoisted workspace tools (such as `babel-preset-expo`) resolve `expo/config`.
- `npm run build -w apps/mobile` exports the Android Hermes JS/assets bundle to `apps/mobile/dist/` (it does not build an APK).

## Verification Commands

```bash
npm run lint -w apps/mobile
npm test -w apps/mobile
npm run build -w apps/mobile
```

## First Connected EAS Release

From `apps/mobile/` (requires an Expo account with access to Orbital):

1. Link the project:

```bash
npx eas-cli@latest --version
npx eas-cli@latest login
npx eas-cli@latest init
```

2. Set `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, and `EXPO_PUBLIC_PASSWORD_RESET_URL` in the matching EAS environments (`development`, `preview`, `production`). Use only the public Supabase anon key and an allowlisted web `/reset-password` URL.

3. Install OTA/dev-client packages and configure updates:

```bash
node scripts/expo.mjs install expo-updates expo-dev-client
npx eas-cli@latest update:configure
node scripts/expo.mjs config --type public
```

Confirm `app.json` contains `"runtimeVersion": { "policy": "appVersion" }`, the linked `extra.eas.projectId`, and matching `updates.url` (`https://u.expo.dev/<projectId>`). Commit `apps/mobile/package.json`, `apps/mobile/app.json`, and the root `package-lock.json` together.

4. Complete the backend & push prerequisites below (including FCM v1 credentials for Android), then build the installable preview APK:

```bash
npx eas-cli@latest build -p android --profile preview
```

For incompatible native changes (including preview builds), bump `expo.version` — production `autoIncrement` alone does not create a new OTA runtime.

## OTA Updates (No APK Reinstall)

```bash
npx eas-cli@latest channel:view preview
npx eas-cli@latest update --branch preview --platform android --environment preview --message "Describe UI fix"
```

Open the installed preview APK online so the update downloads, then force-close and reopen to verify the change.

- **Ship via OTA:** compatible JS, styles, copy, screen layouts, and Metro-bundled assets.
- **Build a new APK:** initial `expo-updates` setup, Expo SDK / native module changes, permissions/plugins, app icon or splash changes, or changing the embedded update URL/channel.

## Push Notification Deployment Prerequisites

1. Apply database migration `20261230113000_push_tokens` against the deployment Postgres DB (`npm run db:migrate -w apps/api` / `prisma migrate deploy`) and regenerate the client (`prisma generate`).
2. Deploy the matching `apps/api` build.
3. For Android remote push, configure the Firebase Android client for `com.orbital.skulk` and upload FCM v1 sending credentials in EAS before building the QA APK (the EAS project ID alone is not sufficient).

## Real-Device QA Checklist (Android Preview APK)

- [ ] Cold start → sign in → force-kill → reopen stays signed in with the same Orbital profile.
- [ ] Sign out → sign in as a different account → zero leaked workspace, issue, or notification data.
- [ ] Switch rapidly between two workspaces → zero flash of old data.
- [ ] Open an issue with a CRLF GitHub checklist → criteria render immediately and toggle cleanly.
- [ ] Create an issue with network disabled → shows error and retains draft text.
- [ ] Member under `Admins only` policy does not see **Publish to GitHub**.
- [ ] Member under `All members` policy sees **Publish to GitHub** and can create a linked issue.
- [ ] Tap a push notification (warm and cold start) → opens the exact issue in the right workspace.
- [ ] Publish a tiny text change via `eas update --branch preview` → appears after download + reopen without reinstalling the APK.
