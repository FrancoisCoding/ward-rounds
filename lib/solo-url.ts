export function soloUrl(quizId: string, attemptId?: string) {
  const query = new URLSearchParams({ quizId });
  if (attemptId) query.set('attempt', attemptId);
  return `/solo?${query.toString()}`;
}
