'use client';

import { Heart } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { StudyNumber } from '@/app/components/study-number';
import { Button } from '@/app/components/ui/button';
import { json, send } from '@/app/study/requests';
import { quizLikesSchema, type TQuizLikes } from '@/lib/quiz-likes';

/** Show the current count and save the signed-in player's chosen like state. */
export function QuizLikes({ quizId }: { quizId: string }) {
  const [likes, setLikes] = useState<TQuizLikes | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const endpoint = `/api/public-quizzes/${quizId}/likes`;
  useEffect(() => {
    let active = true;
    send(endpoint, quizLikesSchema).then(result => {
      if (active) setLikes(result);
    }).catch(failure => {
      if (active) setError(failure instanceof Error ? failure.message : 'Could not load likes.');
    });
    return () => { active = false; };
  }, [endpoint]);

  async function handleLike() {
    if (!likes?.canLike || isSaving) return;
    setSaving(true);
    setError('');
    try {
      setLikes(await send(endpoint, quizLikesSchema,
        json('POST', { shouldLike: !likes.hasLiked })));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save your like.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRetry() {
    setSaving(true);
    setError('');
    try {
      setLikes(await send(endpoint, quizLikesSchema));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not load likes.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-4">
      {likes ? (
        <div className="flex flex-wrap items-center gap-3">
          {likes.canLike ? (
            <Button type="button" variant={likes.hasLiked ? 'secondary' : 'outline'}
              className="min-h-11" aria-pressed={likes.hasLiked}
              disabled={isSaving} onClick={() => void handleLike()}>
              <Heart aria-hidden="true" className={likes.hasLiked ? 'fill-current' : ''} />
              {isSaving ? 'Saving…' : likes.hasLiked ? 'Liked' : 'Like quiz'}
            </Button>
          ) : (
            <Button asChild variant="outline" className="min-h-11">
              <Link href="/study">Sign in to like</Link>
            </Button>
          )}
          <span role="status" aria-label="Quiz likes" className="text-sm text-ward-muted">
            <StudyNumber value={likes.count} /> {likes.count === 1 ? 'like' : 'likes'}
          </span>
        </div>
      ) : !error && <p role="status" className="m-0 text-sm text-ward-muted">Loading likes…</p>}
      {error && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p role="alert" className="m-0 text-sm text-destructive">{error}</p>
          <Button type="button" variant="ghost" className="min-h-11" disabled={isSaving}
            onClick={() => void handleRetry()}>Retry likes</Button>
        </div>
      )}
    </div>
  );
}
