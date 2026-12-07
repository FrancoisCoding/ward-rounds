import Link from 'next/link';
import { LoaderCircle, BookOpen, ClipboardList } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader } from '@/app/components/ui/card';
import { Badge } from '@/app/components/ui/badge';
import type { TActivityAction, TActivityRow } from '@/lib/study-activities';

interface IActivityCardsProps {
  items?: Pick<TActivityRow, 'id' | 'kind' | 'title' | 'status' | 'error_message'>[];
  isManaging: boolean;
  confirmDelete: string | null;
  onDeleteTargetChange: (id: string | null) => void;
  onManage: (change: { id: string; action: TActivityAction }) => void;
}

/** Render saved activities with parent-controlled actions and deletion confirmation. */
export function ActivityCards({
  items,
  isManaging,
  confirmDelete,
  onDeleteTargetChange,
  onManage,
}: IActivityCardsProps) {
  return (
    <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
      {items?.map((item) => (
        <li key={item.id} className="min-w-0">
          <Card className="h-full gap-3">
            <CardHeader className="gap-2">
              <div className="flex items-center gap-2 text-primary">
                {item.kind === 'scenario' ? (
                  <ClipboardList aria-hidden="true" />
                ) : (
                  <BookOpen aria-hidden="true" />
                )}
                <Badge variant="secondary">{item.status}</Badge>
              </div>
              <h2 className="m-0 wrap-anywhere text-xl">{item.title}</h2>
            </CardHeader>
            <CardContent className="grid gap-3">
              {['queued', 'processing'].includes(item.status) && (
                <p role="status" className="flex gap-2 text-sm">
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-5 shrink-0 animate-spin motion-reduce:animate-none"
                  />
                  {item.status === 'queued'
                    ? 'Queued for generation'
                    : 'Generating from your sources…'}
                </p>
              )}
              {item.error_message && (
                <p className="text-sm text-destructive">{item.error_message}</p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline">
                  <Link href={'/study/activities/' + item.id}>
                    {item.status === 'completed' ? 'Open activity' : 'View progress'}
                  </Link>
                </Button>
                {['failed', 'cancelled', 'queued', 'processing'].includes(item.status) && (
                  <Button
                    variant="outline"
                    disabled={isManaging}
                    onClick={() =>
                      onManage({
                        id: item.id,
                        action: {
                          action: ['queued', 'processing'].includes(item.status)
                            ? 'cancel'
                            : 'retry',
                        },
                      })
                    }
                  >
                    {['queued', 'processing'].includes(item.status)
                      ? 'Cancel generation'
                      : 'Retry generation'}
                  </Button>
                )}
                <Button variant="ghost" onClick={() => onDeleteTargetChange(item.id)}>
                  Delete activity
                </Button>
              </div>
              {confirmDelete === item.id && (
                <div className="rounded-md border border-border p-3">
                  <p className="text-sm">Delete this activity and its saved study history?</p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="destructive"
                      disabled={isManaging}
                      onClick={() => onManage({ id: item.id, action: { action: 'delete' } })}
                    >
                      Confirm delete
                    </Button>
                    <Button variant="outline" onClick={() => onDeleteTargetChange(null)}>
                      Keep activity
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}
