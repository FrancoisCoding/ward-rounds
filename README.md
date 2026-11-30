# Ward Rounds

Ward Rounds is a nursing exam practice game set in a fictional hospital. The first build includes
the sample ward with multiple-choice, select-all-that-apply, and short-response questions.
Students can review each answer and replay the round with reordered choices.

## Run locally

```bash
npm ci
npm run dev
```

Open [Ward Rounds](http://localhost:3000) and choose **Play sample ward**.

## Verify

```bash
npm run typecheck
npm run build
npx playwright install chromium
npm test
```

The Playwright suite exercises the sample on desktop, tablet, and phone viewports. It also checks
keyboard focus and uses axe to scan the quiz screen. See [the pilot specification](SPEC.md)
for the full scope and build order.
