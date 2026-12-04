import { PageLoading } from './components/content-loading';
import { SiteHeader } from './components/site-header';

/** Cover child layouts while session or other server data is still resolving. */
export default function Loading() {
  return (
    <>
      <SiteHeader />
      <PageLoading label="Opening your study space" />
    </>
  );
}
