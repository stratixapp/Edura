# Play Console > App content > Data safety: suggested answers

These match how the app is built. Re-check against the code if you add SDKs or features. Google may request evidence.

**Does your app collect or share user data?** Yes (collects). **Is all data encrypted in transit?** Yes (HTTPS/WSS).
**Do you provide a way for users to request deletion?** Yes: in-app (Settings > Delete account) and web URL `/delete-account.html`.

| Data type (Play category) | Collected | Shared with third parties | Purpose | Optional? |
|---|---|---|---|---|
| Personal info > Name | Yes | No (service providers only) | App functionality, account management | No |
| Personal info > Email address | Yes | No | Account management, app functionality, optional email summary | No |
| Personal info > User IDs (username) | Yes | No | App functionality | No |
| Personal info > Other info (bio, location, education, interests, skills) | Yes | No | App functionality, personalisation | Yes |
| Photos and videos > Photos | Yes (profile photo, post photos, attachments) | No | App functionality | Yes |
| Files and docs | Yes (notes, certificates, chat files) | No | App functionality | Yes |
| Audio > Voice or sound recordings | Yes (voice messages; live voice-room audio is transmitted, not recorded) | No | App functionality | Yes |
| Messages > Other in-app messages | Yes | No | App functionality | No |
| App activity > Other user-generated content, in-app search history is local only | Yes (posts, comments, answers, progress) | No | App functionality | No |
| Device or other IDs (push token) | Yes (Android app) | No | App functionality (notifications) | Yes |

Notes for the form:
- "Shared" means transferred to a third party other than a service provider acting on your behalf. Supabase, Firebase Cloud Messaging, LiveKit, Resend and your host are service providers (processors), which Google lets you exclude from "sharing". Confirm that with your own agreements.
- No location is collected beyond the free-text "location" a user types in their profile.
- No advertising ID, no analytics SDK, no crash-reporting SDK is included.
- Security practices to tick: data encrypted in transit; users can request deletion.
