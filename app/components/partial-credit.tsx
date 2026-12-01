import type { IAttemptView } from '@/lib/ward-contract';

export function PartialCredit({ items }: { items?: IAttemptView['partialCredit'] }) {
  if (!items?.length) return null;
  return (
    <section aria-labelledby="partial-credit-heading" className="mb-4">
      <h3 id="partial-credit-heading">Partial credit</h3>
      <ul className="list-disc space-y-1 pl-5">
        {items.map(item => <li key={item.id}>{item.prompt} <strong>{item.score}%</strong></li>)}
      </ul>
    </section>
  );
}
