'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { json, send } from '@/app/study/requests';
import { attemptViewSchema, type IAttemptView } from '@/lib/ward-contract';

/** Requests still in flight per attempt, so a quick return cannot overtake the pause. */
const pending = new Map<string, Promise<IAttemptView>>();

function isTimerLive(view: IAttemptView | undefined) {
  return Boolean(view && !view.completedAt && view.usesSpeedPoints && view.questionElapsedMs !== null
    && !view.feedback && !view.submittedAnswer && view.question.format !== 'short_response');
}

/**
 * Stop the saved ward clock while the player is away and restart it when they return.
 * A pause the player chose stays paused. The marker records only pauses made here.
 */
export function useWardAutoPause(endpoint: string, queryKey: QueryKey, view: IAttemptView | undefined) {
  const client = useQueryClient();
  const latest = useRef({ endpoint, queryKey });
  const liveQuestionId = isTimerLive(view) ? view?.question.id : undefined;
  const attemptId = view?.id;

  useEffect(() => {
    latest.current = { endpoint, queryKey };
  });

  useEffect(() => {
    if (!liveQuestionId || !attemptId) return;
    const questionId = liveQuestionId;
    const marker = 'ward-auto-pause:' + attemptId;
    let isAway = false;

    function request(action: 'pause' | 'resume') {
      const run = () => send(latest.current.endpoint, attemptViewSchema,
        { ...json('PATCH', { action, questionId }), keepalive: true });
      const previous = pending.get(marker);
      // Send at once when idle: a closing page may not live long enough to wait.
      const next = (previous ? previous.then(run, run) : run());
      pending.set(marker, next);
      const clear = () => { if (pending.get(marker) === next) pending.delete(marker); };
      void next.then(clear, clear);
      return next;
    }

    function current() {
      return client.getQueryData<IAttemptView>(latest.current.queryKey);
    }

    function leave() {
      const saved = current();
      if (isAway || !isTimerLive(saved) || saved?.question.id !== questionId) return;
      if (saved.isPaused && localStorage.getItem(marker) !== questionId) return;
      isAway = true;
      localStorage.setItem(marker, questionId);
      // A failed pause leaves the clock running; the next visit shows the server's time.
      void request('pause').catch(() => {});
    }

    function enter() {
      isAway = false;
      if (document.visibilityState === 'hidden' || localStorage.getItem(marker) !== questionId) return;
      void request('resume').then((saved) => {
        if (isAway) return;
        localStorage.removeItem(marker);
        client.setQueryData(latest.current.queryKey, saved);
      }, () => client.invalidateQueries({ queryKey: latest.current.queryKey }));
    }

    function handleVisibility() {
      if (document.visibilityState === 'hidden') leave();
      else enter();
    }

    if (document.visibilityState === 'hidden') leave();
    else enter();
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', enter);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', enter);
      // After an answer the cached view is no longer live, so only real exits pause.
      leave();
    };
  }, [attemptId, client, liveQuestionId]);
}
