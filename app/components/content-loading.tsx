import { cn } from '@/lib/utils';
import { Skeleton } from './ui/skeleton';

type TLoadingLayout = 'list' | 'detail' | 'cards' | 'review';
interface IContentLoadingProps {
  label: string;
  layout?: TLoadingLayout;
  isCompact?: boolean;
  className?: string;
}

/** Reserve readable content space without presenting placeholder values as real study data. */
export function ContentLoading({
  label,
  layout = 'detail',
  isCompact = false,
  className,
}: IContentLoadingProps) {
  return (
    <section
      role="status"
      aria-label={label}
      className={cn(
        'grid content-start gap-4',
        isCompact ? 'min-h-28' : 'min-h-[65svh]',
        className,
      )}
    >
      <p className="m-0 text-sm font-medium text-muted-foreground">{label}…</p>
      <div aria-hidden="true" className="grid min-w-0 gap-4">
        {!isCompact && <Skeleton className="h-9 w-2/3 max-w-sm" />}
        {layout === 'review' ? (
          <Skeleton className="h-80 w-full rounded-xl" />
        ) : layout === 'cards' ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <Skeleton key={item} className="h-48 w-full rounded-lg" />
            ))}
          </div>
        ) : (
          <div className="grid gap-3">
            {[1, 2, 3].map((item) => (
              <Skeleton
                key={item}
                className={layout === 'list' || isCompact ? 'h-16 w-full' : 'h-28 w-full'}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/** Provide the route-level main landmark while retaining shared navigation when available. */
export function PageLoading(props: Omit<IContentLoadingProps, 'isCompact'>) {
  return (
    <main id="main" className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <ContentLoading {...props} />
    </main>
  );
}
