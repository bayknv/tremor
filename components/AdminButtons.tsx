'use client';

import { useTransition } from 'react';
import { learnBaselineAction, simulateAction } from '@/app/actions';

export default function AdminButtons({ id, hasBaseline }: { id: string; hasBaseline: boolean }) {
  const [pending, start] = useTransition();
  return (
    <div className="row">
      <form action={(fd) => start(() => learnBaselineAction(fd) as any)}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="hours" value="24" />
        <button className="btn btn-sm" disabled={pending}>{hasBaseline ? 'Relearn baseline (24 h)' : 'Learn baseline (24 h)'}</button>
      </form>
      <form action={(fd) => start(() => simulateAction(fd) as any)}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="kind" value="impact" />
        <button className="btn btn-sm" disabled={pending}>Simulate an impact</button>
      </form>
      <form action={(fd) => start(() => simulateAction(fd) as any)}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="kind" value="stiffness" />
        <button className="btn btn-sm" disabled={pending}>Simulate stiffness loss</button>
      </form>
    </div>
  );
}
