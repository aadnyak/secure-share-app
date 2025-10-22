# SecureShare — Secure & Share Govt Documents (Demo)

## Overview
SecureShare lets users keep digital copies of important govt documents (PAN, passport, marksheets) and share them with family members using Aadhaar identifiers. Uses Firebase (Auth, Firestore, Storage). Supports OTP registration (real or simulated), upload, delete, share, and logging.

## Files
- `public/index.html` — auth & OTP
- `public/dashboard.html` — main app
- `src/app.mjs` — auth + OTP (Firebase)
- `src/dashboard.mjs` — upload/delete/share/listing logic
- `styles/main.css` — styles
- `rules/firestore.rules`, `rules/storage.rules` — starter security rules

## Quick run (sequencewise)
1. Create Firebase project, enable Authentication (Phone and/or Email), Firestore, and Storage.
2. Replace `firebaseConfig` in `src/app.mjs` and `src/dashboard.mjs` with your project's config.
3. For real phone OTP: enable Phone provider in Firebase and host pages on an allowed domain.
4. Serve `public/` folder:
   - `cd public && python -m http.server 8000`
   - Open `http://localhost:8000`
5. Register via OTP (or simulate OTP), then use Dashboard to upload documents, share with Aadhaar numbers, and observe logs in Firestore.

## Notes
- Client-side encryption is optional (AES-GCM) — if used, you must manage passphrases securely.
- Firestore & Storage rules provided are for development; please harden them before production.

