import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { sampleQuestions } from '../../../app/sample/questions';
import { leaderboardInputSchema } from '../../../lib/quiz-leaderboard';
import { presentWardQuestion, type IAttemptView } from '../../../lib/ward-contract';

test('shares a completed score by consent and switches paginated boards', async ({ page, request }) => {
  await page.request.post('/api/session', { data: {
    email: 'scores-' + randomUUID() + '@example.test', password: 'test-password',
  } });
  const id = randomUUID();
  const runId = randomUUID();
  const provider = 'http://127.0.0.1:3139/test/publication';
  const endpoint = '/api/public-quizzes/' + id + '/leaderboard';
  await request.put(provider, { data: { quizId: id, publication: {
    status: { id: 1, privateRevision: 0, displayName: 'Student club' },
    listing: { title: 'Leaderboard quiz', description: '', topic: '', tags: [],
      difficulty: 'easy', questionCount: 1, displayName: 'Student club' },
  } } });
  const completed: IAttemptView = {
    id: runId, quizId: id, wardIndex: 0, isPreviousLayout: false, title: 'Leaderboard quiz',
    cursor: 0, questionCount: 1, scoredQuestionCount: 1,
    questionStartedAt: null, questionElapsedMs: null, completedAt: new Date().toISOString(),
    score: 100, accuracyPoints: 100, speedPoints: 100, totalPoints: 200, usesSpeedPoints: true,
    question: presentWardQuestion(sampleQuestions[0], undefined, choices => choices), feedback: null,
  };
  await page.route('**/api/public-quizzes/' + id + '/play', route =>
    route.fulfill({ json: { attempt: completed } }));
  let sharedName: string | null = null;
  await page.route('**' + endpoint + '*', async route => {
    if (route.request().method() === 'POST') {
      const input = leaderboardInputSchema.parse(route.request().postDataJSON());
      if (input.action === 'share') {
        expect(input.runId).toBe(runId);
        sharedName = input.displayName;
      } else sharedName = null;
      return route.fulfill({ json: { saved: true } });
    }
    const params = new URL(route.request().url()).searchParams;
    const entries = params.get('mode') === 'untimed' ? [] : [
      ...(sharedName ? [{ rank: 1, displayName: sharedName, points: 200 }] : []),
      ...Array.from({ length: 21 }, (_, index) => ({
        rank: index + 2, displayName: 'Player ' + (index + 1), points: 150 - index,
      })),
    ];
    const start = (Number(params.get('page') ?? 1) - 1) * 20;
    await route.fulfill({ json: { entries: entries.slice(start, start + 20),
      hasMore: start + 20 < entries.length, sharedName, isSignedIn: true } });
  });
  try {
    expect((await request.post(endpoint, { data: {} })).status()).toBe(401);
    const forged = await page.request.post(endpoint, { data: {
      action: 'share', runId, displayName: 'Player', points: 999999,
    } });
    expect(forged.status()).toBe(400);
    await page.goto('/quizzes/' + id);
    const board = page.getByRole('region', { name: 'Quiz leaderboard' });
    await expect(board.getByRole('cell', { name: 'Player 1', exact: true })).toBeVisible();
    const form = board.getByRole('form', { name: 'Share completed score' });
    const share = form.getByRole('button', { name: 'Share score' });
    await form.getByRole('textbox', { name: 'Public player name' }).fill('Study champion');
    await expect(share).toBeDisabled();
    await form.getByRole('checkbox').check();
    await share.click();
    await expect(board.getByRole('cell', { name: 'Study champion', exact: true })).toBeVisible();
    await expect(board.getByRole('cell', { name: '200', exact: true })).toBeVisible();
    await board.getByRole('button', { name: 'More scores' }).click();
    await expect(board.getByRole('cell', { name: 'Player 21', exact: true })).toBeVisible();
    await board.getByRole('button', { name: 'Previous scores' }).click();
    await board.getByRole('button', { name: 'Untimed', exact: true }).click();
    await expect(board.getByText('No shared scores on this board yet.')).toBeVisible();
    await expect(form).toHaveCount(0);
    await board.getByRole('button', { name: 'Timed', exact: true }).click();
    await board.getByRole('button', { name: 'Withdraw shared score' }).click();
    await expect(board.getByRole('cell', { name: 'Study champion', exact: true })).toHaveCount(0);
    const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(accessibility.violations).toEqual([]);
  } finally {
    await request.put(provider, { data: { quizId: id, publication: null } });
  }
});
