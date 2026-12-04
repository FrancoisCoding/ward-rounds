'use client';

import { ContentLoading } from '@/app/components/content-loading';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { Textarea } from '@/app/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from '@/app/components/ui/native-select';
import { json, send } from '@/app/study/requests';
import { moderationQueueSchema, moderationReportSchema, reportLabels,
  type TModerationQueue, type TModerationReport } from '@/lib/quiz-reports';

const endpoint = '/api/moderation/reports';

function ReportReview({ reportId, onClose, onResolved }: {
  reportId: string; onClose: () => void; onResolved: () => void;
}) {
  const [report, setReport] = useState<TModerationReport | null>(null);
  const [action, setAction] = useState('dismiss');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setSaving] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let active = true;
    send(endpoint + '?report=' + reportId, moderationReportSchema).then(result => {
      if (active) {
        setReport(result);
        setAction(result.status === 'resolved' ? 'release_hold' : 'dismiss');
        requestAnimationFrame(() => heading.current?.focus());
      }
    }).catch(failure => {
      if (active) setError(failure instanceof Error ? failure.message : 'Could not load report.');
    });
    return () => { active = false; };
  }, [reportId]);

  async function handleResolve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || !note.trim()) return;
    setSaving(true); setError('');
    try {
      await send(endpoint, z.object({ saved: z.literal(true) }),
        json('POST', { reportId, action, note }));
      toast.success('Moderation action saved.', { position: 'top-center', closeButton: true });
      onResolved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not resolve this report.');
      setSaving(false);
    }
  }

  return (
    <article className="my-4 rounded-lg border border-input bg-card p-4">
      <h2 ref={heading} tabIndex={-1} className="text-2xl">Review report</h2>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {!report && !error && <ContentLoading label="Loading report" layout="list" isCompact />}
      {report && <>
        <h3 className="wrap-anywhere">{report.title}</h3>
        <p><strong>{reportLabels[report.category]}</strong></p>
        <p className="wrap-anywhere whitespace-pre-wrap">{report.detail}</p>
        {report.commentBody && <blockquote className="mx-0 wrap-anywhere border-l-4 border-border pl-3">
          {report.commentBody}
        </blockquote>}
        {report.evidence ? (
          <details className="mb-4 rounded-md border border-ward-line p-3">
            <summary className="min-h-11 cursor-pointer font-semibold">Reported quiz content</summary>
            <p className="wrap-anywhere whitespace-pre-wrap">{report.evidence.description}</p>
            <ol className="space-y-3 pl-5">
              {report.evidence.questions.map((question, index) => (
                <li key={index} className="wrap-anywhere">
                  <details>
                    <summary className="min-h-11 cursor-pointer">{question.prompt}</summary>
                    {question.medicationName && (
                      <p><strong>Medication:</strong> {question.medicationName}</p>
                    )}
                    {[question.caseChart, question.bowTie].map((chart, index) => chart && (
                      <div key={index}>
                        {chart.title && <p><strong>{chart.title}</strong></p>}
                        <p>{chart.assessment}</p><p>{chart.notes}</p>
                        {chart.update && <p>{chart.update}</p>}
                      </div>
                    ))}
                    {question.groups.map((group, index) => (
                      <div key={index}><strong>{group.label}</strong>
                        <ul>{group.choices.map((choice, index) => (
                          <li key={index}>{choice.text}{choice.isCorrect && ' · Correct'}</li>
                        ))}</ul>
                      </div>
                    ))}
                    {question.rubric.map((criterion, index) => <p key={index}>{criterion}</p>)}
                    <p>{question.rationale}</p><p>{question.tip}</p>
                  </details>
                </li>
              ))}
            </ol>
          </details>
        ) : <p>The reported quiz content is no longer available.</p>}
        {!!report.events.length && <section aria-label="Moderation history">
          <h3>Audit trail</h3>
          <ul className="space-y-2 pl-5">{report.events.map((event, index) => (
            <li key={index}>
              <strong>{event.action.replaceAll('_', ' ')}</strong>
              <time className="ml-2 text-sm text-ward-muted" dateTime={event.createdAt}>
                {new Date(event.createdAt).toLocaleString()}
              </time>
              <p className="wrap-anywhere whitespace-pre-wrap">{event.note}</p>
            </li>
          ))}</ul>
        </section>}
        {(report.status === 'open' || report.hasHold) && (
          <form aria-label="Resolve report" onSubmit={handleResolve} className="grid gap-3">
            <label className="grid gap-1 text-sm font-semibold">
              Resolution
              <NativeSelect value={action} disabled={isSaving}
                onChange={event => setAction(event.target.value)} className="min-h-11">
                {report.status === 'open' && <>
                  <NativeSelectOption value="dismiss">Dismiss report</NativeSelectOption>
                  {report.targetKind === 'comment' && (
                    <NativeSelectOption value="remove_comment">Remove comment</NativeSelectOption>
                  )}
                  {report.hasQuiz && <NativeSelectOption value="take_down">Take quiz down</NativeSelectOption>}
                </>}
                {report.hasHold && <NativeSelectOption value="release_hold">
                  Release moderation hold
                </NativeSelectOption>}
              </NativeSelect>
            </label>
            <div className="grid gap-1">
              <label htmlFor="moderator-note" className="text-sm font-semibold">Moderation note</label>
              <Textarea id="moderator-note" value={note} required maxLength={1000} rows={3}
                readOnly={isSaving} onChange={event => setNote(event.target.value)} />
            </div>
            <p className="m-0 text-sm text-ward-muted">
              Taking a quiz down removes public access and ends public runs.
              Releasing a hold lets its creator review and publish it again.
            </p>
            <Button className="min-h-11 justify-self-start" disabled={isSaving || !note.trim()}>
              {isSaving ? 'Saving…' : 'Apply moderation action'}
            </Button>
          </form>
        )}
      </>}
      <Button type="button" variant="outline" className="mt-3 min-h-11"
        disabled={isSaving} onClick={onClose}>Close review</Button>
    </article>
  );
}

