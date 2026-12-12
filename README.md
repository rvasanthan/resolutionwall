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

With no Supabase keys the app runs in **Demo mode**: data is kept in your browser only, with a few sample notes so the wall isn't empty.
Set `VITE_ADMIN_EMAIL` in `.env.local` to choose the demo admin (otherwise the first person to sign up is admin).

## Connect the real backend (Supabase, free)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open `supabase/schema.sql`, replace `CHANGE_ME@example.com` with the admin's email, then paste the whole file into **SQL Editor → Run**. (Don't commit the real email if the repo is public.)
3. **Authentication → Sign In / Providers → Email**: turn off *Confirm email* if you want people to get in straight away (otherwise they confirm by email first).
4. Copy `.env.example` to `.env.local` and fill `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Project Settings → API).
5. `npm run dev` — the *Demo mode* badge disappears and everyone shares the same wall in real time.

Optional: add a free [GIPHY](https://developers.giphy.com) key as `VITE_GIPHY_KEY` for GIF search in roasts (without it, people paste a GIF link).

All permission rules live in the database (row-level security + functions), so the app can't be tricked from the browser:
only admins toggle the sign-up window and approvers, only approvers decide requests (never on their own notes, except the admin), only owners ask for completion/extension and peel approved notes.

## iOS and Android

The `ios/` and `android/` folders are [Capacitor](https://capacitorjs.com) projects that wrap the same web build.

```bash
npm run cap:android   # builds web, syncs, opens Android Studio
npm run cap:ios       # builds web, syncs, opens Xcode (macOS only)
```

Every push to `main` runs GitHub Actions, which builds the web app and an **Android debug APK** you can download from the run's *Artifacts* and install on any Android phone.
Add the Supabase keys as repository secrets (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) so those builds use the real backend.

## Stack

React 19 + TypeScript + Vite · Capacitor 9 · Supabase (Postgres, Auth, Realtime) · pure CSS for the cork, paper, flames and animations · self-hosted handwriting fonts (Caveat, Permanent Marker, Patrick Hand).
