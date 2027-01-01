# EBOOK LEARN

EBOOK LEARN is a mobile-first digital book marketplace and creator platform for readers and independent sellers.

**Live website:** https://ebooklearn.us.cc/

## Current product

- Public digital-book catalogue with search, categories, book details and interactive previews.
- Reader accounts, personal library, bookmarks and reading tools.
- Checkout flows for Razorpay and manual UPI / international payment review.
- Server-side payment verification and book-access entitlements.
- Seller onboarding, creator profiles, shop avatars and public storefronts.
- Seller publishing, submission history, wallet, earning ledger and withdrawal requests.
- Seller audience analytics, followers and book likes.
- Private buyer–seller order conversations and support-ticket workflows.
- Community features and installable PWA shell.

## Repository layout

- `index.html`, `seller-registration.html`: web application entry points.
- `css/`: application and seller dashboard styles.
- `js/`: reader, authentication, marketplace, payment and seller workflows.
- `assets/`: app icons, artwork and static media.
- `supabase/functions/`: deployed Edge Function source entry points.
- `supabase/migrations/`: canonical database migrations matching the connected Supabase project's applied migration history.
- `supabase/migrations-legacy/`: archived copies of older repository migration files. **Do not run these as active migrations.**
- `ANDROID_SECURITY.md`: notes for native Android screenshot protection and security.

## Database migration workflow

The active migration directory was reconciled against the connected Supabase project's `supabase_migrations.schema_migrations` table on 2027-01-01. Each active file is named with its applied database version and contains the SQL statement stored for that version.

Before making database changes:

1. Review the current database and create/confirm a backup.
2. Run `supabase migration list --remote` and confirm local and remote versions match.
3. Create new migrations with `supabase migration new <descriptive_name>`.
4. Test changes against a development database or branch before production.
5. Deploy only reviewed migrations with `supabase db push --remote`.

Never move files from `supabase/migrations-legacy/` back into the active folder without checking whether their SQL has already been applied.

## Edge Functions

The repository contains the Edge Function entry points used by the app, including:

- `email-otp`
- `razorpay-checkout`
- `support-center`
- `support-ticket`

Deploy functions only after reviewing their complete source and required environment secrets. Keep Supabase service-role keys, Razorpay secrets and other credentials out of browser code and Git.

## Local preview

Serve the repository over HTTP or HTTPS rather than opening `index.html` as a local file. For example:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.

A local preview does not replace testing against a separate development Supabase project. Do not point experimental migrations at production.

## Production checks

Before a release, test:

- Sign-up, email OTP verification, login, logout and password reset.
- Buyer checkout, payment verification, duplicate-payment protection and entitlement access.
- Seller application, book submission, approval, publishing and storefront visibility.
- Seller earnings, withdrawal request and admin review.
- Buyer–seller chat authorization and attachment access.
- RLS policies for anonymous, buyer, seller and owner roles.
- Mobile layouts, offline/PWA cache refresh and service-worker updates.
