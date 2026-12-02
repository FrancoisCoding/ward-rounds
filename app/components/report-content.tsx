'use client';

import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import { Textarea } from '@/app/components/ui/textarea';
import { Select, SelectContent, SelectIcon, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { json, send } from '@/app/study/requests';
import { quizReportInputSchema, reportCategories, reportLabels } from '@/lib/quiz-reports';

/** Collect a private report while preserving its draft and retry identity on failure. */
export function ReportContent({ quizId, commentId = null }: {
  quizId: string;
  commentId?: string | null;
}) {
  const [isOpen, setOpen] = useState(false);
  const [category, setCategory] = useState<string | null>(null);
  const [detail, setDetail] = useState('');
  const [id, setId] = useState('');
  const [isSaving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const shouldRestoreFocus = useRef(false);
  const formId = useId();
  const detailId = useId();
  const label = commentId ? 'Report comment' : 'Report quiz';

  useEffect(() => {
    if (!isOpen && !isSaving && shouldRestoreFocus.current) {
      shouldRestoreFocus.current = false;
      trigger.current?.focus();
    }
  }, [isOpen, isSaving]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    const reportId = id || crypto.randomUUID();
    setId(reportId);
    const input = quizReportInputSchema.safeParse({ id: reportId, category, detail, commentId });
    if (!input.success) {
      setError('Choose a reason and describe the issue.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await send('/api/public-quizzes/' + quizId + '/reports', z.object({ saved: z.literal(true) }),
        json('POST', input.data));
      toast.success('Report submitted for review.', { position: 'top-center', closeButton: true });
      shouldRestoreFocus.current = true;
      setOpen(false); setDetail(''); setCategory(null); setId('');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not submit your report.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-2">
      <Button ref={trigger} type="button" variant="ghost" size="sm" className="min-h-11 text-ward-muted"
        aria-expanded={isOpen} aria-controls={isOpen ? formId : undefined}
        onClick={() => setOpen(value => !value)} disabled={isSaving}>{label}</Button>
      {isOpen && (
        <form id={formId} aria-label={label} onSubmit={handleSubmit}
          className="mt-2 grid gap-3 rounded-lg border border-ward-line bg-card p-3">
          <p className="m-0 text-sm text-ward-muted">Reports are reviewed privately by moderators.</p>
          <Select<string> value={category} onValueChange={setCategory} modal={false} disabled={isSaving}
            items={reportCategories.map(value => ({ value, label: reportLabels[value] }))}>
            <SelectTrigger type="button" aria-label="Report reason"
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md
                border border-input bg-card px-3 py-2 text-left text-sm">
              <SelectValue placeholder="Choose a reason" />
              <SelectIcon><ChevronDown aria-hidden="true" className="size-4" /></SelectIcon>
            </SelectTrigger>
            <SelectContent label="Report reason">
              {reportCategories.map(value => (
                <SelectItem key={value} value={value}>{reportLabels[value]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="grid gap-1">
            <label htmlFor={detailId} className="text-sm font-semibold">Describe the issue</label>
            <Textarea id={detailId} required maxLength={2000} rows={3} value={detail}
              readOnly={isSaving} onChange={event => setDetail(event.target.value)} />
          </div>
          {error && <p role="alert" className="m-0 text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button className="min-h-11" disabled={isSaving || !category || !detail.trim()}>
              {isSaving ? 'Submitting…' : 'Submit report'}
            </Button>
            <Button type="button" variant="outline" className="min-h-11" disabled={isSaving}
              onClick={() => { shouldRestoreFocus.current = true; setOpen(false); }}>Cancel report</Button>
          </div>
        </form>
      )}
    </div>
  );
}
