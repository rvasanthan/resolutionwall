# The Great Wall of Vinaygam Brothers 📌🔥

A cork-board wall where everyone sticks up the tasks they promised to do, on real-looking sticky notes.
Notes glow as the deadline gets close, **catch fire** when it passes, and go into **total meltdown** after the close-by date.
Friends can roast you with tomatoes 🍅, snails 🐌 and GIFs until you finish. One codebase builds the **web app, the iOS app and the Android app**.

## What's in it

| Feature | How it works |
|---|---|
| **Admin** | The account whose email is set as admin (see setup) gets the 🛠️ Admin desk. |
| **Sign-up window** | Admin flips the hanging *SIGN-UPS OPEN / CLOSED* sign. While open anyone can join; once closed nobody new can sign up (enforced in the database), existing members just sign in. |
| **Walls → Tasks** | Anyone can build a wall (tabs along the top) and stick notes on it. Everyone sees and can open every note on every wall. Notes can be dragged around the cork. |
| **Your look** | At sign-up you pick your sticky-note colour and a name watermark (repeating, rubber stamp or signature). Change it any time from your name chip. |
| **New note** | Brief, description, deadline (quick picks or date/time) and *when it should be closed*. |
| **On the note** | Owner's watermark, brief, description, deadline + countdown, and an ⓘ icon whose tooltip shows the description, comments and criticism. |
| **Heat** | Calm → *glowing* when the deadline nears → *urgent pulse & wiggle* → **burning** (flames, embers, smoke) after the deadline → **meltdown** (charred, shaking) after the close-by date. |
| **Approvers** | Admin ticks who is an approver. Owner presses *I did it!* → an approver checks it → note gets an APPROVED stamp → only then can the owner peel it off (it flutters off the wall into the 🫙 jar, with confetti). |
| **Extensions** | Owner can *beg for more time*; it waits for an approver. Every granted extension sticks a 🩹 band-aid on the note. |
| **Roasts** | When a note is burning or has been extended, others can throw roasts with stickers (🍅 actually flies across the screen and splats) and GIFs. Cheers and normal comments are always allowed. |
| **Fame & Shame** | Chalkboard leaderboard with points and titles like *🔥 Professional Arsonist* and *🩹 Extension Collector*. |

## Run it locally (Demo mode, zero setup)

```bash
nvm use        # Node 24 (Capacitor CLI needs it)
npm install
npm run dev
```

With no Firebase settings the app runs in **Demo mode**: data is kept in your browser only, with a few sample notes so the wall isn't empty.
Set `VITE_ADMIN_EMAIL` in `.env.local` to choose the demo admin (otherwise the first person to sign up is admin).

## Connect the real backend (Firebase, free Spark plan)

1. Create a project at [console.firebase.google.com](https://console.firebase.google.com) (stay on the free **Spark** plan).
2. **Build → Authentication → Get started → Email/Password → Enable.**
3. **Build → Firestore Database → Create database** (production mode, pick a region near you).
4. In Firestore, **Start collection** `private`, document ID `admin`, one field `email` (string) = the admin's email.
   This keeps the admin email out of the code. The admin should be the first to sign up.
5. **Project settings → Your apps → Web (`</>`)**, register an app and copy the config into `.env.local`:
   ```
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_APP_ID=...
   ```
   (These values are not secret: the security rules protect the data.)
6. Publish the security rules: `npx firebase login`, `npx firebase use --add` (pick your project), then `npx firebase deploy --only firestore:rules`.
7. `npm run dev`. The *Demo mode* badge disappears and everyone shares the same wall in real time.

Optional: add a free [GIPHY](https://developers.giphy.com) key as `VITE_GIPHY_KEY` for GIF search in roasts (without it, people paste a GIF link).

### Who can do what (enforced in `firestore.rules`)

- Sign-up only works while the admin has the window open (the admin can always join). A blocked sign-up leaves no account behind.
- Nobody can make themselves admin or approver; only the admin toggles approvers and the sign-up window.
- Only a note's owner can ask for completion or an extension. Only an approver (never on their own note; the admin on anything) can grant it, and the deadline can only move to exactly what was requested, once.
- Only the owner (or admin) can peel off an approved note. Anyone can drag notes around. Comments are always posted under your own name.
- People who aren't members see nothing.

`npm run test:rules` runs 14 tests against these rules in the Firebase emulator (needs Java 21+).
`npm run emulators` + `npm run dev:emulator` runs the whole app against local emulators, no Firebase project needed
(add the `private/admin` document in the emulator first).

## iOS and Android

The `ios/` and `android/` folders are [Capacitor](https://capacitorjs.com) projects that wrap the same web build.

```bash
npm run cap:android   # builds web, syncs, opens Android Studio
npm run cap:ios       # builds web, syncs, opens Xcode (macOS only)
```

Every push to `main` runs GitHub Actions: it tests the security rules, builds the web app and an **Android debug APK** you can download from the run's *Artifacts* and install on any Android phone.
Add the four `VITE_FIREBASE_*` values as repository secrets so those builds use the real backend.

## Hosting (free)

`firebase.json` is ready for Firebase Hosting: `npm run build && npx firebase deploy --only hosting`.

## Stack

React 19 + TypeScript + Vite · Capacitor 9 · Firebase (Auth, Cloud Firestore with realtime listeners, Hosting) · pure CSS for the cork, paper, flames and animations · self-hosted handwriting fonts (Caveat, Permanent Marker, Patrick Hand).
