import { boneArtifactSchema } from '@/lib/skeleton-bones';
import { CapturedLoading } from './captured-layout';
import featuredExpanded from './bones/discovery-featured-expanded.bones.json';
import featuredCollapsed from './bones/discovery-featured-collapsed.bones.json';
import searchExpanded from './bones/discovery-search-expanded.bones.json';
import searchCollapsed from './bones/discovery-search-collapsed.bones.json';
import featuredGuestExpanded from './bones/discovery-featured-guest-expanded.bones.json';
import featuredGuestCollapsed from './bones/discovery-featured-guest-collapsed.bones.json';
import searchGuestExpanded from './bones/discovery-search-guest-expanded.bones.json';
import searchGuestCollapsed from './bones/discovery-search-guest-collapsed.bones.json';

const layouts = {
  featured: {
    name: 'discovery-featured',
    expanded: boneArtifactSchema.safeParse(featuredExpanded),
    collapsed: boneArtifactSchema.safeParse(featuredCollapsed),
  },
  search: {
    name: 'discovery-search',
    expanded: boneArtifactSchema.safeParse(searchExpanded),
    collapsed: boneArtifactSchema.safeParse(searchCollapsed),
  },
  featuredGuest: {
    name: 'discovery-featured-guest',
    expanded: boneArtifactSchema.safeParse(featuredGuestExpanded),
    collapsed: boneArtifactSchema.safeParse(featuredGuestCollapsed),
  },
  searchGuest: {
    name: 'discovery-search-guest',
    expanded: boneArtifactSchema.safeParse(searchGuestExpanded),
    collapsed: boneArtifactSchema.safeParse(searchGuestCollapsed),
  },
};

/** Match Discovery's known search state and verified shell without rendering inactive variants. */
export function CapturedDiscoveryLoading({
  showFeatured,
  isGuest,
  label,
}: {
  showFeatured: boolean;
  isGuest: boolean;
  label: string;
}) {
  const layout =
    layouts[
      isGuest
        ? showFeatured
          ? 'featuredGuest'
          : 'searchGuest'
        : showFeatured
          ? 'featured'
          : 'search'
    ];
  return (
    <CapturedLoading
      name={layout.name}
      label={label}
      expanded={layout.expanded.success ? layout.expanded.data.breakpoints : null}
      collapsed={layout.collapsed.success ? layout.collapsed.data.breakpoints : null}
    />
  );
}
