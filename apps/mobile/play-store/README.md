# Publishing Orbital on Google Play

Everything needed for the Play Store listing of the Android app (`apps/mobile`, package `com.orbital.app`).

| File | What it is |
|---|---|
| `listing/en-US/title.txt` | App name (max 30 characters) |
| `listing/en-US/short-description.txt` | Short description (max 80) |
| `listing/en-US/full-description.txt` | Full description (max 4000) |
| `release-notes/en-US.txt` | "What's new" for the first release |
| `graphics/icon-512.png` | Store icon, 512 × 512 |
| `graphics/feature-graphic-1024x500.png` | Feature graphic, 1024 × 500 |
| `data-safety.md` | Answers for the Data safety form |
| `app-content.md` | Answers for App access, Ads, Content rating, Target audience, Account deletion |
| `google-service-account.json` | **Not in git.** Your Play upload key for `eas submit` (see step 6) |

## Before the first upload

1. **Deploy the backend and website first.** Merge into `v3` so the API has `DELETE /api/v1/auth/me` and
   the website has `/privacy-policy` and `/delete-account`. Google checks both links during review.
   Open both in a browser (on mobile data if the college Wi-Fi blocks the domain).
2. **Set the web address for the app.** In EAS (expo.dev → project → Environment variables, `production`),
   add `EXPO_PUBLIC_WEB_URL` = the site's origin, for example `https://orbital.articskulk.com`. The app
   uses it for the Privacy policy link in Settings. `apps/mobile/src/lib/legal.js` has a fallback.
   Check that it's the right domain.
3. **Privacy contact email.** The policy uses `shaswat8584@gmail.com` (set in
   `apps/web/src/features/legal/legalInfo.js`; `VITE_PRIVACY_CONTACT_EMAIL` on Vercel overrides it).
   Use the same address as the developer email in Play Console.
4. **Screenshots.** Play needs at least 2 phone screenshots (16:9 or 9:16, 320 to 3840 px on each side). Take them on a
   real phone from the preview APK: Home, an issue, the issue list, Inbox, Settings. Use the review
   workspace, not real company data.
5. **Google Play developer account.** Costs a one-time US$25. New personal accounts must run a **closed test with at
   least 12 testers for 14 days** before they can publish to production. Organisation accounts skip
   this.

## Build and upload

From `apps/mobile/`:

```bash
# 1. Production build: an Android App Bundle (.aab). The version code goes up automatically.
npx eas-cli@latest build -p android --profile production

# 2a. First upload: download the .aab from the build page and upload it by hand in
#     Play Console → Testing → Internal testing → Create release. Google requires the
#     very first bundle to be uploaded manually.

# 2b. Later uploads can go straight from EAS (needs step 6):
npx eas-cli@latest submit -p android --profile production --latest
```

`eas.json` sends submissions to the **internal** track as a **draft**; promote them in Play Console.
Let Google manage the app signing key (Play App Signing, the default). EAS keeps the upload key.

## Play Console checklist

- [ ] Create app: name "Orbital", app (not game), free, accept the declarations
- [ ] Store listing: paste the texts, upload the icon, feature graphic and screenshots
- [ ] Category: **Productivity**. Contact email and website
- [ ] Privacy policy URL: `https://<your-domain>/privacy-policy`
- [ ] App content: everything in `app-content.md` and `data-safety.md`
- [ ] Account deletion URL: `https://<your-domain>/delete-account`
- [ ] Countries: choose where to release
- [ ] Internal test → closed test (12 testers, 14 days if required) → production

## 6. Automatic submit (optional)

Google Cloud → create a service account → give it access in Play Console (Users and permissions,
"Release apps to testing tracks") → download its JSON key → save it as
`apps/mobile/play-store/google-service-account.json`. It is in `.gitignore`: never commit it.

## Notes

- `com.orbital.app` had no public Play page on 2027-01-02, but the name is only reserved once you upload.
  If Play says it's taken, change `android.package` in `app.json` (and the Firebase config) before the
  first upload. It can never change after that.
- Push notifications need the FCM v1 key in EAS (see `apps/mobile/README.md`).
- Every update: bump `expo.version` in `app.json` for native changes, build, upload, and add release notes.
