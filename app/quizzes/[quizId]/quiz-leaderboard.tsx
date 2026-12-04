'use client';

import { ContentLoading } from '@/app/components/content-loading';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { json, send } from '@/app/study/requests';
import { leaderboardInputSchema, leaderboardSchema, type TLeaderboard } from '@/lib/quiz-leaderboard';

interface ILeaderboardProps {
  quizId: string;
  completedRun?: { id: string; timed: boolean };
}

/** Read high scores and let signed-in players share or withdraw their completed run. */
export function QuizLeaderboard({ quizId, completedRun }: ILeaderboardProps) {
  const [isTimed, setTimed] = useState(completedRun?.timed ?? true);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<TLeaderboard | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [hasConsent, setConsent] = useState(false);
  const [isLoading, setLoading] = useState(true);
  const [isSaving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const endpoint = `/api/public-quizzes/${quizId}/leaderboard`;

  useEffect(() => {
    let active = true;
    setLoading(true);
    send(endpoint + `?mode=${isTimed ? 'timed' : 'untimed'}&page=${page}`, leaderboardSchema)
      .then(result => {
        if (active) { setData(result); setError(''); setLoading(false); }
      }).catch(failure => {
        if (active) {
          setError(failure instanceof Error ? failure.message : 'Could not load high scores.');
          setLoading(false);
        }
      });
    return () => { active = false; };
  }, [endpoint, isTimed, page, refresh]);

  async function save(withdraw = false) {
    if (isSaving) return;
    const action = leaderboardInputSchema.safeParse(withdraw
      ? { action: 'withdraw', timed: isTimed }
      : { action: 'share', runId: completedRun?.id, displayName });
    if (!action.success) {
      setError('Enter a display name without an email address or link.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await send(endpoint, z.object({ saved: z.literal(true) }), json('POST', action.data));
      setConsent(false);
      setPage(1);
      setRefresh(value => value + 1);
      toast.success(withdraw ? 'Shared score withdrawn.' : 'Score shared.',
        { position: 'top-center', closeButton: true });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not update your shared score.');
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (hasConsent) void save();
  }
  const isBusy = isLoading || isSaving;
  const canShareRun = completedRun && completedRun.timed === isTimed;

  return (
    <section aria-label="Quiz leaderboard" className="mt-5 rounded-lg border border-ward-line bg-card p-4">
      <h2 className="text-2xl">High scores</h2>
      <div role="group" aria-label="Leaderboard mode" className="mb-3 flex flex-wrap gap-2">
        {[true, false].map(timed => <Button key={String(timed)} type="button"
          variant={isTimed === timed ? 'secondary' : 'outline'} className="min-h-11"
          aria-pressed={isTimed === timed} disabled={isSaving} onClick={() => {
            setTimed(timed); setPage(1); setData(null); setConsent(false);
          }}>{timed ? 'Timed' : 'Untimed'}</Button>)}
      </div>
      {isLoading && <ContentLoading label="Loading high scores" layout="list" isCompact />}
      {error && <div className="mb-3">
        <p role="alert" className="text-sm text-destructive">{error}</p>
        <Button type="button" variant="outline" className="min-h-11" disabled={isBusy}
          onClick={() => setRefresh(value => value + 1)}>Reload high scores</Button>
      </div>}
      {data && error !== 'This quiz is no longer public.' && (
        <>
          {data.entries.length ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">{isTimed ? 'Timed' : 'Untimed'} high scores</caption>
                <thead><tr className="border-b border-ward-line text-left">
                  <th scope="col" className="px-2 py-3">Rank</th>
                  <th scope="col" className="px-2 py-3">Player</th>
                  <th scope="col" className="px-2 py-3 text-right">Points</th>
                </tr></thead>
                <tbody>{data.entries.map((entry, index) => (
                  <tr key={index} className="border-b border-ward-line">
                    <td className="px-2 py-3 tabular-nums">{entry.rank}</td>
                    <td className="max-w-48 wrap-anywhere px-2 py-3">{entry.displayName}</td>
                    <td className="px-2 py-3 text-right tabular-nums">
                      {new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(entry.points)}
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : !isLoading && <p className="text-sm text-ward-muted">No shared scores on this board yet.</p>}
          <nav aria-label="Leaderboard pages" className="mt-3 flex gap-2">
            {page > 1 && <Button type="button" variant="outline" className="min-h-11"
              disabled={isBusy} onClick={() => setPage(value => value - 1)}>Previous scores</Button>}
            {data.hasMore && <Button type="button" variant="outline" className="min-h-11"
              disabled={isBusy} onClick={() => setPage(value => value + 1)}>More scores</Button>}
          </nav>
          {data.sharedName && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <p className="m-0 text-sm">Your best shared score appears as {data.sharedName}.</p>
              <Button type="button" variant="outline" className="min-h-11" disabled={isBusy}
                onClick={() => void save(true)}>Withdraw shared score</Button>
            </div>
          )}
          {data.isSignedIn && canShareRun && (
            <form aria-label="Share completed score" className="mt-4 grid gap-3"
              onSubmit={handleSubmit}>
              <label className="grid max-w-sm gap-1 text-sm font-semibold">
                Public player name
                <Input maxLength={60} required value={displayName} className="min-h-11"
                  disabled={isBusy} onChange={event => setDisplayName(event.target.value)} />
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" className="size-5 shrink-0 accent-primary"
                  checked={hasConsent} disabled={isBusy}
                  onChange={event => setConsent(event.target.checked)} />
                Show my score and this name on the public leaderboard.
              </label>
              <Button className="min-h-11 justify-self-start"
                disabled={isBusy || !hasConsent || !displayName.trim()}>Share score</Button>
            </form>
          )}
          {!data.isSignedIn && (
            <p className="mb-0 mt-3 text-sm text-ward-muted">
              <Link href="/study" className="toplink">Sign in</Link> to share a completed score.
            </p>
          )}
        </>
      )}
    </section>
  );
}
