import { boneArtifactSchema, type TBoneLayouts } from '@/lib/skeleton-bones';
import { ContentLoading } from '@/app/components/content-loading';
import expanded from './bones/study-overview-expanded.bones.json';
import collapsed from './bones/study-overview-collapsed.bones.json';

const expandedResult = boneArtifactSchema.safeParse(expanded);
const collapsedResult = boneArtifactSchema.safeParse(collapsed);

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

/** Render Boneyard's captured overview geometry on the first frame, without client measurement. */
export function CapturedOverviewLoading({ label }: { label: string }) {
  if (!expandedResult.success || !collapsedResult.success) {
    return <ContentLoading label={label} className="[&_[data-slot=skeleton]]:animate-none" />;
  }
  return (
    <section role="status" aria-label={label} className="captured-overview min-h-[65svh]">
      <p className="sr-only">{label}…</p>
      <div aria-hidden="true" inert>
        <div className="captured-expanded">
          <BoneFrames layouts={expandedResult.data.breakpoints} />
        </div>
        <div className="captured-collapsed">
          <BoneFrames layouts={collapsedResult.data.breakpoints} />
        </div>
      </div>
    </section>
  );
}