/** Load the moderator-only queue and review evidence without exposing reporter identities. */
export function ModerationQueue() {
  const [status, setStatus] = useState<'open' | 'resolved'>('open');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<TModerationQueue | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const reviewButton = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    let active = true;
    setLoading(true);
    send(endpoint + `?status=${status}&page=${page}`, moderationQueueSchema).then(result => {
      if (active) { setData(result); setError(''); setLoading(false); }
    }).catch(failure => {
      if (active) {
        setError(failure instanceof Error ? failure.message : 'Could not load reports.');
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [status, page, refresh]);

  function closeReview() {
    setSelected(null);
    requestAnimationFrame(() => reviewButton.current?.focus());
  }

  return (
    <section aria-label="Report queue">
      <div role="group" aria-label="Report status" className="mb-4 flex gap-2">
        {(['open', 'resolved'] as const).map(value => <Button key={value} type="button"
          aria-pressed={status === value} className="min-h-11 capitalize"
          variant={status === value ? 'secondary' : 'outline'} disabled={selected !== null}
          onClick={() => { setStatus(value); setPage(1); setData(null); }}>{value}</Button>)}
      </div>
      {error && <div role="alert"><p>{error}</p>
        <Button type="button" variant="outline" className="min-h-11"
          onClick={() => setRefresh(value => value + 1)}>Reload reports</Button></div>}
      {isLoading && <ContentLoading label="Loading reports" layout="list" />}
      {selected && <ReportReview key={selected} reportId={selected} onClose={closeReview}
        onResolved={() => { closeReview(); setRefresh(value => value + 1); }} />}
      {data && !isLoading && <ul className="grid list-none gap-3 p-0">
        {data.items.map(report => (
          <li key={report.id} className="min-w-0 rounded-lg border border-ward-line bg-card p-4">
            <div className="mb-2 flex flex-wrap gap-2">
              <Badge variant="secondary">{reportLabels[report.category]}</Badge>
              <Badge variant="outline" className="capitalize">{report.target_kind}</Badge>
              {report.has_hold && <Badge variant="outline">Moderation hold</Badge>}
            </div>
            <h2 className="wrap-anywhere text-xl">{report.quiz_title}</h2>
            <p className="text-sm text-ward-muted">
              Reported <time dateTime={report.created_at}>
                {new Date(report.created_at).toLocaleString()}
              </time>
            </p>
            <Button type="button" variant="outline" className="min-h-11"
              disabled={selected !== null} onClick={event => {
                reviewButton.current = event.currentTarget; setSelected(report.id);
              }}>Review report</Button>
          </li>
        ))}
        {!data.items.length && <li>No {status} reports.</li>}
      </ul>}
      <nav aria-label="Report pages" className="flex gap-2">
        {page > 1 && <Button type="button" variant="outline" className="min-h-11"
          disabled={isLoading || selected !== null} onClick={() => setPage(value => value - 1)}>
          Previous reports</Button>}
        {data?.hasMore && <Button type="button" variant="outline" className="min-h-11"
          disabled={isLoading || selected !== null} onClick={() => setPage(value => value + 1)}>
          More reports</Button>}
      </nav>
    </section>
  );
}
