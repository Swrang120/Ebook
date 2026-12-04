# Ebook Library — Mobile Reading App

A mobile-first, app-style digital book library with a page-turn sample reader.

## Current phase
- Mobile-first app shell with Home, Explore, My Books and Account navigation.
- Responsive bottom navigation on phones.
- Book catalogue, categories, search, sorting and book detail cards.
- Interactive page-turn sample reader.
- PWA manifest and service worker foundation for installable app-like use.
- Capacitor configuration and Android security implementation notes.

## Preview limitations
Google sign-in, real checkout, purchase ownership, private full-book delivery, bookmarks synced to an account, and Android screenshot protection are not active. The current catalogue is sample data. No payment is taken in this preview.

## Run
Open `index.html` in a browser for a local preview. For PWA installation and service-worker support, serve the repository over HTTPS (for example GitHub Pages).

## Add sample catalogue entries
Add entries to `window.EBOOK_BOOKS` in `js/books.js`. Do not put paid full-book content in this public file.

## Production roadmap
1. Create a native Android shell and apply `FLAG_SECURE` to its reader Activity; test on real Android devices.
2. Connect Supabase Auth with Google sign-in and user profiles.
3. Keep full book content in private storage and enforce ownership with database RLS and trusted server-side authorization.
4. Add payment verification and unlock books only after verified payment.
5. Persist bookmarks and reading progress; add account-specific visible watermarking.

See `ANDROID_SECURITY.md` for the native screenshot-protection approach and production security requirements.
