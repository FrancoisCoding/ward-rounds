# Ward Rounds

Ward Rounds is a nursing exam practice game set in a fictional hospital. Play the sample ward
or sign in to the private pilot to organize exam materials in your study library.

## Run locally

```bash
npm ci
npm run dev
```

Open [Ward Rounds](http://localhost:3000) and choose **Play sample ward**.

## Set up the private pilot

1. Copy the variable names from [.env.example](.env.example) into an ignored environment file.
   Set `SUPABASE_PROJECT_URL` and `SUPABASE_PUBLISHABLE_KEY` for the application.
2. Apply the [study-set migration](supabase/migrations/202611290001_study_sets.sql) using your
   Supabase migration workflow. It creates owner-scoped tables and a private storage bucket.
3. Enable email and password sign-in in Supabase Auth and disable public sign-ups. Create
   or invite pilot users through Supabase so they can sign in with a provisioned account.
4. Open **Study library**, create a set for an exam, and add files or paste notes.

Each file can be up to 6 MB. Use selected pages or chapters for larger documents. Source
sections retain slide, page, or image labels for later quiz generation. Image-only sections
show a pending visual reading status. The database password is for administrative access.

## Verify

```bash
npm run typecheck
npm run build
npx playwright install chromium
npm test
npm run test:db
```

The Playwright suite exercises the sample on desktop, tablet, and phone viewports. It also checks
keyboard focus and uses axe to scan the quiz and sign-in screens. The database test runs the
migration in isolated PostgreSQL and verifies owner access. See [the pilot specification](SPEC.md)
for the full scope and build order.
