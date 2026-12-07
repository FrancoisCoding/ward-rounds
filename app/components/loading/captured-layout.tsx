import type { TBoneLayouts } from '@/lib/skeleton-bones';
import { ContentLoading } from '@/app/components/content-loading';

function BoneFrames({ layouts }: { layouts: TBoneLayouts }) {
  return Object.entries(layouts).map(([width, layout]) => (
    <svg
      key={width}
      data-slot="skeleton"
      data-captured-width={width}
      className={'captured-bones bones-at-' + width}
      width="100%"
      height={layout.height}
      style={{ width: '100%', height: layout.height }}
      viewBox={'0 0 ' + layout.width + ' ' + layout.height}
      preserveAspectRatio="none"
      focusable="false"
    >
      {layout.bones.map(([x, y, w, h, radius, isContainer], index) => (
        <rect
          key={index}
          x={(x * layout.width) / 100}
          y={y}
          width={(w * layout.width) / 100}
          height={h}
          rx={radius === '50%' ? h / 2 : radius}
          className={isContainer ? 'captured-bone-container' : 'captured-bone'}
        />
      ))}
    </svg>
  ));
}

/** Render captured page geometry immediately without client measurement or focusable controls. */
export function CapturedLoading({
  label,
  name,
  expanded,
  collapsed,
  isCompact = false,
}: {
  label: string;
  name: string;
  expanded: TBoneLayouts | null;
  collapsed: TBoneLayouts | null;
  isCompact?: boolean;
}) {
  if (!expanded || !collapsed) {
    return (
      <ContentLoading
        label={label}
        isCompact={isCompact}
        className="[&_[data-slot=skeleton]]:animate-none"
      />
    );
  }
  return (
    <section
      role="status"
      aria-label={label}
      data-captured-layout={name}
      className={isCompact ? 'min-h-28' : 'min-h-[65svh]'}
    >
      <p className="sr-only">{label}…</p>
      <div aria-hidden="true" inert>
        <div className="captured-expanded">
          <BoneFrames layouts={expanded} />
        </div>
        <div className="captured-collapsed">
          <BoneFrames layouts={collapsed} />
        </div>
      </div>
    </section>
  );
}
