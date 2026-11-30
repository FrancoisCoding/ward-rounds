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

1. Copy the variable names from [.env.example](.env.example) into `.env`.
   Set `SUPABASE_PROJECT_URL` and `SUPABASE_PUBLISHABLE_KEY` for the application.
2. Apply the [migrations](supabase/migrations) using your Supabase migration workflow.
   For a fresh pilot database, set `SUPABASE_DIRECT_CONNECT_STRING` and run `npm run db:migrate`.
   On a database that already has manually applied migrations, continue through the same migration
   workflow so an applied migration is not run twice.
3. Enable email and password sign-in in Supabase Auth and disable public sign-ups. Create
   or invite pilot users through Supabase so they can sign in with a provisioned account.
4. Open **Study library**, create a set for an exam, and add files or paste notes.

Each file can be up to 6 MB. Use selected pages or chapters for larger documents. Source
sections retain slide, page, or image labels for later quiz generation. Image-only sections
show a pending visual reading status. The database password is for administrative access.

## Generate quizzes

Set `GEMINI_API_KEY` and start the worker with `npm run worker` in a separate process. Keep the
worker running when the web app is deployed. It polls the saved queue, so students can leave
the study library while Gemini is working. Set `GEMINI_MODEL` to override the default Flash model.
On hosts without access to the direct database address, set `QUIZ_WORKER_DATABASE_URL` to the
project's **session** pooler connection string. This value can also be used by `db:migrate`.
Remote database connections use verified TLS. If needed, set `SUPABASE_DATABASE_CA` to the
project's server CA PEM with escaped newlines. Keep database connection strings server-side.

Select the sources and a difficulty in **Study library**, then choose **Generate quiz**.
A generation can read up to 24 selected sources and 12 MB of combined document and image files.
The quiz review includes questions, citations, instructor wording, objective coverage, and gaps.
A file-backed job that waits longer than 24 hours needs a new generation request so the worker
receives fresh access to the original files.
A single worker iteration is available with `npm run worker -- --once`.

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
