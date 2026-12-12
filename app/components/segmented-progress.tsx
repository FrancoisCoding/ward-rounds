import { cn } from '@/lib/utils';

/** Show discrete progress as blocks, announced as a single progress value. */
export function SegmentedProgress({
  value,
  max,
  label,
  current,
  className,
}: {
  value: number;
  max: number;
  label: string;
  current?: number;
  className?: string;
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn('pips', max > 20 && 'gap-0.5!', className)}
    >
      {Array.from({ length: max }, (_, index) => (
        <span
          key={index}
          data-state={index < value ? 'done' : index === current ? 'current' : undefined}
        />
      ))}
    </div>
  );
}
