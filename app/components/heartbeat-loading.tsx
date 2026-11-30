import { Activity } from 'lucide-react';

export default function HeartbeatLoading() {
  return (
    <div role="status" className="mx-auto grid max-w-md justify-items-center gap-4 rounded-2xl
        border border-ward-line bg-ward-paper px-5 py-12 text-center">
      <div className="grid size-20 place-items-center rounded-full bg-ward-mint text-ward-teal">
        <Activity aria-hidden="true" className="ward-heartbeat size-12" />
      </div>
      <p className="m-0 text-xl font-bold">Loading your ward…</p>
    </div>
  );
}
