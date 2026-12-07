import { activityKindHeader, activityStatusHeader } from '@/lib/study-activities';
import { z } from 'zod';
import { activityActionSchema } from '@/lib/study-activities';
import { activityTransaction, readActivity, ActivityError } from '@/lib/server/activity-store';
import { activityDetail } from '@/lib/server/activity-detail';
import { withActivityAccount, dispatchActivity } from '@/lib/server/activity-http';
import { changeScenario } from '@/lib/server/scenario-play';
import { changeVocabularyReview } from '@/lib/server/vocabulary-review';
import {
  editVocabulary,
  exportVocabulary,
  previewVocabulary,
} from '@/lib/server/vocabulary-content';
import { isSameOrigin, readJson, fail, reply } from '@/lib/server/http';

export const maxDuration = 300;
interface IContext {
  params: Promise<{ activityId: string }>;
}

/** Load private study summaries or export an explicitly requested deck. */
export async function GET(request: Request, context: IContext) {
  const { activityId } = await context.params;
  if (!z.uuid().safeParse(activityId).success) return fail('Activity not found.', 404);
  const params = new URL(request.url).searchParams;
  if (params.has('preview') && !z.uuid().safeParse(params.get('preview')).success) {
    return fail('Card not found.', 404);
  }
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(1000)
    .safeParse(params.get('page') ?? 1);
  if (!page.success || (params.get('q')?.length ?? 0) > 120) return fail('Invalid filters.', 400);
  return withActivityAccount(async (database, owner) =>
    activityTransaction(database, owner, async (connection) => {
      const activity = await readActivity(connection, owner, activityId);
      if (params.has('preview')) {
        return reply(
          await previewVocabulary(connection, owner, activity, params.get('preview') ?? ''),
        );
      }
      if (params.get('export') === 'anki') {
        const archive = exportVocabulary(activity);
        return new Response(new Uint8Array(archive), {
          headers: {
            'Content-Type': 'application/zip',
            'Content-Disposition': 'attachment; filename="vocabulary-anki.zip"',
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }
      if (activity.status === 'queued' || activity.status === 'processing') {
        dispatchActivity(database, owner, activityId);
      }
      return reply(
        await activityDetail(
          connection,
          owner,
          activityId,
          page.data,
          params.get('q') ?? '',
          params.get('manage') === 'notes',
        ),
        200,
        { [activityKindHeader]: activity.kind, [activityStatusHeader]: activity.status },
      );
    }),
  );
}

/** Save one scoped, validated activity command; keys remain private until a case ends. */
export async function POST(request: Request, context: IContext) {
  if (!isSameOrigin(request)) return fail('Invalid request origin.', 403);
  const { activityId } = await context.params;
  const input = activityActionSchema.safeParse(await readJson(request, 65536));
  if (!z.uuid().safeParse(activityId).success) return fail('Activity not found.', 404);
  if (!input.success) return fail('Check your study activity selections.', 400);
  return withActivityAccount(async (database, owner) => {
    const result = await activityTransaction(database, owner, async (connection) => {
      const activity = await readActivity(connection, owner, activityId);
      const action = input.data;
      if (action.action === 'delete') {
        await connection.query('DELETE FROM study_activities WHERE id=$1 AND owner_id=$2', [
          activityId,
          owner,
        ]);
        return { saved: true };
      }
      if (action.action === 'cancel' || action.action === 'retry') {
        if (
          (action.action === 'cancel' && !['queued', 'processing'].includes(activity.status)) ||
          (action.action === 'retry' && !['failed', 'cancelled'].includes(activity.status))
        ) {
          throw new ActivityError('Generation status changed. Reload this activity.');
        }
        await connection.query(
          `UPDATE study_activities SET status=$3,lease_id=NULL,
          lease_expires_at=NULL,available_at=now(),attempts=0,error_message=NULL
          WHERE id=$1 AND owner_id=$2`,
          [activityId, owner, action.action === 'cancel' ? 'cancelled' : 'queued'],
        );
        return { saved: true };
      }
      if (activity.status !== 'completed')
        throw new ActivityError('Wait for generation to finish.');
      if (action.action === 'metadata') {
        if (action.revision !== activity.revision)
          throw new ActivityError('Activity changed. Reload before saving.');
        await connection.query(
          `UPDATE study_activities SET title=$3,description=$4,
          revision=revision+1 WHERE id=$1 AND owner_id=$2`,
          [activityId, owner, action.title, action.description],
        );
        return { saved: true };
      }
      if (action.action === 'note' || action.action === 'delete_note') {
        return editVocabulary(connection, owner, activity, action);
      }
      if (activity.kind === 'scenario') return changeScenario(connection, owner, activity, action);
      return changeVocabularyReview(connection, owner, activity, action);
    });
    if (input.data.action === 'retry') dispatchActivity(database, owner, activityId);
    return reply(result);
  });
}
