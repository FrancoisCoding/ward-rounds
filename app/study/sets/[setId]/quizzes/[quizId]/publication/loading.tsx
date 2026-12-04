import { PageLoading } from '@/app/components/content-loading';

/** Reserve content while this route resolves its server data. */
export default function Loading() {
  return <PageLoading label="Loading publication preview" layout="list" />;
}
