# Data safety form answers

Play Console → App content → Data safety. These answers match the code as of 2027-01-02 and the
privacy policy at `/privacy-policy`. If the app starts collecting something new, update both.

## Overview

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | **Yes** |
| Is all of the user data collected by your app encrypted in transit? | **Yes** (HTTPS only) |
| Do you provide a way for users to request that their data is deleted? | **Yes**: in the app (Settings → Account → Delete account) and at `https://<your-domain>/delete-account` |

## Data types collected

"Shared" means sent to a third party that is not a service provider. Supabase, Render, Vercel, Expo
and Firebase are service providers acting for Orbital, so they do not count as sharing.

| Category → type | Collected | Shared | Optional? | Purposes |
|---|---|---|---|---|
| Personal info → Name | Yes | No | Required | App functionality, Account management |
| Personal info → Email address | Yes | No | Required | App functionality, Account management |
| Personal info → User IDs | Yes (account ID; GitHub user ID if linked) | No | Required | App functionality, Account management |
| Photos and videos → Photos | **No** (only a link to a profile picture is stored, not the image) | | | |
| Messages → Other in-app messages | Yes (issue comments) | No | Optional | App functionality |
| App activity → Other user-generated content | Yes (issues, projects, labels) | No | Required | App functionality |
| App activity → App interactions | No | | | |
| Device or other IDs | Yes (push notification token) | No | Optional | App functionality (notifications) |
| App info and performance → Crash logs / Diagnostics | No (no crash reporting SDK) | | | |
| Location, Financial info, Health, Contacts, Calendar, Files, Audio, Web browsing | No | | | |

For every collected type, answer:
- **Is this data processed ephemerally?** No
- **Is collection required or optional?** As in the table (push token and comments are optional).

## Security practices to tick

- Data is encrypted in transit
- You can request that data be deleted

Do **not** tick "independent security review" unless one was done.
