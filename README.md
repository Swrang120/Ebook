# Ebook Library

A responsive premium multi-book storefront prototype with an interactive page-flip sample reader.

## Current prototype
- Premium dark navy, violet and cyan visual identity
- Responsive homepage and category browsing
- Search, category filters and sorting
- Sample book detail modal with learning outcomes
- Interactive page-flip reader using StPageFlip
- Sample book catalogue in `js/books.js`
- Checkout, authentication and personal library are intentionally inactive placeholders

## Run
Open `index.html` in a browser, or enable GitHub Pages from the repository settings and deploy from the `main` branch / root.

## Add a book
Add an entry to `window.EBOOK_BOOKS` in `js/books.js`. Each book has an id, title, category, price, author, page count, description, learning outcomes, cover colors and chapter text. The reader currently generates a sample from the chapter data.

## Planned production phases
1. Add a secure admin content workflow and real page/chapter editor.
2. Add Supabase Auth and profiles.
3. Add private book-content storage, purchases and row-level security.
4. Add payment verification and unlock books only after verified payment.
5. Persist reading progress and bookmarks.

**Security note:** This is a front-end preview only. Do not publish paid full-book content in the public JavaScript catalogue. In production, keep full content in private storage and authorize every read through a trusted backend / Supabase RLS policies.