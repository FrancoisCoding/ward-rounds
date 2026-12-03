import { ProductHome } from '@/app/components/product-home';

/** Retain the approved design-review entry point alongside the live product homepage. */
export function HomePreview() {
  return <ProductHome isPreview />;
}
