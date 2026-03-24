# Argent AI

Production-ready AI chatbot SaaS-style app built with Next.js App Router, Tailwind, shadcn/ui, Firebase Auth + Firestore, custom OTP verification, and streaming AI responses.

## Features

- Email/password Firebase auth with validation and persistent sessions
- Second-factor OTP layer (Discord webhook delivery + expiry + retry limits)
- Chat workspace with responsive sidebar, message history, rename/delete chats
- Firestore-backed per-user chat storage
- Streaming AI responses through `/api/chat` (OpenRouter or Groq)
- Markdown + code highlighting + copy button + regenerate response
- Dark premium UI with smooth transitions, glass cards, skeleton loading
- Basic API rate limiting and secure HTTP-only OTP session cookie

## Tech Stack

- Next.js (App Router)
- Tailwind CSS
- shadcn/ui
- Firebase Auth + Firestore + Firebase Admin
- Node.js route handlers in Next.js

## 1) Install

```bash
npm install
```

## 2) Environment setup

Copy and fill:

```bash
cp .env.example .env.local
```

Set all keys in `.env.local`:

- Firebase web SDK public keys (`NEXT_PUBLIC_FIREBASE_*`)
- Firebase Admin service account (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`)
- `APP_SESSION_SECRET` (long random string)
- AI provider keys (`OPENROUTER_API_KEY` or `GROQ_API_KEY`)
- `DISCORD_WEBHOOK_URL` for OTP delivery

## 3) Firebase setup guide

1. Create a Firebase project.
2. Enable **Authentication -> Email/Password**.
3. Enable **Firestore Database** (production mode preferred).
4. In **Project settings -> General**, copy web config to `NEXT_PUBLIC_FIREBASE_*`.
5. In **Project settings -> Service accounts**, generate a private key and map values to:
   - `FIREBASE_PROJECT_ID`
   - `FIREBASE_CLIENT_EMAIL`
   - `FIREBASE_PRIVATE_KEY` (replace newlines with `\n` inside quotes).

This repo ships **`firestore.rules`** in the project root. Until you **publish** those rules in Firebase, the app will show **permission denied** and **messages will not send**.

**Option A — Firebase Console**

1. **Firestore Database → Rules**
2. Paste the contents of `firestore.rules`
3. **Publish**

**Option B — Firebase CLI**

```bash
npm install -g firebase-tools
firebase login
firebase use --add
firebase deploy --only firestore:rules
```

Rule policy (same as `firestore.rules`):

```txt
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

## 4) Run locally

```bash
npm run dev
```

Open `http://localhost:3000`.

## 5) Build check

```bash
npm run lint
npm run build
```

## Project structure

- `app/` routes and API handlers
- `components/` UI + chat components
- `lib/` firebase, security, chat helpers
- `hooks/` reusable hooks (`use-auth`)
- `firestore.rules` + `firebase.json` — publish rules for chat storage

## Notes

- OTPs are stored in memory with strict expiry and never persisted.
- OTP verification is enforced before accessing the chat APIs.
- For production scale, replace in-memory OTP/rate-limit stores with Redis.
